import { getPool } from "../db/pool.js";
import { reapStaleAgentRuns } from "../../../domains/goal/server/service.js";

const minutes = Number(process.argv[2] || 1);
const n = await reapStaleAgentRuns(minutes);
console.log(`[reap] affected=${n} (age>${minutes}m)`);

const pool = getPool();
const [rows] = await pool.query(
  "SELECT id, requirement_id, status, started_at FROM agent_runs WHERE status IN ('running','queued')",
);
console.log("[reap] still_active=", rows);
await pool.end();
