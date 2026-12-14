import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type OwcMessage = {
  message_id?: string;
  conv_id?: string;
  conv_name?: string;
  sender_id?: string;
  sender_name?: string;
  send_time?: string;
  type_label?: string;
  text?: string | null;
};

export type WecomAccount = {
  id: string;
  label: string;
  keyStatus: string;
  hasMessageDb: boolean;
  lastActivity: string | null;
  root: string;
  ready: boolean;
};

export type WecomSession = {
  id: string;
  name: string;
  remark: string | null;
  lastMessageTime: string | null;
  kind: "group" | "direct" | "other";
};

export type OwcHistoryResult = {
  account: string;
  conv: string;
  limit: number;
  count: number;
  content: string;
  items: OwcMessage[];
  raw: unknown;
};

type OwcEnvelope<T = unknown> = {
  ok?: boolean;
  data?: T;
  error?: { message?: string; repair?: string; code?: string };
};

function resolveOwcBin(): string {
  const fromEnv = (process.env.OWC_BIN || "").trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  const home = os.homedir();
  const candidates = [
    path.join(home, ".local", "bin", "owc.exe"),
    path.join(home, ".local", "bin", "owc"),
    "owc.exe",
    "owc",
  ];
  for (const c of candidates) {
    if (c === "owc" || c === "owc.exe") continue;
    if (fs.existsSync(c)) return c;
  }
  return process.platform === "win32" ? "owc.exe" : "owc";
}

export function getWecomDefaults() {
  return {
    account: (process.env.OWC_ACCOUNT || "").trim(),
    conv: (process.env.OWC_DEFAULT_CONV || "鸿蒙平板 - 开发沟通群").trim(),
    owcBin: resolveOwcBin(),
  };
}

function runOwc(
  args: string[],
  timeoutMs = 60_000,
): Promise<{
  stdout: string;
  stderr: string;
  code: number | null;
}> {
  const bin = resolveOwcBin();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      windowsHide: true,
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`owc 超时（>${timeoutMs}ms）：${args.join(" ")}`));
    }, timeoutMs);

    child.stdout.on("data", (buf) => {
      stdout += String(buf);
    });
    child.stderr.on("data", (buf) => {
      stderr += String(buf);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(
        new Error(
          `无法启动 owc（${bin}）：${err.message}。请确认已安装 open-wechat-cli，并设置 OWC_BIN。`,
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });
  });
}

function extractJsonEnvelope(stdout: string, stderr: string): unknown {
  const chunks = `${stdout}\n${stderr}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = chunks.length - 1; i >= 0; i -= 1) {
    const line = chunks[i];
    if (!line.startsWith("{")) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === "object" && "ok" in parsed) {
        return parsed;
      }
    } catch {
      // continue
    }
  }

  const combined = `${stdout}\n${stderr}`;
  const start = combined.indexOf("{");
  if (start >= 0) {
    try {
      return JSON.parse(combined.slice(start));
    } catch {
      // fallthrough
    }
  }

  const trimmed = stdout.trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }
  throw new Error(`owc 未返回 JSON：${(stdout || stderr).slice(0, 400)}`);
}

async function runOwcJson<T = unknown>(
  args: string[],
  timeoutMs = 60_000,
): Promise<{ envelope: OwcEnvelope<T>; code: number | null }> {
  const { stdout, stderr, code } = await runOwc(args, timeoutMs);
  const envelope = extractJsonEnvelope(stdout, stderr) as OwcEnvelope<T>;
  return { envelope, code };
}

function failIfNeeded(envelope: OwcEnvelope, code: number | null, action: string) {
  if (envelope.ok) return;
  const msg = envelope.error?.message || `${action} 失败 (code=${code})`;
  const repair = envelope.error?.repair ? `；建议：${envelope.error.repair}` : "";
  throw new Error(msg + repair);
}

function accountLabel(raw: {
  corp_id?: string;
  root?: string;
  last_activity?: string | null;
}): string {
  const id = String(raw.corp_id || "").trim();
  const root = String(raw.root || "");
  const base = root ? path.basename(root) : id;
  return base || id || "未命名账号";
}

function classifySession(name: string, convId: string): WecomSession["kind"] {
  const id = (convId || "").trim();
  const n = (name || "").trim();
  if (id.startsWith("R:") || n.includes("群")) return "group";
  if (id.startsWith("S:") || id.startsWith("M:")) return "direct";
  if (/^S:|^M:|^R:/.test(n)) return "other";
  return "group";
}

export async function owcDoctor(): Promise<{
  ok: boolean;
  owcBin: string;
  data: unknown;
}> {
  const { envelope, code } = await runOwcJson(["doctor", "--json"], 30_000);
  failIfNeeded(envelope, code, "owc doctor");
  return { ok: true, owcBin: resolveOwcBin(), data: envelope.data };
}

export async function listWecomAccounts(): Promise<WecomAccount[]> {
  const { envelope, code } = await runOwcJson<Array<Record<string, unknown>>>(
    ["accounts", "--json"],
    30_000,
  );
  failIfNeeded(envelope, code, "owc accounts");

  const raw = Array.isArray(envelope.data) ? envelope.data : [];
  return raw
    .map((item) => {
      const id = String(item.corp_id || "").trim();
      const keyStatus = String(item.key_status || "unknown");
      const hasMessageDb = Boolean(item.has_message_db);
      return {
        id,
        label: accountLabel({
          corp_id: id,
          root: String(item.root || ""),
          last_activity: (item.last_activity as string | null) || null,
        }),
        keyStatus,
        hasMessageDb,
        lastActivity: (item.last_activity as string | null) || null,
        root: String(item.root || ""),
        ready: Boolean(id) && keyStatus === "verified" && hasMessageDb,
      };
    })
    .filter((a) => a.id)
    .sort((a, b) => {
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
      return String(b.lastActivity || "").localeCompare(String(a.lastActivity || ""));
    });
}

export async function listWecomSessions(input?: {
  account?: string;
  query?: string;
  limit?: number;
  groupsOnly?: boolean;
}): Promise<{ account: string; items: WecomSession[] }> {
  const account = await resolveAccountId(input?.account);
  const limit = Math.min(Math.max(input?.limit ?? 80, 1), 200);
  const groupsOnly = input?.groupsOnly !== false;
  // 先多取一些再过滤群聊，避免前 N 条被私聊占满
  const fetchLimit = groupsOnly ? Math.min(Math.max(limit * 3, 120), 300) : limit;
  const args = [
    "sessions",
    "list",
    "--json",
    "--account",
    account,
    "--limit",
    String(fetchLimit),
  ];
  if (input?.query?.trim()) {
    args.push("--query", input.query.trim());
  }

  const { envelope, code } = await runOwcJson<{
    items?: Array<{
      conv_id?: string;
      name?: string;
      remark?: string | null;
      last_message_time?: string | null;
    }>;
  }>(args, 90_000);
  failIfNeeded(envelope, code, "owc sessions");

  const raw = Array.isArray(envelope.data?.items) ? envelope.data!.items! : [];
  let items: WecomSession[] = raw.map((s) => {
    const id = String(s.conv_id || "").trim();
    const name = String(s.name || id || "未命名会话").trim();
    return {
      id,
      name,
      remark: s.remark ? String(s.remark) : null,
      lastMessageTime: s.last_message_time ? String(s.last_message_time) : null,
      kind: classifySession(name, id),
    };
  });

  if (groupsOnly) {
    items = items.filter((s) => s.kind === "group");
  }

  return { account, items: items.slice(0, limit) };
}

async function resolveAccountId(preferred?: string): Promise<string> {
  const defaults = getWecomDefaults();
  const wanted = (preferred || defaults.account || "").trim();
  const accounts = await listWecomAccounts();
  if (!accounts.length) {
    throw new Error("未发现企微账号目录，请先登录 PC 企业微信");
  }

  if (wanted) {
    const hit = accounts.find((a) => a.id === wanted);
    if (hit) return hit.id;
  }

  const ready = accounts.find((a) => a.ready) || accounts[0];
  return ready.id;
}

export function formatMessagesAsChat(items: OwcMessage[]): string {
  return items
    .map((m) => {
      const time = m.send_time || "";
      const who = m.sender_name || m.sender_id || "未知";
      const text =
        (m.text && String(m.text).trim()) ||
        (m.type_label ? `[${m.type_label}]` : "[非文本消息]");
      return `[${time}] ${who}: ${text}`;
    })
    .join("\n");
}

export async function fetchWecomHistory(input?: {
  account?: string;
  conv?: string;
  limit?: number;
  refresh?: boolean;
}): Promise<OwcHistoryResult> {
  const defaults = getWecomDefaults();
  const account = await resolveAccountId(input?.account);
  const conv = (input?.conv || defaults.conv).trim();
  const limit = Math.min(Math.max(input?.limit ?? 50, 1), 200);

  if (!conv) {
    throw new Error("请选择企微群");
  }

  // 先按 desc 取最近 N 条，再反转为时间正序，便于给人/Agent 阅读
  const args = [
    "history",
    "--json",
    "--account",
    account,
    "--conv",
    conv,
    "--limit",
    String(limit),
    "--order",
    "desc",
  ];
  if (input?.refresh) args.push("--refresh");
  else args.push("--reuse");

  const { envelope, code } = await runOwcJson<{ items?: OwcMessage[] }>(args, 90_000);
  failIfNeeded(envelope, code, "owc history");

  const rawItems = Array.isArray(envelope.data?.items) ? envelope.data!.items! : [];
  if (!rawItems.length) {
    throw new Error(`群「${conv}」未拉到消息，请确认群名，并确保企业微信已登录`);
  }
  const items = [...rawItems].reverse();

  return {
    account,
    conv,
    limit,
    count: items.length,
    content: formatMessagesAsChat(items),
    items,
    raw: envelope.data,
  };
}

export async function bootstrapWecom(): Promise<{
  ok: boolean;
  owcBin: string;
  connected: boolean;
  doctor: unknown;
  accounts: WecomAccount[];
  defaults: {
    account: string;
    conv: string;
  };
  warning?: string;
}> {
  const defaults = getWecomDefaults();
  let doctor: unknown = null;
  let connected = false;
  let warning: string | undefined;

  try {
    const status = await owcDoctor();
    doctor = status.data;
    connected = true;
  } catch (err) {
    warning = String(err);
  }

  let accounts: WecomAccount[] = [];
  try {
    accounts = await listWecomAccounts();
  } catch (err) {
    warning = warning || String(err);
  }

  const preferred =
    accounts.find((a) => a.id === defaults.account && a.ready) ||
    accounts.find((a) => a.ready) ||
    accounts[0];

  return {
    ok: connected && Boolean(preferred?.ready),
    owcBin: resolveOwcBin(),
    connected,
    doctor,
    accounts,
    defaults: {
      account: preferred?.id || defaults.account,
      conv: defaults.conv,
    },
    warning,
  };
}
