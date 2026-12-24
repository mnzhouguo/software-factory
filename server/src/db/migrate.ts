import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { getMysqlConfig, ROOT } from "../config.js";

const SCHEMA_PATH = path.join(ROOT, "server", "sql", "schema.sql");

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
    await bootstrap.query(sql);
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
    await conn.query(
      "INSERT IGNORE INTO workspaces (slug, name, description) VALUES ('openharmony', '产品研发空间', '产品研发与项目协作')",
    );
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
