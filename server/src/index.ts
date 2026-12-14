import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import {
  getApiPort,
  getMysqlConfig,
  readServerConfig,
  ROOT,
} from "./config.js";
import { migrate } from "./db/migrate.js";
import { pingDb } from "./db/pool.js";
import { requirementsRouter } from "../../domains/goal/server/routes.js";
import { reapStaleAgentRuns } from "../../domains/goal/server/service.js";
import { opsRouter } from "../../domains/ops/server/routes.js";
import {
  agentRouter,
  startAgentDomain,
} from "../../domains/agent/server/index.js";
import { workspacesRouter } from "../../domains/workspace/server/routes.js";
import { ensureDefaultWorkspace } from "../../domains/workspace/server/store.js";
import { ensureConnectorSchema, connectorRouter } from "../../domains/agent/server/connectors.js";
import { ensureKnowledgeSchema, knowledgeRouter } from "../../domains/knowledge/server/routes.js";

import { workRouter, ensureWorkSchema } from '../../domains/task/server/routes.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));
startAgentDomain();

app.get("/api/health", async (_req, res) => {
  let dbOk = false;
  try {
    dbOk = await pingDb();
  } catch {
    dbOk = false;
  }
  res.json({
    ok: true,
    service: "oh-server-ma",
    dbOk,
    ts: new Date().toISOString(),
  });
});

app.use('/api/work', workRouter);
app.use('/api/workspaces', workspacesRouter);
app.use("/api/requirements", requirementsRouter);
app.use("/api/agent", knowledgeRouter);
app.use("/api/agent", connectorRouter);
app.use("/api/agent", agentRouter);
app.use("/api", opsRouter);

// Deliver the built console and API from one origin, including deep-link refreshes.
app.use("/api", (_req, res) => { res.status(404).json({ error: "API endpoint not found" }); });
const webDist = path.join(ROOT, "web", "dist");
if (fs.existsSync(path.join(webDist, "index.html"))) {
  app.use(express.static(webDist, { index: false }));
  app.get("*", (_req, res) => res.sendFile(path.join(webDist, "index.html")));
}

const port = getApiPort();

async function boot() {
  const mysql = getMysqlConfig();
  await migrate();
  await pingDb();
  await ensureDefaultWorkspace();
  await ensureConnectorSchema();
  await ensureKnowledgeSchema();
  await ensureWorkSchema();
  try {
    const reaped = await reapStaleAgentRuns(20);
    if (reaped > 0) {
      console.log(`[oh-server-ma] reaped ${reaped} stale agent run(s)`);
    }
  } catch (err) {
    console.warn("[oh-server-ma] reap stale agent runs failed", err);
  }
  const cfg = readServerConfig();
  app.listen(port, () => {
    console.log(
      `[oh-server-ma] API http://127.0.0.1:${port}  mysql ${mysql.host}:${mysql.port}/${mysql.database}`,
    );
    console.log(
      `[oh-server-ma] compile target ${cfg.user}@${cfg.host}:${cfg.port}`,
    );
  });
}

boot().catch((err) => {
  console.error("[oh-server-ma] boot failed", err);
  process.exit(1);
});

