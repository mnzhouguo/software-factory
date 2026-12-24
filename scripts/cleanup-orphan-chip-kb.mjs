import { getPool } from "../server/src/db/pool.js";

const orphan = "4d1b6d68-dc66-4592-bc94-1a9761f33157";
const pool = getPool();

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
