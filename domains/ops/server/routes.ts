import { Router } from "express";
import { z } from "zod";
import {
  getPublicConfig,
  writeServerConfig,
} from "../../../server/src/config.js";
import { collectMonitor } from "./monitor.js";
import { getPreset, OP_PRESETS } from "./ops.js";
import { execCommand, execCommandStream, testConnection } from "./ssh.js";

export const opsRouter = Router();

opsRouter.get("/config", (_req, res) => {
  try {
    res.json(getPublicConfig());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

opsRouter.put("/config", (req, res) => {
  try {
    const body = z
      .object({
        host: z.string().min(1),
        port: z.coerce.number().int().positive(),
        user: z.string().min(1),
        uid: z.coerce.number().int().optional(),
        description: z.string().optional().default(""),
      })
      .parse(req.body);

    const saved = writeServerConfig(body);
    res.json({ ok: true, config: { ...saved, ...getPublicConfig() } });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

opsRouter.post("/connection/test", async (_req, res) => {
  try {
    const result = await testConnection();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

opsRouter.get("/monitor", async (_req, res) => {
  try {
    const snapshot = await collectMonitor();
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

opsRouter.get("/ops", (_req, res) => {
  res.json(
    OP_PRESETS.map(({ id, title, description, command }) => ({
      id,
      title,
      description,
      command,
    })),
  );
});

opsRouter.post("/ops/:id", async (req, res) => {
  try {
    const preset = getPreset(req.params.id);
    if (!preset) {
      res.status(404).json({ error: "unknown op" });
      return;
    }
    const result = await execCommand(
      preset.command,
      preset.timeoutMs ?? 60_000,
    );
    res.json({ preset, ...result });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const ExecBody = z.object({
  command: z.string().min(1).max(4000),
  timeoutMs: z.coerce.number().int().positive().max(300_000).optional(),
});

opsRouter.post("/exec", async (req, res) => {
  try {
    const body = ExecBody.parse(req.body);
    if (body.command.includes("\0")) {
      res.status(400).json({ error: "invalid command" });
      return;
    }
    const result = await execCommand(body.command, body.timeoutMs ?? 60_000);
    res.json({ command: body.command, ...result });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/** NDJSON stream: stdout/stderr chunks as they arrive, then exit/error. */
opsRouter.post("/exec/stream", async (req, res) => {
  let body: z.infer<typeof ExecBody>;
  try {
    body = ExecBody.parse(req.body);
  } catch (err) {
    res.status(400).json({ error: String(err) });
    return;
  }
  if (body.command.includes("\0")) {
    res.status(400).json({ error: "invalid command" });
    return;
  }

  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof (res as { flushHeaders?: () => void }).flushHeaders === "function") {
    (res as { flushHeaders: () => void }).flushHeaders();
  }

  const ac = new AbortController();
  const onClientGone = () => {
    if (!res.writableEnded) ac.abort();
  };
  res.on("close", onClientGone);

  const write = (obj: unknown) => {
    if (res.writableEnded) return;
    res.write(`${JSON.stringify(obj)}\n`);
  };

  write({ type: "start", command: body.command });

  try {
    await execCommandStream(body.command, write, {
      timeoutMs: body.timeoutMs ?? 60_000,
      signal: ac.signal,
    });
  } catch (err) {
    if (!ac.signal.aborted) {
      write({ type: "error", message: String(err) });
    }
  } finally {
    res.off("close", onClientGone);
    if (!res.writableEnded) res.end();
  }
});
