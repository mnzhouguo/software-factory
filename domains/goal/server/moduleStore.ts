import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { Connection, Pool, PoolConnection } from "mysql2/promise";
import { getPool } from "../../../server/src/db/pool.js";
import {
  REQUIREMENT_MODULES,
  inferModuleKey,
  type RequirementModule,
} from "./modules.js";

type ModuleRow = RequirementModule &
  RowDataPacket & {
    id: number;
    workspace_id: number;
    sort_order: number;
  };

type Queryable = Pool | PoolConnection | Connection;

function mapRow(row: ModuleRow): RequirementModule {
  return {
    key: row.key,
    name: row.name,
    description: row.description || "",
    domain: row.domain,
    domainKey: row.domain_key || row.domainKey,
  };
}

export async function listModules(
  workspaceId: number,
  db: Queryable = getPool(),
): Promise<RequirementModule[]> {
  const [rows] = await db.query<ModuleRow[]>(
    `SELECT id, workspace_id, \`key\`, name, description, domain, domain_key, sort_order
     FROM requirement_modules
     WHERE workspace_id = :workspace_id
     ORDER BY sort_order ASC, id ASC`,
    { workspace_id: workspaceId },
  );
  return rows.map(mapRow);
}

export async function hasModuleKey(
  workspaceId: number,
  key: string,
  db: Queryable = getPool(),
): Promise<boolean> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT 1 AS ok
     FROM requirement_modules
     WHERE workspace_id = :workspace_id AND \`key\` = :key
     LIMIT 1`,
    { workspace_id: workspaceId, key },
  );
  return rows.length > 0;
}

/** 解析写入用 module_key：优先显式 key，其次推断，最后回落未分类 / 首个模块 */
export async function resolveModuleKey(
  workspaceId: number,
  options: {
    key?: string | null;
    title?: string;
    content?: string;
  } = {},
  db: Queryable = getPool(),
): Promise<string> {
  const modules = await listModules(workspaceId, db);
  const keys = new Set(modules.map((m) => m.key));
  if (options.key && keys.has(options.key)) return options.key;

  const inferred = inferModuleKey(options.title || "", options.content || "");
  if (keys.has(inferred)) return inferred;
  if (keys.has("uncategorized")) return "uncategorized";
  return modules[0]?.key || "uncategorized";
}

export async function seedModulesForWorkspace(
  workspaceId: number,
  db: Queryable = getPool(),
): Promise<number> {
  const [existing] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS cnt
     FROM requirement_modules
     WHERE workspace_id = :workspace_id`,
    { workspace_id: workspaceId },
  );
  if (Number(existing[0]?.cnt || 0) > 0) return 0;

  let inserted = 0;
  for (let i = 0; i < REQUIREMENT_MODULES.length; i++) {
    const mod = REQUIREMENT_MODULES[i]!;
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO requirement_modules
        (workspace_id, \`key\`, name, description, domain, domain_key, sort_order)
       VALUES
        (:workspace_id, :key, :name, :description, :domain, :domain_key, :sort_order)`,
      {
        workspace_id: workspaceId,
        key: mod.key,
        name: mod.name,
        description: mod.description,
        domain: mod.domain,
        domain_key: mod.domainKey,
        sort_order: i,
      },
    );
    inserted += result.affectedRows;
  }
  return inserted;
}

/** 确保指定工厂有模块目录；缺则播种默认模板 */
export async function ensureModulesForWorkspace(
  workspaceId: number,
  db: Queryable = getPool(),
): Promise<RequirementModule[]> {
  await seedModulesForWorkspace(workspaceId, db);
  return listModules(workspaceId, db);
}

const KEY_RE = /^[a-z][a-z0-9_]{0,62}$/;

export function normalizeModuleKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 63);
}

export async function createModule(
  workspaceId: number,
  input: {
    key: string;
    name: string;
    description?: string | null;
    domain: string;
    domainKey: string;
  },
  db: Queryable = getPool(),
): Promise<RequirementModule> {
  await ensureModulesForWorkspace(workspaceId, db);

  const key = normalizeModuleKey(input.key);
  if (!KEY_RE.test(key)) {
    throw new Error("模块 key 需为小写字母开头，仅含 a-z / 0-9 / _");
  }
  const name = input.name.trim();
  if (!name) throw new Error("模块名称不能为空");
  const domain = input.domain.trim();
  const domainKey = normalizeModuleKey(input.domainKey || domain);
  if (!domain || !KEY_RE.test(domainKey)) {
    throw new Error("所属域无效");
  }
  let uniqueKey = key;
  if (await hasModuleKey(workspaceId, uniqueKey, db)) {
    uniqueKey = `${key}_${Date.now().toString(36).slice(-4)}`.slice(0, 63);
    if (await hasModuleKey(workspaceId, uniqueKey, db)) {
      throw new Error("该工厂下模块 key 已存在");
    }
  }

  const [maxRows] = await db.query<RowDataPacket[]>(
    `SELECT COALESCE(MAX(sort_order), -1) AS max_sort
     FROM requirement_modules
     WHERE workspace_id = :workspace_id`,
    { workspace_id: workspaceId },
  );
  const sortOrder = Number(maxRows[0]?.max_sort ?? -1) + 1;

  await db.query(
    `INSERT INTO requirement_modules
      (workspace_id, \`key\`, name, description, domain, domain_key, sort_order)
     VALUES
      (:workspace_id, :key, :name, :description, :domain, :domain_key, :sort_order)`,
    {
      workspace_id: workspaceId,
      key: uniqueKey,
      name,
      description: input.description?.trim() || "",
      domain,
      domain_key: domainKey,
      sort_order: sortOrder,
    },
  );

  const created = (await listModules(workspaceId, db)).find(
    (m) => m.key === uniqueKey,
  );
  if (!created) throw new Error("创建功能模块失败");
  return created;
}

export async function updateModule(
  workspaceId: number,
  key: string,
  patch: {
    name?: string;
    description?: string | null;
    domain?: string;
    domainKey?: string;
  },
  db: Queryable = getPool(),
): Promise<RequirementModule | null> {
  const current = (await listModules(workspaceId, db)).find((m) => m.key === key);
  if (!current) return null;

  const name = patch.name?.trim() || current.name;
  const description =
    patch.description === undefined
      ? current.description
      : patch.description?.trim() || "";
  const domain = patch.domain?.trim() || current.domain;
  const domainKey = patch.domainKey
    ? normalizeModuleKey(patch.domainKey)
    : current.domainKey;
  if (patch.domainKey && !KEY_RE.test(domainKey)) {
    throw new Error("所属域 key 无效");
  }

  await db.query(
    `UPDATE requirement_modules
     SET name = :name,
         description = :description,
         domain = :domain,
         domain_key = :domain_key
     WHERE workspace_id = :workspace_id AND \`key\` = :key`,
    {
      workspace_id: workspaceId,
      key,
      name,
      description,
      domain,
      domain_key: domainKey,
    },
  );

  return (
    (await listModules(workspaceId, db)).find((m) => m.key === key) || null
  );
}

export async function deleteModule(
  workspaceId: number,
  key: string,
  db: Queryable = getPool(),
): Promise<boolean> {
  const normalized = normalizeModuleKey(key);
  if (normalized === "uncategorized") {
    throw new Error("不能删除「未分类」模块");
  }
  const exists = await hasModuleKey(workspaceId, normalized, db);
  if (!exists) return false;

  await ensureModulesForWorkspace(workspaceId, db);
  await db.query(
    `UPDATE requirements
     SET module_key = 'uncategorized'
     WHERE workspace_id = :workspace_id AND module_key = :key`,
    { workspace_id: workspaceId, key: normalized },
  );
  const [result] = await db.query<ResultSetHeader>(
    `DELETE FROM requirement_modules
     WHERE workspace_id = :workspace_id AND \`key\` = :key`,
    { workspace_id: workspaceId, key: normalized },
  );
  return result.affectedRows > 0;
}
