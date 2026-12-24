import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import yaml from "js-yaml";
import { z } from "zod";
import { ROOT } from "../../../server/src/config.js";
import { getPool } from "../../../server/src/db/pool.js";
import { listEmployees } from "../../agent/server/employees.js";
import { requireWorkspace } from "../../workspace/server/middleware.js";

export const knowledgeRouter = Router();
knowledgeRouter.use(requireWorkspace);

export async function ensureKnowledgeSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(`CREATE TABLE IF NOT EXISTS agent_knowledge_bases (
    id CHAR(36) NOT NULL PRIMARY KEY,
    workspace_id BIGINT UNSIGNED NOT NULL,
    agent_id CHAR(36) NOT NULL,
    name VARCHAR(120) NOT NULL,
    UNIQUE KEY uk_agent_knowledge (workspace_id, agent_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS agent_knowledge_documents (
    id CHAR(36) NOT NULL PRIMARY KEY,
    knowledge_base_id CHAR(36) NOT NULL,
    path VARCHAR(500) NOT NULL,
    content LONGTEXT NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    UNIQUE KEY uk_knowledge_path (knowledge_base_id, path),
    FOREIGN KEY (knowledge_base_id) REFERENCES agent_knowledge_bases(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS agent_skills (
    id CHAR(36) NOT NULL PRIMARY KEY,
    workspace_id BIGINT UNSIGNED NOT NULL,
    agent_id CHAR(36) NOT NULL,
    action VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    content LONGTEXT NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    published_name VARCHAR(120) NULL,
    published_content LONGTEXT NULL,
    published_version INT UNSIGNED NULL,
    UNIQUE KEY uk_agent_skill_action (workspace_id, agent_id, action)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

const pathSchema = z.string().min(1).max(500).refine((value) =>
  !value.startsWith("/") && !value.includes("\\") &&
  value.split("/").every((part) => part !== "" && part !== "." && part !== "..") &&
  /\.md$/i.test(value), "请输入知识库内的 Markdown 相对路径");
const versionSchema = z.number().int().positive();
const documentBody = z.object({ path: pathSchema, content: z.string().max(4_000_000) });
const skillBody = z.object({
  name: z.string().trim().min(1).max(120),
  action: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),
  content: z.string().min(1).max(1_000_000),
});

function validateSkill(action: string, content: string): void {
  const match = /^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!match) throw new Error("Skill 内容需要包含 YAML 前置数据");
  const metadata = yaml.load(match[1]) as { name?: unknown; description?: unknown } | null;
  if (!metadata || metadata.name !== action || typeof metadata.description !== "string" || !metadata.description.trim()) {
    throw new Error("Skill 的 name 必须等于标识，且必须填写 description");
  }
}

const defaultSkills = [
  {
    name: "事实核验", action: "fact-check",
    content: `---\nname: fact-check\ndescription: 核对鸿蒙方案与交付文档中的技术主张。\n---\n\n## 执行规则\n\n先依据全文识别产品、固件基线、社区版本、SDK/API 和适用读者，再拆分选区中的可验证主张。公开事实通过搜索 MCP 查找对应版本的官方文档、发行说明或源码，查询只使用公开术语。内部参数查阅团队知识库中带版本的交付资料和验证记录。逐项给出已证实、有出入或证据不足，附来源和适用版本。搜索失败或缺少可追溯来源时明确核验未完成。证据支持更正时才生成待确认的选区修改提案。\n`,
  },
  {
    name: "扩写", action: "expand",
    content: `---\nname: expand\ndescription: 依据鸿蒙方案和产品交付语境续写选区。\n---\n\n## 执行规则\n\n先读全文与选区，确认读者、产品和版本。方案章节补充场景、组件职责、数据流和约束。交付手册补充前置条件、操作步骤、验收标准及常见失败。优先引用已有章节。命令、规格和实测结论须有资料支持，缺失信息列为待确认事项。保留原文，使用待确认的 insertAfter 提案，old 在选区内唯一定位，new 只包含新增 Markdown。\n`,
  },
  {
    name: "语法打磨", action: "grammar",
    content: `---\nname: grammar\ndescription: 打磨鸿蒙技术文档的语言并保全技术信息。\n---\n\n## 执行规则\n\n结合全文和知识库修正错字、标点、语序和术语不一致。保留型号、版本、命令、配置键、标识符、代码块、链接目标和 Markdown 结构。技术疑点单独列为待核验项，保留原值。仅对选区生成待确认的 replace 提案，没有实质改动时直接说明。\n`,
  },
];

function seedDocuments(dir: string, prefix = ""): Array<{ path: string; content: string }> {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return seedDocuments(full, relative);
    return entry.isFile() && /\.md$/i.test(entry.name)
      ? [{ path: relative, content: fs.readFileSync(full, "utf8") }]
      : [];
  });
}

function agentExists(req: Request, res: Response): boolean {
  const agent = listEmployees(req.workspaceId!).find((item) => item.id === req.params.agentId);
  if (!agent) res.status(404).json({ error: "Agent 不存在" });
  return !!agent;
}

async function getKnowledge(workspaceId: number, agentId: string): Promise<RowDataPacket | undefined> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT id, name FROM agent_knowledge_bases WHERE workspace_id = ? AND agent_id = ?",
    [workspaceId, agentId],
  );
  return rows[0];
}

async function knowledgeView(workspaceId: number, agentId: string) {
  const knowledge = await getKnowledge(workspaceId, agentId);
  if (!knowledge) return null;
  const [documents] = await getPool().query<RowDataPacket[]>(
    "SELECT id, path, version FROM agent_knowledge_documents WHERE knowledge_base_id = ? ORDER BY path",
    [knowledge.id],
  );
  return { id: knowledge.id, name: knowledge.name, documents };
}

function handler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response) => {
    void fn(req, res).catch((error: unknown) => {
      if (error instanceof z.ZodError || error instanceof SyntaxError) {
        res.status(400).json({ error: String(error) });
      } else if ((error as { code?: string })?.code === "ER_DUP_ENTRY") {
        res.status(409).json({ error: "名称或路径已存在" });
      } else {
        console.error("[knowledge]", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "操作失败" });
      }
    });
  };
}

knowledgeRouter.get("/knowledge-bases", handler(async (req, res) => {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT id, name, agent_id AS agentId FROM agent_knowledge_bases WHERE workspace_id = ? ORDER BY name",
    [req.workspaceId],
  );
  res.json({ items: rows });
}));

knowledgeRouter.post("/employees/:agentId/initialize", handler(async (req, res) => {
  const agent = listEmployees(req.workspaceId!).find((item) => item.id === req.params.agentId);
  if (!agent) { res.status(404).json({ error: "Agent 不存在" }); return; }
  if (agent.role !== "鸿蒙解决方案") { res.status(400).json({ error: "仅鸿蒙解决方案 Agent 支持初始化" }); return; }
  const docs = seedDocuments(path.join(ROOT, "domains", "knowledge", "seed"));
  if (!docs.length) throw new Error("初始化文档缺失");
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const id = randomUUID();
    const [insert] = await conn.query<ResultSetHeader>(
      "INSERT IGNORE INTO agent_knowledge_bases (id, workspace_id, agent_id, name) VALUES (?, ?, ?, ?)",
      [id, req.workspaceId, agent.id, "鸿蒙解决方案"],
    );
    if (insert.affectedRows) {
      for (const doc of docs) {
        await conn.query("INSERT INTO agent_knowledge_documents (id, knowledge_base_id, path, content) VALUES (?, ?, ?, ?)",
          [randomUUID(), id, doc.path, doc.content]);
      }
      for (const skill of defaultSkills) {
        await conn.query(`INSERT INTO agent_skills
          (id, workspace_id, agent_id, action, name, content, published_name, published_content, published_version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [randomUUID(), req.workspaceId, agent.id, skill.action, skill.name, skill.content, skill.name, skill.content]);
      }
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  res.json(await knowledgeView(req.workspaceId!, agent.id));
}));

knowledgeRouter.get("/employees/:agentId/knowledge", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const knowledge = await knowledgeView(req.workspaceId!, req.params.agentId);
  if (!knowledge) { res.status(404).json({ error: "知识库尚未初始化" }); return; }
  res.json(knowledge);
}));

knowledgeRouter.get("/employees/:agentId/knowledge/search", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const q = z.string().trim().min(1).max(100).parse(req.query.q);
  const [items] = await getPool().query<RowDataPacket[]>(`SELECT d.id, d.path,
    SUBSTRING(d.content, GREATEST(1, LOCATE(?, d.content) - 200), 500) AS excerpt
    FROM agent_knowledge_documents d JOIN agent_knowledge_bases k ON k.id = d.knowledge_base_id
    WHERE k.workspace_id = ? AND k.agent_id = ? AND (LOCATE(?, d.content) > 0 OR LOCATE(?, d.path) > 0)
    ORDER BY d.path LIMIT 8`, [q, req.workspaceId, req.params.agentId, q, q]);
  res.json({ items });
}));

knowledgeRouter.get("/employees/:agentId/knowledge/documents/:id", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const [rows] = await getPool().query<RowDataPacket[]>(`SELECT d.id, d.path, d.content, d.version
    FROM agent_knowledge_documents d JOIN agent_knowledge_bases k ON k.id = d.knowledge_base_id
    WHERE k.workspace_id = ? AND k.agent_id = ? AND d.id = ?`,
    [req.workspaceId, req.params.agentId, req.params.id]);
  if (!rows[0]) { res.status(404).json({ error: "文档不存在" }); return; }
  res.json(rows[0]);
}));

knowledgeRouter.post("/employees/:agentId/knowledge/documents", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const body = documentBody.parse(req.body);
  let kbId = (await getKnowledge(req.workspaceId!, req.params.agentId))?.id
  if (!kbId) {
    const agent = listEmployees(req.workspaceId!).find((item) => item.id === req.params.agentId);
    kbId = randomUUID();
    await getPool().query(
      "INSERT INTO agent_knowledge_bases (id, workspace_id, agent_id, name) VALUES (?, ?, ?, ?)",
      [kbId, req.workspaceId, req.params.agentId, agent?.nickname || agent?.role || "专有知识库"],
    );
  }
  const id = randomUUID();
  await getPool().query("INSERT INTO agent_knowledge_documents (id, knowledge_base_id, path, content) VALUES (?, ?, ?, ?)",
    [id, kbId, body.path, body.content]);
  res.status(201).json({ id, ...body, version: 1 });
}));

knowledgeRouter.put("/employees/:agentId/knowledge/documents/:id", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const body = documentBody.extend({ version: versionSchema }).parse(req.body);
  const [result] = await getPool().query<ResultSetHeader>(`UPDATE agent_knowledge_documents d
    JOIN agent_knowledge_bases k ON k.id = d.knowledge_base_id
    SET d.path = ?, d.content = ?, d.version = d.version + 1
    WHERE k.workspace_id = ? AND k.agent_id = ? AND d.id = ? AND d.version = ?`,
    [body.path, body.content, req.workspaceId, req.params.agentId, req.params.id, body.version]);
  if (!result.affectedRows) { res.status(409).json({ error: "文档不存在或版本已变化" }); return; }
  res.json({ id: req.params.id, path: body.path, content: body.content, version: body.version + 1 });
}));

knowledgeRouter.delete("/employees/:agentId/knowledge/documents/:id", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const { version } = z.object({ version: versionSchema }).parse(req.body);
  const [result] = await getPool().query<ResultSetHeader>(`DELETE d FROM agent_knowledge_documents d
    JOIN agent_knowledge_bases k ON k.id = d.knowledge_base_id
    WHERE k.workspace_id = ? AND k.agent_id = ? AND d.id = ? AND d.version = ?`,
    [req.workspaceId, req.params.agentId, req.params.id, version]);
  if (!result.affectedRows) { res.status(409).json({ error: "文档不存在或版本已变化" }); return; }
  res.json({ ok: true });
}));

knowledgeRouter.get("/employees/:agentId/skills/published", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const [items] = await getPool().query<RowDataPacket[]>(`SELECT id, action, published_name AS name,
    published_content AS content, published_version AS publishedVersion FROM agent_skills
    WHERE workspace_id = ? AND agent_id = ? AND published_version IS NOT NULL ORDER BY name`,
    [req.workspaceId, req.params.agentId]);
  res.json({ items });
}));

knowledgeRouter.get("/employees/:agentId/skills", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const [items] = await getPool().query<RowDataPacket[]>(`SELECT id, name, action, content, version,
    published_name AS publishedName, published_content AS publishedContent, published_version AS publishedVersion
    FROM agent_skills WHERE workspace_id = ? AND agent_id = ? ORDER BY name`,
    [req.workspaceId, req.params.agentId]);
  res.json({ items });
}));

knowledgeRouter.post("/employees/:agentId/skills", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const body = skillBody.parse(req.body);
  try { validateSkill(body.action, body.content); } catch (error) { res.status(400).json({ error: String(error) }); return; }
  const id = randomUUID();
  await getPool().query("INSERT INTO agent_skills (id, workspace_id, agent_id, action, name, content) VALUES (?, ?, ?, ?, ?, ?)",
    [id, req.workspaceId, req.params.agentId, body.action, body.name, body.content]);
  res.status(201).json({ id, ...body, version: 1, publishedName: null, publishedContent: null, publishedVersion: null });
}));

knowledgeRouter.put("/employees/:agentId/skills/:id", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const body = skillBody.omit({ action: true }).extend({ version: versionSchema }).parse(req.body);
  const [rows] = await getPool().query<RowDataPacket[]>("SELECT action FROM agent_skills WHERE workspace_id = ? AND agent_id = ? AND id = ?",
    [req.workspaceId, req.params.agentId, req.params.id]);
  if (!rows[0]) { res.status(404).json({ error: "Skill 不存在" }); return; }
  try { validateSkill(String(rows[0].action), body.content); } catch (error) { res.status(400).json({ error: String(error) }); return; }
  const [result] = await getPool().query<ResultSetHeader>(`UPDATE agent_skills SET name = ?, content = ?, version = version + 1
    WHERE workspace_id = ? AND agent_id = ? AND id = ? AND version = ?`,
    [body.name, body.content, req.workspaceId, req.params.agentId, req.params.id, body.version]);
  if (!result.affectedRows) { res.status(409).json({ error: "Skill 版本已变化" }); return; }
  const [updated] = await getPool().query<RowDataPacket[]>(`SELECT id, name, action, content, version,
    published_name AS publishedName, published_content AS publishedContent, published_version AS publishedVersion
    FROM agent_skills WHERE workspace_id = ? AND agent_id = ? AND id = ?`,
    [req.workspaceId, req.params.agentId, req.params.id]);
  res.json(updated[0]);
}));

knowledgeRouter.post("/employees/:agentId/skills/:id/publish", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const { version } = z.object({ version: versionSchema }).parse(req.body);
  const [result] = await getPool().query<ResultSetHeader>(`UPDATE agent_skills
    SET published_name = name, published_content = content, published_version = version
    WHERE workspace_id = ? AND agent_id = ? AND id = ? AND version = ?`,
    [req.workspaceId, req.params.agentId, req.params.id, version]);
  if (!result.affectedRows) { res.status(409).json({ error: "Skill 不存在或版本已变化" }); return; }
  const [rows] = await getPool().query<RowDataPacket[]>(`SELECT id, name, action, content, version,
    published_name AS publishedName, published_content AS publishedContent, published_version AS publishedVersion
    FROM agent_skills WHERE workspace_id = ? AND agent_id = ? AND id = ?`,
    [req.workspaceId, req.params.agentId, req.params.id]);
  res.json(rows[0]);
}));

knowledgeRouter.delete("/employees/:agentId/skills/:id", handler(async (req, res) => {
  if (!agentExists(req, res)) return;
  const { version } = z.object({ version: versionSchema }).parse(req.body);
  const [result] = await getPool().query<ResultSetHeader>(
    "DELETE FROM agent_skills WHERE workspace_id = ? AND agent_id = ? AND id = ? AND version = ?",
    [req.workspaceId, req.params.agentId, req.params.id, version]);
  if (!result.affectedRows) { res.status(409).json({ error: "Skill 不存在或版本已变化" }); return; }
  res.json({ ok: true });
}));
