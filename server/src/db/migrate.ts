import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { getMysqlConfig, ROOT } from "../config.js";
import {
  REQUIREMENT_MODULES,
  inferModuleKey,
} from "../../../domains/goal/server/modules.js";

const SCHEMA_PATH = path.join(ROOT, "server", "sql", "schema.sql");

async function columnExists(
  conn: mysql.Connection,
  table: string,
  column: string,
): Promise<boolean> {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 AS ok
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [table, column],
  );
  return rows.length > 0;
}

async function tableExists(
  conn: mysql.Connection,
  table: string,
): Promise<boolean> {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 AS ok
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
     LIMIT 1`,
    [table],
  );
  return rows.length > 0;
}

async function ensureRequirementModuleColumn(
  conn: mysql.Connection,
): Promise<void> {
  const exists = await columnExists(conn, "requirements", "module_key");
  if (!exists) {
    await conn.query(
      `ALTER TABLE requirements
       ADD COLUMN module_key VARCHAR(64) NOT NULL DEFAULT 'uncategorized'
       AFTER title`,
    );
    await conn.query(
      `ALTER TABLE requirements
       ADD KEY idx_requirements_module (module_key)`,
    );
  }

  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT id, title, markdown_content
     FROM requirements
     WHERE module_key = 'uncategorized' OR module_key IS NULL OR module_key = ''`,
  );
  for (const row of rows) {
    const next = inferModuleKey(
      String(row.title || ""),
      String(row.markdown_content || ""),
    );
    if (next === "uncategorized") continue;
    await conn.query(`UPDATE requirements SET module_key = ? WHERE id = ?`, [
      next,
      row.id,
    ]);
  }
}

async function ensureDefaultWorkspaceRow(
  conn: mysql.Connection,
): Promise<number> {
  await conn.query(
    `INSERT INTO workspaces (slug, name, description)
     VALUES ('openharmony', 'OpenHarmony', '默认软件工厂 · OpenHarmony 产线工作空间')
     ON DUPLICATE KEY UPDATE name = VALUES(name)`,
  );
  const [existing] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT id FROM workspaces WHERE slug = 'openharmony' LIMIT 1`,
  );
  const id = Number(existing[0]?.id);
  if (!id) throw new Error("failed to ensure default workspace");
  return id;
}

async function ensureWorkspaceColumn(
  conn: mysql.Connection,
  table: string,
  afterColumn: string,
  defaultWorkspaceId: number,
): Promise<void> {
  if (!(await tableExists(conn, table))) return;
  if (await columnExists(conn, table, "workspace_id")) {
    await conn.query(
      `UPDATE ${table} SET workspace_id = ? WHERE workspace_id IS NULL OR workspace_id = 0`,
      [defaultWorkspaceId],
    );
    return;
  }

  await conn.query(
    `ALTER TABLE ${table}
     ADD COLUMN workspace_id BIGINT UNSIGNED NULL AFTER ${afterColumn}`,
  );
  await conn.query(`UPDATE ${table} SET workspace_id = ?`, [defaultWorkspaceId]);
  await conn.query(
    `ALTER TABLE ${table}
     MODIFY COLUMN workspace_id BIGINT UNSIGNED NOT NULL`,
  );
  await conn.query(
    `ALTER TABLE ${table}
     ADD KEY idx_${table}_workspace (workspace_id)`,
  );
}

async function ensureWorkspaceIsolation(conn: mysql.Connection): Promise<void> {
  if (!(await tableExists(conn, "workspaces"))) {
    await conn.query(`
      CREATE TABLE workspaces (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        slug VARCHAR(64) NOT NULL,
        name VARCHAR(120) NOT NULL,
        description VARCHAR(500) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_workspaces_slug (slug)
      ) ENGINE=InnoDB
    `);
  }

  const defaultId = await ensureDefaultWorkspaceRow(conn);
  await ensureWorkspaceColumn(conn, "requirement_sources", "id", defaultId);
  await ensureWorkspaceColumn(conn, "requirements", "id", defaultId);
  await ensureWorkspaceColumn(conn, "agent_runs", "id", defaultId);
}

async function ensureRequirementModulesTable(
  conn: mysql.Connection,
): Promise<void> {
  if (await tableExists(conn, "requirement_modules")) return;
  await conn.query(`
    CREATE TABLE requirement_modules (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      workspace_id BIGINT UNSIGNED NOT NULL,
      \`key\` VARCHAR(64) NOT NULL,
      name VARCHAR(120) NOT NULL,
      description VARCHAR(500) NULL,
      domain VARCHAR(120) NOT NULL,
      domain_key VARCHAR(64) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_requirement_modules_workspace_key (workspace_id, \`key\`),
      KEY idx_requirement_modules_workspace (workspace_id),
      CONSTRAINT fk_requirement_modules_workspace
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB
  `);
}

async function seedRequirementModulesForAllWorkspaces(
  conn: mysql.Connection,
): Promise<void> {
  const [workspaces] = await conn.query<mysql.RowDataPacket[]>(
    "SELECT id FROM workspaces ORDER BY id ASC",
  );
  for (const ws of workspaces) {
    const workspaceId = Number(ws.id);
    const [existing] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM requirement_modules WHERE workspace_id = ?`,
      [workspaceId],
    );
    if (Number(existing[0]?.cnt || 0) > 0) continue;

    for (let i = 0; i < REQUIREMENT_MODULES.length; i++) {
      const mod = REQUIREMENT_MODULES[i]!;
      await conn.query(
        `INSERT INTO requirement_modules
          (workspace_id, \`key\`, name, description, domain, domain_key, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          workspaceId,
          mod.key,
          mod.name,
          mod.description,
          mod.domain,
          mod.domainKey,
          i,
        ],
      );
    }
  }
}

export async function migrate(): Promise<void> {
  const cfg = getMysqlConfig();
  const sql = fs.readFileSync(SCHEMA_PATH, "utf8");

  const bootstrap = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    multipleStatements: true,
  });
  try {
    // Fresh installs: schema already has workspace_id NOT NULL + FK.
    // Existing DBs may fail partial CREATE; follow-up ensure* handles upgrades.
    try {
      await bootstrap.query(sql);
    } catch (err) {
      console.warn(
        "[db] schema bootstrap warned (continuing with incremental migrate):",
        err instanceof Error ? err.message : err,
      );
    }
  } finally {
    await bootstrap.end();
  }

  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    multipleStatements: true,
  });
  try {
    await ensureWorkspaceIsolation(conn);
    await ensureRequirementModuleColumn(conn);
    await ensureRequirementModulesTable(conn);
    await seedRequirementModulesForAllWorkspaces(conn);
  } finally {
    await conn.end();
  }
}

const isDirect =
  process.argv[1] &&
  (process.argv[1].endsWith("migrate.ts") ||
    process.argv[1].endsWith("migrate.js"));

if (isDirect) {
  migrate()
    .then(() => {
      console.log("[db] migrate ok");
      process.exit(0);
    })
    .catch((err) => {
      console.error("[db] migrate failed", err);
      process.exit(1);
    });
}
