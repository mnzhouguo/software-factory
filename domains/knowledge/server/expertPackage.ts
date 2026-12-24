import { createHash, randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { getPool } from "../../../server/src/db/pool.js";
import { listEmployees } from "../../agent/server/employees.js";
import { requireWorkspace } from "../../workspace/server/middleware.js";

export const expertPackageRouter = Router();
expertPackageRouter.use(requireWorkspace);

export async function ensureExpertPackageSchema(): Promise<void> {
  await getPool().query(`CREATE TABLE IF NOT EXISTS agent_expert_packages (
    id CHAR(36) NOT NULL PRIMARY KEY,
    workspace_id BIGINT UNSIGNED NOT NULL,
    agent_id CHAR(36) NOT NULL,
    version INT UNSIGNED NOT NULL,
    payload LONGTEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_agent_package_version (workspace_id, agent_id, version),
    KEY idx_agent_package_latest (workspace_id, agent_id, version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

function contentHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function agentExists(req: Request, res: Response): boolean {
  const agent = listEmployees(req.workspaceId!).find(
    (item) => item.id === req.params.agentId,
  );
  if (!agent) res.status(404).json({ error: "Agent 不存在" });
  return !!agent;
}

function handler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response) => {
    void fn(req, res).catch((error: unknown) => {
      if (error instanceof z.ZodError || error instanceof SyntaxError) {
        res.status(400).json({ error: String(error) });
      } else {
        console.error("[expert-package]", error);
        res.status(500).json({
          error: error instanceof Error ? error.message : "操作失败",
        });
      }
    });
  };
}

type SkillSnap = {
  id: string;
  action: string;
  name: string;
  skillMd: string;
  publishedVersion: number;
  contentHash: string;
};

type KnowledgeSnap = {
  id: string;
  path: string;
  content: string;
  version: number;
  contentHash: string;
};

type PackagePayload = {
  employeeId: string;
  packageVersion: number;
  createdAt: string;
  requiresLocal: string[];
  /** 专家人设 / 系统提示词（云端档案发布进包）。 */
  systemPrompt: string;
  skills: SkillSnap[];
  knowledge: KnowledgeSnap[];
  manifest: {
    skillCount: number;
    knowledgeCount: number;
    skillActions: string[];
  };
};

async function loadPublishedSkills(
  workspaceId: number,
  agentId: string,
): Promise<SkillSnap[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id, action, published_name AS name, published_content AS skillMd,
      published_version AS publishedVersion
     FROM agent_skills
     WHERE workspace_id = ? AND agent_id = ? AND published_version IS NOT NULL
     ORDER BY action`,
    [workspaceId, agentId],
  );
  return rows.map((row) => {
    const skillMd = String(row.skillMd ?? "");
    return {
      id: String(row.id),
      action: String(row.action),
      name: String(row.name),
      skillMd,
      publishedVersion: Number(row.publishedVersion),
      contentHash: contentHash(skillMd),
    };
  });
}

async function loadKnowledgeDocs(
  workspaceId: number,
  agentId: string,
  documentIds: string[] | undefined,
): Promise<KnowledgeSnap[]> {
  const [bases] = await getPool().query<RowDataPacket[]>(
    "SELECT id FROM agent_knowledge_bases WHERE workspace_id = ? AND agent_id = ?",
    [workspaceId, agentId],
  );
  if (!bases[0]) return [];
  const knowledgeBaseId = String(bases[0].id);
  let rows: RowDataPacket[];
  if (documentIds?.length) {
    const placeholders = documentIds.map(() => "?").join(",");
    const [matched] = await getPool().query<RowDataPacket[]>(
      `SELECT id, path, content, version FROM agent_knowledge_documents
       WHERE knowledge_base_id = ? AND id IN (${placeholders}) ORDER BY path`,
      [knowledgeBaseId, ...documentIds],
    );
    rows = matched;
  } else {
    const [all] = await getPool().query<RowDataPacket[]>(
      `SELECT id, path, content, version FROM agent_knowledge_documents
       WHERE knowledge_base_id = ? ORDER BY path`,
      [knowledgeBaseId],
    );
    rows = all;
  }
  return rows.map((row) => {
    const content = String(row.content ?? "");
    return {
      id: String(row.id),
      path: String(row.path),
      content,
      version: Number(row.version),
      contentHash: contentHash(content),
    };
  });
}

function toResponse(payload: PackagePayload) {
  return {
    employeeId: payload.employeeId,
    version: payload.packageVersion,
    createdAt: payload.createdAt,
    requiresLocal: payload.requiresLocal,
    systemPrompt: payload.systemPrompt ?? "",
    manifest: payload.manifest,
    skills: payload.skills,
    knowledge: payload.knowledge,
  };
}

expertPackageRouter.get(
  "/employees/:agentId/expert-package/latest",
  handler(async (req, res) => {
    if (!agentExists(req, res)) return;
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT payload FROM agent_expert_packages
       WHERE workspace_id = ? AND agent_id = ?
       ORDER BY version DESC LIMIT 1`,
      [req.workspaceId, req.params.agentId],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "尚未发布专家包" });
      return;
    }
    const payload = JSON.parse(String(rows[0].payload)) as PackagePayload;
    res.json(toResponse(payload));
  }),
);

expertPackageRouter.get(
  "/employees/:agentId/expert-package/versions/:version",
  handler(async (req, res) => {
    if (!agentExists(req, res)) return;
    const version = z.coerce.number().int().positive().parse(req.params.version);
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT payload FROM agent_expert_packages
       WHERE workspace_id = ? AND agent_id = ? AND version = ?`,
      [req.workspaceId, req.params.agentId, version],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "专家包版本不存在" });
      return;
    }
    const payload = JSON.parse(String(rows[0].payload)) as PackagePayload;
    res.json(toResponse(payload));
  }),
);

expertPackageRouter.get(
  "/employees/:agentId/expert-package",
  handler(async (req, res) => {
    if (!agentExists(req, res)) return;
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT version, created_at AS createdAt FROM agent_expert_packages
       WHERE workspace_id = ? AND agent_id = ?
       ORDER BY version DESC`,
      [req.workspaceId, req.params.agentId],
    );
    res.json({
      items: rows.map((row) => ({
        version: Number(row.version),
        createdAt: row.createdAt,
      })),
    });
  }),
);

expertPackageRouter.post(
  "/employees/:agentId/expert-package/publish",
  handler(async (req, res) => {
    if (!agentExists(req, res)) return;
    const body = z
      .object({
        knowledgeDocumentIds: z.array(z.string().uuid()).optional(),
        requiresLocal: z.array(z.string().min(1).max(120)).max(32).optional(),
      })
      .parse(req.body ?? {});

    const skills = await loadPublishedSkills(
      req.workspaceId!,
      req.params.agentId,
    );
    if (!skills.length) {
      res.status(400).json({ error: "没有已发布的 Skill，无法打包" });
      return;
    }

    const knowledge = await loadKnowledgeDocs(
      req.workspaceId!,
      req.params.agentId,
      body.knowledgeDocumentIds,
    );
    if (
      body.knowledgeDocumentIds?.length &&
      knowledge.length !== body.knowledgeDocumentIds.length
    ) {
      res.status(400).json({ error: "部分知识文档不存在或不属于该专家" });
      return;
    }

    const [versionRows] = await getPool().query<RowDataPacket[]>(
      `SELECT COALESCE(MAX(version), 0) AS maxVersion FROM agent_expert_packages
       WHERE workspace_id = ? AND agent_id = ?`,
      [req.workspaceId, req.params.agentId],
    );
    const nextVersion = Number(versionRows[0]?.maxVersion ?? 0) + 1;
    const createdAt = new Date().toISOString();
    const agent = listEmployees(req.workspaceId!).find(
      (item) => item.id === req.params.agentId,
    );
    const systemPrompt = (agent?.systemPrompt ?? "").trim();
    const payload: PackagePayload = {
      employeeId: req.params.agentId,
      packageVersion: nextVersion,
      createdAt,
      requiresLocal: body.requiresLocal ?? ["deveco-device-cli"],
      systemPrompt,
      skills,
      knowledge,
      manifest: {
        skillCount: skills.length,
        knowledgeCount: knowledge.length,
        skillActions: skills.map((item) => item.action),
      },
    };

    const id = randomUUID();
    try {
      await getPool().query(
        `INSERT INTO agent_expert_packages
          (id, workspace_id, agent_id, version, payload)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          req.workspaceId,
          req.params.agentId,
          nextVersion,
          JSON.stringify(payload),
        ],
      );
    } catch (error) {
      if ((error as { code?: string })?.code === "ER_DUP_ENTRY") {
        res.status(409).json({ error: "专家包版本冲突，请重试" });
        return;
      }
      throw error;
    }

    res.status(201).json(toResponse(payload));
  }),
);
