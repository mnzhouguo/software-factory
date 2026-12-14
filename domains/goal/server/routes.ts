import { Router } from "express";
import { z } from "zod";
import { requireWorkspace } from "../../workspace/server/middleware.js";
import {
  createModule,
  deleteModule,
  ensureModulesForWorkspace,
  hasModuleKey,
  updateModule,
} from "./moduleStore.js";
import {
  createAndGenerate,
  getRequirement,
  listRequirements,
  regenerate,
  updateRequirement,
} from "./service.js";
import {
  bootstrapWecom,
  fetchWecomHistory,
  getWecomDefaults,
  listWecomSessions,
  owcDoctor,
} from "./wecomOwc.js";

export const requirementsRouter = Router();
requirementsRouter.use(requireWorkspace);

requirementsRouter.get("/modules", async (req, res) => {
  try {
    const items = await ensureModulesForWorkspace(req.workspaceId!);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const ModuleCreateBody = z.object({
  key: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
  domain: z.string().min(1).max(120),
  domainKey: z.string().min(1).max(64),
});

const ModulePatchBody = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  domain: z.string().min(1).max(120).optional(),
  domainKey: z.string().min(1).max(64).optional(),
});

requirementsRouter.post("/modules", async (req, res) => {
  try {
    const body = ModuleCreateBody.parse(req.body);
    const item = await createModule(req.workspaceId!, body);
    res.status(201).json({ ok: true, item });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

requirementsRouter.patch("/modules/:key", async (req, res) => {
  try {
    const key = String(req.params.key || "").trim();
    if (!key) {
      res.status(400).json({ error: "缺少模块 key" });
      return;
    }
    const body = ModulePatchBody.parse(req.body);
    const item = await updateModule(req.workspaceId!, key, body);
    if (!item) {
      res.status(404).json({ error: "功能模块不存在" });
      return;
    }
    res.json({ ok: true, item });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

requirementsRouter.delete("/modules/:key", async (req, res) => {
  try {
    const key = String(req.params.key || "").trim();
    if (!key) {
      res.status(400).json({ error: "缺少模块 key" });
      return;
    }
    const ok = await deleteModule(req.workspaceId!, key);
    if (!ok) {
      res.status(404).json({ error: "功能模块不存在" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

requirementsRouter.get("/", async (req, res) => {
  try {
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const keyword =
      typeof req.query.keyword === "string" ? req.query.keyword : undefined;
    const moduleKey =
      typeof req.query.moduleKey === "string" ? req.query.moduleKey : undefined;
    const rows = await listRequirements({
      workspaceId: req.workspaceId!,
      status,
      keyword,
      moduleKey,
    });
    res.json({ items: rows });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

requirementsRouter.get("/wecom/defaults", (_req, res) => {
  res.json({ ok: true, ...getWecomDefaults() });
});

requirementsRouter.get("/wecom/status", async (_req, res) => {
  try {
    const status = await owcDoctor();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

requirementsRouter.get("/wecom/bootstrap", async (_req, res) => {
  try {
    const data = await bootstrapWecom();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const WecomSessionsQuery = z.object({
  account: z.string().min(1).optional(),
  query: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  groupsOnly: z
    .union([
      z.literal("1"),
      z.literal("true"),
      z.literal("0"),
      z.literal("false"),
    ])
    .optional(),
});

requirementsRouter.get("/wecom/sessions", async (req, res) => {
  try {
    const q = WecomSessionsQuery.parse(req.query);
    const groupsOnly = !(q.groupsOnly === "0" || q.groupsOnly === "false");
    const result = await listWecomSessions({
      account: q.account,
      query: q.query,
      limit: q.limit,
      groupsOnly,
    });
    res.json({
      ok: true,
      account: result.account,
      count: result.items.length,
      items: result.items,
    });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

const WecomHistoryQuery = z.object({
  account: z.string().min(1).optional(),
  conv: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  refresh: z
    .union([
      z.literal("1"),
      z.literal("true"),
      z.literal("0"),
      z.literal("false"),
    ])
    .optional(),
});

requirementsRouter.get("/wecom/history", async (req, res) => {
  try {
    const q = WecomHistoryQuery.parse(req.query);
    const history = await fetchWecomHistory({
      account: q.account,
      conv: q.conv,
      limit: q.limit,
      refresh: q.refresh === "1" || q.refresh === "true",
    });
    res.json({
      ok: true,
      account: history.account,
      conv: history.conv,
      limit: history.limit,
      count: history.count,
      content: history.content,
      items: history.items,
    });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

const WecomGenerateBody = z.object({
  account: z.string().min(1).optional(),
  conv: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(200).optional(),
  title: z.string().min(1).max(200).optional(),
  refresh: z.boolean().optional(),
  moduleKey: z.string().min(1).optional(),
  content: z.string().min(10).max(200_000).optional(),
});

requirementsRouter.post("/wecom/generate", async (req, res) => {
  try {
    const body = WecomGenerateBody.parse(req.body || {});
    const edited = body.content?.trim();

    let account = body.account;
    let conv = body.conv || getWecomDefaults().conv;
    let count = 0;
    let content = edited || "";
    let metaExtra: Record<string, unknown> = {};

    if (edited) {
      content = edited;
      count = edited.split(/\r?\n/).filter(Boolean).length;
      metaExtra = { fromPreview: true };
    } else {
      const history = await fetchWecomHistory({
        account: body.account,
        conv: body.conv,
        limit: body.limit ?? 50,
        refresh: body.refresh,
      });
      account = history.account;
      conv = history.conv;
      count = history.count;
      content = history.content;
      metaExtra = {
        fromPreview: false,
        limit: history.limit,
        sampleMessageIds: history.items.slice(0, 5).map((m) => m.message_id),
      };
    }

    const title = body.title?.trim() || `${conv} · 需求草稿`;
    const result = await createAndGenerate({
      workspaceId: req.workspaceId!,
      sourceType: "wechat_chat",
      title,
      content,
      moduleKey: body.moduleKey,
      meta: {
        provider: "open-wechat-cli",
        account,
        conv,
        count,
        ...metaExtra,
      },
    });
    res.status(202).json({
      ok: true,
      ...result,
      conv,
      count,
      message: `已从企微群「${conv}」整理 ${count} 条材料，需求 Agent 已启动`,
    });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

requirementsRouter.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const detail = await getRequirement(id, req.workspaceId!);
    if (!detail) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const GenerateBody = z.object({
  sourceType: z.enum(["wechat_chat", "meeting_transcript", "manual"]),
  title: z.string().min(1).max(200),
  content: z.string().min(10).max(200_000),
  moduleKey: z.string().min(1).optional(),
  meta: z.unknown().optional(),
});

requirementsRouter.post("/generate", async (req, res) => {
  try {
    const body = GenerateBody.parse(req.body);
    const result = await createAndGenerate({
      ...body,
      workspaceId: req.workspaceId!,
    });
    res.status(202).json({
      ok: true,
      ...result,
      message: "需求 Agent 已启动（本地 Codex）",
    });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

requirementsRouter.post("/:id/regenerate", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const runId = await regenerate(id, req.workspaceId!);
    res.status(202).json({ ok: true, requirementId: id, runId });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

const PatchBody = z.object({
  title: z.string().min(1).max(200).optional(),
  markdown_content: z.string().min(1).optional(),
  status: z.enum(["draft", "clarifying", "ready", "archived"]).optional(),
  module_key: z.string().min(1).max(64).optional(),
});

requirementsRouter.patch("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = PatchBody.parse(req.body);
    if (body.module_key) {
      const ok = await hasModuleKey(req.workspaceId!, body.module_key);
      if (!ok) {
        res.status(400).json({ error: "无效的功能模块" });
        return;
      }
    }
    const updated = await updateRequirement(id, req.workspaceId!, body);
    if (!updated) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ ok: true, requirement: updated });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});
