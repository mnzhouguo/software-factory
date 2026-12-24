import { Router } from "express";
import { z } from "zod";
import {
  createWorkspace,
  getWorkspace,
  listWorkspaces,
  updateWorkspace,
} from "./store.js";

export const workspacesRouter = Router();

workspacesRouter.get("/", async (_req, res) => {
  try {
    const items = await listWorkspaces(res.locals.admin.platform ? undefined : _req.workspaceId);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

workspacesRouter.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "无效的工作空间 ID" });
      return;
    }
    if (id !== req.workspaceId) {
      res.status(403).json({ error: "请先登录目标工作空间" });
      return;
    }
    const item = await getWorkspace(id);
    if (!item) {
      res.status(404).json({ error: "工作空间不存在" });
      return;
    }
    res.json({ item });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const CreateBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/i)
    .optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

workspacesRouter.post("/", async (req, res) => {
  try {
    const body = CreateBody.parse(req.body || {});
    const item = await createWorkspace(body);
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

const PatchBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

workspacesRouter.patch("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "无效的工作空间 ID" });
      return;
    }
    if (id !== req.workspaceId) {
      res.status(403).json({ error: "请先登录目标工作空间" });
      return;
    }
    const body = PatchBody.parse(req.body || {});
    const item = await updateWorkspace(id, body);
    res.json({ item });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});
