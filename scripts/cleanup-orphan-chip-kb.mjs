import mysql from "mysql2/promise";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env") });

const orphan = "4d1b6d68-dc66-4592-bc94-1a9761f33157";
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3307),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "root",
  database: process.env.MYSQL_DATABASE || "oh_factory",
});

const [before] = await pool.query(
  "SELECT id, agent_id, name FROM agent_knowledge_bases",
);
console.log("kbs before", before);

await pool.query("DELETE FROM agent_expert_packages WHERE agent_id = ?", [
  orphan,
]);
const [bases] = await pool.query(
  "SELECT id FROM agent_knowledge_bases WHERE agent_id = ?",
  [orphan],
);
for (const b of bases) {
  await pool.query(
    "DELETE FROM agent_knowledge_documents WHERE knowledge_base_id = ?",
    [b.id],
  );
}
await pool.query("DELETE FROM agent_knowledge_bases WHERE agent_id = ?", [
  orphan,
]);
await pool.query("DELETE FROM agent_skills WHERE agent_id = ?", [orphan]);

const [after] = await pool.query(
  "SELECT id, agent_id, name FROM agent_knowledge_bases",
);
console.log("kbs after", after);
const [pkgs] = await pool.query(
  "SELECT agent_id, version FROM agent_expert_packages",
);
console.log("pkgs", pkgs);
await pool.end();
