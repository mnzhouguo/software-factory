import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { getApiPort, getMysqlConfig, readServerConfig, ROOT } from "./config.js";
import { migrate } from "./db/migrate.js";
import { getPool, pingDb } from "./db/pool.js";
import { opsRouter } from "../../domains/ops/server/routes.js";
import { agentRouter, startAgentDomain } from "../../domains/agent/server/index.js";
import { workspacesRouter } from "../../domains/workspace/server/routes.js";
import { ensureDefaultWorkspace } from "../../domains/workspace/server/store.js";
import { requireAdmin, requireConsole } from "../../domains/task/server/team.js";
import { ensureConnectorSchema, connectorRouter } from "../../domains/agent/server/connectors.js";
import { ensureCollabCatalogSchema, collabCatalogRouter } from "../../domains/agent/server/collabCatalog.js";
import { ensureKnowledgeSchema, knowledgeRouter } from "../../domains/knowledge/server/routes.js";
import {
  ensureExpertPackageSchema,
  expertPackageRouter,
} from "../../domains/knowledge/server/expertPackage.js";

import { workRouter, ensureWorkSchema } from "../../domains/task/server/routes.js";

const app = express();
app.use(cors());
app.use("/api/work", express.json({ limit: "14mb" }));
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

app.use("/api/work", workRouter);
app.get("/api/console/workspaces", async (_req, res) => {
  try {
    const [items] = await getPool().query(
      "SELECT w.id,w.name FROM workspaces w WHERE EXISTS (SELECT 1 FROM team_accounts a LEFT JOIN team_disabled d ON d.member=a.id WHERE a.space=w.id AND d.member IS NULL AND (a.admin=1 OR EXISTS (SELECT 1 FROM team_projects p WHERE p.space=w.id AND p.owner=a.id) OR EXISTS (SELECT 1 FROM team_project_admins g WHERE g.space=w.id AND g.member=a.id))) ORDER BY w.id",
    );
    res.json({ items });
  } catch {
    res.status(503).json({ error: "工作空间加载失败" });
  }
});
app.use("/api", requireConsole);
app.get("/api/console/session", (_req, res) => {
  const { name, expires, platform, admin, space } = res.locals.admin;
  res.json({ name, expires, platform: !!platform, admin: !!admin, homeSpace: space });
});
const platformOnly: express.RequestHandler = (_req, res, next) => {
  if (res.locals.admin.platform) next();
  else res.status(403).json({ error: "仅系统管理员可以操作共享执行服务" });
};
app.use(
  ["/api/agent/runs", "/api/agent/traffic", "/api/agent/cli-config", "/api/agent/workers/:id/cli-config"],
  platformOnly,
);
app.post("/api/workspaces", platformOnly);
app.use(
  "/api/workspaces",
  (req, res, next) => (req.method === "GET" ? next() : requireAdmin(req, res, next)),
  workspacesRouter,
);
app.use("/api", requireAdmin);
app.use("/api/agent", knowledgeRouter);
app.use("/api/agent", expertPackageRouter);
app.use("/api/agent", connectorRouter);
app.use("/api/agent", collabCatalogRouter);
app.use("/api/agent", agentRouter);
app.use("/api", platformOnly, opsRouter);

// Deliver the built console and API from one origin, including deep-link refreshes.
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found" });
});
const webDist = path.join(ROOT, "web", "dist");
app.use(express.static(webDist, { index: false }));
app.get("*", (_req, res) => {
  const index = path.join(webDist, "index.html");
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(503).send("管理台尚未构建完成，请稍后刷新");
});

const port = getApiPort();

async function boot() {
  const mysql = getMysqlConfig();
  await migrate();
  await pingDb();
  await ensureDefaultWorkspace();
  await ensureConnectorSchema();
  await ensureCollabCatalogSchema();
  await ensureKnowledgeSchema();
  await ensureExpertPackageSchema();
  await ensureWorkSchema();
  const cfg = readServerConfig();
  app.listen(port, () => {
    console.log(
      `[oh-server-ma] API http://127.0.0.1:${port}  mysql ${mysql.host}:${mysql.port}/${mysql.database}`,
    );
    console.log(`[oh-server-ma] compile target ${cfg.user}@${cfg.host}:${cfg.port}`);
  });
}

boot().catch((err) => {
  console.error("[oh-server-ma] boot failed", err);
  process.exit(1);
});
