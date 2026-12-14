import { createHash, randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { getPool } from "../../../server/src/db/pool.js";
import { ROOT } from "../../../server/src/config.js";
import { listEmployees } from "./employees.js";
import { requireWorkspace } from "../../workspace/server/middleware.js";

type HeaderReference = { name: string; valueEnv: string };
type Connector = {
  id: string; name: string; kind: "managed-search" | "http"; endpoint: string;
  enabled: boolean; headers: HeaderReference[]; region: string; safeSearch: "STRICT" | "MODERATE" | "OFF";
};
type Scope = { workspaceId: number; agentId: string };
type Live = { client: Client; child?: ChildProcess };
const connections = new Map<string, Promise<Live>>();
const managedChildren = new Set<ChildProcess>();
const statuses = new Map<string, { status: "ready" | "unavailable"; message?: string }>();
const key = (scope: Scope, id: string) => `${scope.workspaceId}/${scope.agentId}/${id}`;
const managed = (): Connector => ({ id: "web-search", name: "DuckDuckGo 搜索", kind: "managed-search",
  endpoint: "", enabled: false, headers: [], region: "cn-zh", safeSearch: "MODERATE" });

export async function ensureConnectorSchema(): Promise<void> {
  await getPool().query(`CREATE TABLE IF NOT EXISTS agent_mcp_connectors (
    workspace_id BIGINT UNSIGNED NOT NULL, agent_id CHAR(36) NOT NULL, id VARCHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL, kind VARCHAR(20) NOT NULL, endpoint VARCHAR(2048) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE, headers LONGTEXT NOT NULL, region VARCHAR(20) NOT NULL DEFAULT '',
    safe_search VARCHAR(12) NOT NULL DEFAULT 'MODERATE', PRIMARY KEY (workspace_id, agent_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

function rowConnector(row: RowDataPacket): Connector {
  return { id: row.id, name: row.name, kind: row.kind, endpoint: row.endpoint,
    enabled: !!row.enabled, headers: JSON.parse(row.headers), region: row.region, safeSearch: row.safe_search };
}

async function configs(scope: Scope): Promise<Connector[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT * FROM agent_mcp_connectors WHERE workspace_id = ? AND agent_id = ? ORDER BY name",
    [scope.workspaceId, scope.agentId]);
  const items = rows.map(rowConnector);
  if (!items.some((item) => item.id === "web-search")) items.unshift(managed());
  return items;
}

async function config(scope: Scope, id: string): Promise<Connector | undefined> {
  return (await configs(scope)).find((item) => item.id === id);
}

function view(scope: Scope, item: Connector) {
  const status = item.enabled ? statuses.get(key(scope, item.id)) || { status: "unavailable", message: "尚未测试连接" }
    : { status: "disabled" };
  return { ...item, ...status };
}

const headersSchema = z.array(z.object({
  name: z.string().regex(/^[A-Za-z0-9-]{1,100}$/),
  valueEnv: z.string().regex(/^MCP_HEADER_[A-Z0-9_]{1,100}$/),
})).max(20).refine((headers) => new Set(headers.map((h) => h.name.toLowerCase())).size === headers.length,
  "请求头名称不能重复");
const httpBody = z.object({ name: z.string().trim().min(1).max(120), endpoint: z.string().url().max(2048),
  enabled: z.boolean(), headers: headersSchema });
const managedBody = z.object({ enabled: z.boolean(), region: z.string().regex(/^[A-Za-z0-9-]{0,20}$/),
  safeSearch: z.enum(["STRICT", "MODERATE", "OFF"]) });

function validateEndpoint(raw: string): URL {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error("MCP 地址必须为不含凭证的 HTTP 或 HTTPS 地址");
  }
  const allowed = (process.env.MCP_ALLOWED_HOSTS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const hostWithPort = `${url.hostname.toLowerCase()}:${url.port || (url.protocol === "https:" ? "443" : "80")}`;
  if (!allowed.includes(url.host.toLowerCase()) && !allowed.includes(hostWithPort)) {
    throw new Error("MCP 主机未列入服务器 MCP_ALLOWED_HOSTS");
  }
  return url;
}

async function unusedPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") { server.close(); reject(new Error("无法分配搜索服务端口")); return; }
      server.close(() => resolve(address.port));
    });
  });
}

function stopManaged(child?: ChildProcess) {
  child?.stdin?.destroy();
  child?.kill();
}

async function open(item: Connector): Promise<Live> {
  let child: ChildProcess | undefined;
  let url: URL;
  if (item.kind === "managed-search") {
    const python = process.env.MCP_SEARCH_PYTHON || path.join(ROOT, ".data", "mcp-search-venv",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    if (!fs.existsSync(python)) throw new Error("搜索 MCP 未安装，请运行 node domains/agent/scripts/setup-search-mcp.mjs");
    const port = await unusedPort();
    child = spawn(python, [path.join(ROOT, "domains", "agent", "server", "search_mcp.py"), String(port)], {
      env: { ...process.env, DDG_REGION: item.region, DDG_SAFE_SEARCH: item.safeSearch, DDG_REF_URL_THRESHOLD: "0" },
      stdio: ["pipe", "ignore", "pipe"], windowsHide: true,
    });
    managedChildren.add(child);
    child.once("close", () => managedChildren.delete(child!));
    let startupError = "";
    child.stderr?.on("data", (chunk: Buffer) => { startupError = (startupError + chunk.toString()).slice(-3000); });
    child.on("error", (error) => { startupError = error.message; });
    url = new URL(`http://127.0.0.1:${port}/mcp`);
    try {
      for (let attempt = 0; attempt < 40; attempt++) {
        if (startupError && child.exitCode !== null) throw new Error("搜索 MCP 启动失败，请检查安装与配置");
        await new Promise((resolve) => setTimeout(resolve, 250));
        try {
          const client = await connect(url, {});
          const live = { client, child };
          return live;
        } catch { /* The process may still be starting. */ }
      }
      throw new Error("搜索 MCP 未能启动，请确认已安装 duckduckgo-mcp-server==0.7.0");
    } catch (error) { stopManaged(child); throw error; }
  }
  url = validateEndpoint(item.endpoint);
  const headers: Record<string, string> = {};
  for (const header of item.headers) {
    const value = process.env[header.valueEnv];
    if (!value) throw new Error(`服务器环境变量 ${header.valueEnv} 未配置`);
    headers[header.name] = value;
  }
  return { client: await connect(url, headers) };
}

async function connect(url: URL, headers: Record<string, string>): Promise<Client> {
  const client = new Client({ name: "oh-agent-mcp-gateway", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers, redirect: "error" } });
  try {
    await client.connect(transport, { timeout: 10_000 });
    return client;
  } catch (error) {
    await transport.close();
    throw error;
  }
}

async function close(scope: Scope, id: string): Promise<void> {
  const idKey = key(scope, id);
  const pending = connections.get(idKey);
  connections.delete(idKey);
  statuses.delete(idKey);
  if (!pending) return;
  try {
    const live = await pending;
    try { await live.client.close(); } finally { stopManaged(live.child); }
  } catch { /* Already closed. */ }
}

async function getClient(scope: Scope, item: Connector): Promise<Client> {
  if (!item.enabled) throw new Error("连接器已停用");
  const idKey = key(scope, item.id);
  let pending = connections.get(idKey);
  if (!pending) {
    pending = open(item);
    connections.set(idKey, pending);
  }
  try { return (await pending).client; }
  catch (error) {
    if (connections.get(idKey) === pending) connections.delete(idKey);
    statuses.set(idKey, { status: "unavailable", message: error instanceof Error ? error.message : "连接失败" });
    throw error;
  }
}

async function listTools(scope: Scope, item: Connector) {
  try {
    const client = await getClient(scope, item);
    const tools = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const result = await client.listTools(cursor ? { cursor } : undefined, { timeout: 15_000 });
      tools.push(...result.tools);
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    if (cursor) throw new Error("MCP 工具列表超过允许的页数");
    statuses.set(key(scope, item.id), { status: "ready" });
    return tools;
  } catch (error) {
    await close(scope, item.id);
    statuses.set(key(scope, item.id), { status: "unavailable", message: error instanceof Error ? error.message : "连接失败" });
    throw error;
  }
}

async function call(scope: Scope, item: Connector, name: string, args: Record<string, unknown>) {
  const tools = await listTools(scope, item);
  if (!tools.some((tool) => tool.name === name)) throw new Error("连接器未提供该工具");
  try {
    const client = await getClient(scope, item);
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 60_000 });
    if (item.kind === "managed-search" && !result.isError) {
      const text = Array.isArray(result.content)
        ? result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n") : "";
      if (name === "search" && !/^\s*URL:\s+https?:\/\/\S+\s*$/im.test(text)) {
        return { isError: true, content: [{ type: "text" as const, text: "搜索未返回可追溯的来源，请稍后重试或调整关键词。" }] };
      }
      if (/^Error:/i.test(text)) return { ...result, isError: true };
    }
    return result;
  } catch (error) { await close(scope, item.id); throw error; }
}

function scopeFor(req: Request, res: Response): Scope | null {
  const workspaceId = req.workspaceId!;
  const agentId = req.params.agentId;
  if (!listEmployees(workspaceId).some((employee) => employee.id === agentId)) {
    res.status(404).json({ error: "Agent 不存在" }); return null;
  }
  return { workspaceId, agentId };
}

function route(fn: (req: Request, res: Response, scope: Scope) => Promise<void>) {
  return (req: Request, res: Response) => {
    const scope = scopeFor(req, res);
    if (!scope) return;
    void fn(req, res, scope).catch((error: unknown) => {
      if (error instanceof z.ZodError) { res.status(400).json({ error: error.message }); return; }
      res.status(502).json({ error: error instanceof Error ? error.message : "MCP 操作失败" });
    });
  };
}

export const connectorRouter = Router();
connectorRouter.use(requireWorkspace);
const base = "/employees/:agentId";

connectorRouter.get(`${base}/connectors`, route(async (_req, res, scope) => {
  res.json({ items: (await configs(scope)).map((item) => view(scope, item)) });
}));
connectorRouter.post(`${base}/connectors`, route(async (req, res, scope) => {
  const body = httpBody.parse(req.body);
  validateEndpoint(body.endpoint);
  const item: Connector = { id: randomUUID(), kind: "http", ...body, region: "", safeSearch: "MODERATE" };
  await getPool().query(`INSERT INTO agent_mcp_connectors
    (workspace_id, agent_id, id, name, kind, endpoint, enabled, headers, region, safe_search)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [scope.workspaceId, scope.agentId, item.id, item.name, item.kind,
    item.endpoint, item.enabled, JSON.stringify(item.headers), item.region, item.safeSearch]);
  res.status(201).json(view(scope, item));
}));
connectorRouter.put(`${base}/connectors/:id`, route(async (req, res, scope) => {
  const old = await config(scope, req.params.id);
  if (!old) { res.status(404).json({ error: "连接器不存在" }); return; }
  const item: Connector = old.kind === "managed-search" ? { ...old, ...managedBody.parse(req.body) }
    : { ...old, ...httpBody.parse(req.body) };
  if (item.kind === "http") validateEndpoint(item.endpoint);
  await getPool().query(`INSERT INTO agent_mcp_connectors
    (workspace_id, agent_id, id, name, kind, endpoint, enabled, headers, region, safe_search)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
    name = VALUES(name), endpoint = VALUES(endpoint), enabled = VALUES(enabled), headers = VALUES(headers),
    region = VALUES(region), safe_search = VALUES(safe_search)`, [scope.workspaceId, scope.agentId, item.id,
    item.name, item.kind, item.endpoint, item.enabled, JSON.stringify(item.headers), item.region, item.safeSearch]);
  await close(scope, item.id);
  res.json(view(scope, item));
}));
connectorRouter.delete(`${base}/connectors/:id`, route(async (req, res, scope) => {
  if (req.params.id === "web-search") { res.status(400).json({ error: "内置搜索连接器可停用，不可删除" }); return; }
  const [result] = await getPool().query<ResultSetHeader>(
    "DELETE FROM agent_mcp_connectors WHERE workspace_id = ? AND agent_id = ? AND id = ?",
    [scope.workspaceId, scope.agentId, req.params.id]);
  if (!result.affectedRows) { res.status(404).json({ error: "连接器不存在" }); return; }
  await close(scope, req.params.id);
  res.json({ ok: true });
}));
connectorRouter.post(`${base}/connectors/:id/test`, route(async (req, res, scope) => {
  const item = await config(scope, req.params.id);
  if (!item) { res.status(404).json({ error: "连接器不存在" }); return; }
  try { const tools = await listTools(scope, item); res.json({ ok: true, message: "MCP 已连接", tools }); }
  catch (error) { res.json({ ok: false, message: error instanceof Error ? error.message : "连接失败", tools: [] }); }
}));
connectorRouter.post(`${base}/connectors/:id/search`, route(async (req, res, scope) => {
  const item = await config(scope, req.params.id);
  if (!item || item.kind !== "managed-search") { res.status(404).json({ error: "搜索连接器不存在" }); return; }
  const body = z.object({ query: z.string().trim().min(1).max(500), maxResults: z.number().int().min(1).max(10).default(5) }).parse(req.body);
  const result = await call(scope, item, "search", { query: body.query, max_results: body.maxResults, region: item.region });
  const text = Array.isArray(result.content) ? result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n") : "";
  if (result.isError) throw new Error(text || "搜索 MCP 返回错误");
  res.json({ text });
}));

async function allTools(scope: Scope) {
  const items: Array<{ connectorId: string; name: string; gatewayName: string; description?: string; inputSchema: unknown }> = [];
  const errors: Array<{ connectorId: string; message: string }> = [];
  for (const item of (await configs(scope)).filter((connector) => connector.enabled)) {
    try {
      for (const tool of await listTools(scope, item)) items.push({ connectorId: item.id, name: tool.name, gatewayName: gatewayName(item.id, tool.name),
        description: tool.description, inputSchema: tool.inputSchema });
    } catch (error) { errors.push({ connectorId: item.id, message: error instanceof Error ? error.message : "连接失败" }); }
  }
  return { items, errors };
}

connectorRouter.get(`${base}/mcp/tools`, route(async (_req, res, scope) => { res.json(await allTools(scope)); }));
connectorRouter.post(`${base}/mcp/tools/list`, route(async (_req, res, scope) => { res.json(await allTools(scope)); }));
connectorRouter.post(`${base}/mcp/tools/call`, route(async (req, res, scope) => {
  const body = z.object({ connectorId: z.string().min(1), name: z.string().min(1), arguments: z.record(z.unknown()) }).parse(req.body);
  const item = await config(scope, body.connectorId);
  if (!item || !item.enabled) { res.status(404).json({ error: "连接器不存在或已停用" }); return; }
  res.json(await call(scope, item, body.name, body.arguments));
}));

function gatewayName(connectorId: string, name: string): string {
  const label = name.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 24);
  const hash = createHash("sha256").update(`${connectorId}:${name}`).digest("hex").slice(0, 16);
  return `mcp_${label}_${hash}`;
}

connectorRouter.post(`${base}/mcp`, route(async (req, res, scope) => {
  const server = new Server({ name: "oh-agent-mcp-gateway", version: "1.0.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const found = await allTools(scope);
    if (!found.items.length && found.errors.length) throw new Error(`连接器不可用: ${found.errors.map((item) => item.connectorId).join(", ")}`);
    return { tools: found.items.map((tool) => ({ name: tool.gatewayName,
      description: tool.description, inputSchema: tool.inputSchema as { type: "object"; properties?: Record<string, unknown> } })) };
  });
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const found = await allTools(scope);
    const tool = found.items.find((item) => item.gatewayName === request.params.name);
    if (!tool) throw new Error("MCP 工具不存在或连接器已停用");
    const item = await config(scope, tool.connectorId);
    if (!item || !item.enabled) throw new Error("连接器已停用");
    return await call(scope, item, tool.name, request.params.arguments || {});
  });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  res.on("close", () => { void transport.close(); void server.close(); });
  await transport.handleRequest(req, res, req.body);
}));
connectorRouter.all(`${base}/mcp`, route(async (_req, res) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
}));

process.once("exit", () => {
  for (const child of managedChildren) stopManaged(child);
});
