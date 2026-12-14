import { getPool } from "../db/pool.js";

const pool = getPool();
const conn = await pool.getConnection();

try {
  await conn.beginTransaction();
  await conn.query("SET FOREIGN_KEY_CHECKS=0");

  const [r1] = await conn.query<{ affectedRows: number } & object>(
    "DELETE FROM agent_runs",
  );
  const [r2] = await conn.query<{ affectedRows: number } & object>(
    "DELETE FROM requirements",
  );
  const [r3] = await conn.query<{ affectedRows: number } & object>(
    "DELETE FROM requirement_sources",
  );

  await conn.query("ALTER TABLE agent_runs AUTO_INCREMENT = 1");
  await conn.query("ALTER TABLE requirements AUTO_INCREMENT = 1");
  await conn.query("ALTER TABLE requirement_sources AUTO_INCREMENT = 1");
  await conn.query("SET FOREIGN_KEY_CHECKS=1");
  await conn.commit();

  console.log(
    JSON.stringify({
      ok: true,
      agent_runs: (r1 as { affectedRows: number }).affectedRows,
      requirements: (r2 as { affectedRows: number }).affectedRows,
      requirement_sources: (r3 as { affectedRows: number }).affectedRows,
    }),
  );
} catch (err) {
  await conn.rollback();
  throw err;
} finally {
  conn.release();
  await pool.end();
}
