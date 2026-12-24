import { Router } from "express";
import { z } from "zod";
import {
  SANDBOX_MODES,
  WEB_SEARCH_MODES,
  sandboxModeHint,
} from "../shared/cliConfig.js";
import {
  clearPerWorkerCliConfig,
  getGlobalCliConfig,
  listCliConfigSnapshot,
  setDesiredCliConfig,
  setGlobalCliConfig,
} from "./cliConfigStore.js";
import {
  cancelRun,
  dispatchPrompt,
  getAgentTcpServer,
} from "./orchestration.js";
import { getRun, listRuns } from "./runs.js";
import { clearTraffic, listTraffic } from "./trafficLog.js";
import { listWorkers } from "./workers.js";
import { listEmployees, saveEmployee } from "./employees.js";
import { requireWorkspace } from "../../workspace/server/middleware.js";

export const agentRouter = Router();

agentRouter.use(requireWorkspace);

agentRouter.get("/employees", (req, res) => {
  try {
    res.json({ items: listEmployees(req.workspaceId!) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
agentRouter.post("/employees", (req, res) => {
  try {
    res.status(201).json(saveEmployee(req.workspaceId!, null, req.body));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});
agentRouter.put("/employees/:id", (req, res) => {
  try {
    res.json(saveEmployee(req.workspaceId!, String(req.params.id), req.body));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

const cliConfigBodySchema = z.object({
  sandboxMode: z.enum(SANDBOX_MODES).optional(),
  model: z.string().optional(),
  forceHttps: z.boolean().optional(),
  webSearch: z.enum(WEB_SEARCH_MODES).optional(),
  skipGitRepoCheck: z.boolean().optional(),
  ephemeral: z.boolean().optional(),
  ignoreUserConfig: z.boolean().optional(),
  httpsProxy: z.string().optional(),
  approvalPolicy: z.enum(["on-request", "never"]).optional(),
  sync: z.boolean().optional().default(true),
});

agentRouter.get("/workers", (_req, res) => {
  const items = listWorkers();
  res.json({ items: res.locals.admin?.platform ? items : items.map(({ workerId, name, online, busy }) => ({ workerId, name, online, busy })) });
});

agentRouter.get("/cli-config", (_req, res) => {
  res.json({
    globalDefault: getGlobalCliConfig(),
    sandboxModes: SANDBOX_MODES.map((mode) => ({
      mode,
      hint: sandboxModeHint(mode),
    })),
    webSearchModes: WEB_SEARCH_MODES,
  });
});

agentRouter.put("/cli-config", (req, res) => {
  try {
    const body = cliConfigBodySchema.parse(req.body || {});
    const { sync, ...cfg } = body;
    const globalDefault = setGlobalCliConfig(cfg);
    let push: { sent: string[]; skipped: string[] } | null = null;
    if (sync !== false) {
      const tcp = getAgentTcpServer();
      push = tcp?.configureAll() || { sent: [], skipped: [] };
    }
    res.json({ ok: true, globalDefault, push });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

agentRouter.get("/workers/:workerId/cli-config", (req, res) => {
  res.json(listCliConfigSnapshot(req.params.workerId));
});

agentRouter.put("/workers/:workerId/cli-config", (req, res) => {
  try {
    const body = cliConfigBodySchema.parse(req.body || {});
    const { sync, ...cfg } = body;
    const desired = setDesiredCliConfig(req.params.workerId, cfg);
    let pushed = false;
    if (sync !== false) {
      const tcp = getAgentTcpServer();
      pushed = !!tcp?.configureWorker(req.params.workerId);
    }
    res.json({
      ok: true,
      ...listCliConfigSnapshot(req.params.workerId),
      desired,
      pushed,
    });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

agentRouter.delete("/workers/:workerId/cli-config", (req, res) => {
  const desired = clearPerWorkerCliConfig(req.params.workerId);
  const tcp = getAgentTcpServer();
  const pushed = !!tcp?.configureWorker(req.params.workerId);
  res.json({
    ok: true,
    ...listCliConfigSnapshot(req.params.workerId),
    desired,
    pushed,
  });
});

agentRouter.post("/workers/:workerId/cli-config/sync", (req, res) => {
  const tcp = getAgentTcpServer();
  if (!tcp) {
    res.status(503).json({ error: "Agent TCP server not started" });
    return;
  }
  const pushed = tcp.configureWorker(req.params.workerId);
  if (!pushed) {
    res.status(409).json({
      error: "worker offline or socket unavailable",
      ...listCliConfigSnapshot(req.params.workerId),
    });
    return;
  }
  res.json({ ok: true, pushed: true, ...listCliConfigSnapshot(req.params.workerId) });
});

agentRouter.get("/traffic", (req, res) => {
  const limit = Number(req.query.limit || 200);
  const includeHeartbeat =
    String(req.query.includeHeartbeat || "") === "1" ||
    String(req.query.includeHeartbeat || "") === "true";
  const workerId =
    typeof req.query.workerId === "string" ? req.query.workerId : undefined;
  res.json({
    items: listTraffic({ limit, includeHeartbeat, workerId }),
  });
});

agentRouter.delete("/traffic", (_req, res) => {
  const cleared = clearTraffic();
  res.json({ ok: true, cleared });
});

agentRouter.get("/runs", (req, res) => {
  res.json({ items: listRuns(req.workspaceId!) });
});

agentRouter.get("/runs/:runId", (req, res) => {
  const run = getRun(req.params.runId);
  if (!run) {
    res.status(404).json({ error: "run not found" });
    return;
  }
  const runWs = Number(run.meta?.workspaceId ?? 1);
  if (runWs !== req.workspaceId) {
    res.status(404).json({ error: "run not found" });
    return;
  }
  res.json(run);
});

agentRouter.post("/runs", (req, res) => {
  try {
    const body = z
      .object({
        prompt: z.string().min(1),
        cwd: z.string().optional(),
        meta: z.record(z.unknown()).optional(),
        labels: z.array(z.string()).optional(),
        workerId: z.string().trim().min(1).max(200).optional(),
      })
      .parse(req.body);

    const run = dispatchPrompt({
      ...body,
      workspaceId: req.workspaceId!,
      meta: { ...(body.meta || {}), workspaceId: req.workspaceId! },
    });
    res.status(201).json(run);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

agentRouter.post("/runs/:runId/cancel", (req, res) => {
  try {
    const existing = getRun(req.params.runId);
    if (!existing) {
      res.status(404).json({ error: "run not found" });
      return;
    }
    if (Number(existing.meta?.workspaceId ?? 1) !== req.workspaceId) {
      res.status(404).json({ error: "run not found" });
      return;
    }
    const run = cancelRun(req.params.runId);
    res.json(run);
  } catch (err) {
    const message = String(err);
    const status = message.includes("not found") ? 404 : 400;
    res.status(status).json({ error: message });
  }
});
