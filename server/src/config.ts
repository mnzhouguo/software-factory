import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Source and compiled entrypoints have different depths; resolve the same workspace.
function findRoot(start: string): string {
  let dir = start;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "config", "server.yaml")) && fs.existsSync(path.join(dir, "web", "package.json"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("Cannot locate workspace config/server.yaml");
}
export const ROOT = findRoot(__dirname);
export const CONFIG_PATH = path.join(ROOT, "config", "server.yaml");
export const DATABASE_CONFIG_PATH = path.join(ROOT, "config", "database.yaml");
export const ENV_PATH = path.join(ROOT, ".env");

dotenv.config({ path: ENV_PATH });

const ServerConfigSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().positive(),
  user: z.string().min(1),
  uid: z.coerce.number().int().optional(),
  description: z.string().optional().default(""),
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

export type PublicConfig = ServerConfig & {
  hasSshPassword: boolean;
  hasSmbPassword: boolean;
  apiPort: number;
};

export function getApiPort(): number {
  return Number(process.env.API_PORT || 3780);
}

export function getSshPassword(): string {
  const pwd = (process.env.SSH_PASSWORD || "").trim();
  if (!pwd) {
    throw new Error("SSH_PASSWORD is empty. Set it in .env");
  }
  return pwd;
}

export function readServerConfig(): ServerConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Missing config: ${CONFIG_PATH}`);
  }
  const raw = yaml.load(fs.readFileSync(CONFIG_PATH, "utf8"));
  return ServerConfigSchema.parse(raw);
}

export function writeServerConfig(next: ServerConfig): ServerConfig {
  const parsed = ServerConfigSchema.parse(next);
  const dir = path.dirname(CONFIG_PATH);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    CONFIG_PATH,
    yaml.dump(parsed, { lineWidth: 120, noRefs: true }),
    "utf8",
  );
  return parsed;
}

export function getPublicConfig(): PublicConfig {
  const cfg = readServerConfig();
  return {
    ...cfg,
    hasSshPassword: Boolean((process.env.SSH_PASSWORD || "").trim()),
    hasSmbPassword: Boolean((process.env.SMB_PASSWORD || "").trim()),
    apiPort: getApiPort(),
  };
}

const MysqlConfigSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().positive(),
  user: z.string().min(1),
  password: z.string(),
  database: z.string().min(1),
});

export type MysqlConfig = z.infer<typeof MysqlConfigSchema>;

export function getMysqlConfig(): MysqlConfig {
  if (!fs.existsSync(DATABASE_CONFIG_PATH)) {
    throw new Error(`Missing database config: ${DATABASE_CONFIG_PATH}`);
  }
  const raw = yaml.load(fs.readFileSync(DATABASE_CONFIG_PATH, "utf8"));
  return MysqlConfigSchema.parse(raw);
}

export function getCodexConfig() {
  const defaultBin = path.join(
    process.env.USERPROFILE || process.env.HOME || "",
    ".codex",
    ".sandbox-bin",
    "codex.exe",
  );
  return {
    bin: (process.env.CODEX_BIN || defaultBin).trim(),
    timeoutMs: Number(process.env.CODEX_TIMEOUT_MS || 300_000),
    workRoot: path.join(ROOT, ".data", "agent-workspaces"),
  };
}
