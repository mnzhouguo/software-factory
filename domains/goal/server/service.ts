import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "../../../server/src/db/pool.js";
import { generateRequirementWithCodex } from "../../agent/server/codexAgent.js";
import {
  ensureModulesForWorkspace,
  resolveModuleKey,
} from "./moduleStore.js";
import { getRequirementModule } from "./modules.js";
import type {
  AgentRun,
  ClarificationItem,
  Requirement,
  RequirementSource,
  SourceType,
} from "./types.js";

type ReqRow = Requirement & RowDataPacket;
type SourceRow = RequirementSource & RowDataPacket;
type RunRow = AgentRun & RowDataPacket;

function asJson(value: unknown): string | null {
  if (value == null) return null;
  return JSON.stringify(value);
}

export async function listRequirements(params: {
  workspaceId: number;
  status?: string;
  keyword?: string;
  moduleKey?: string;
}): Promise<Requirement[]> {
  const pool = getPool();
  const where: string[] = ["r.workspace_id = :workspace_id"];
  const values: Record<string, unknown> = {
    workspace_id: params.workspaceId,
  };
  if (params.status) {
    where.push("r.status = :status");
    values.status = params.status;
  }
  if (params.moduleKey) {
    where.push("r.module_key = :module_key");
    values.module_key = params.moduleKey;
  }
  if (params.keyword) {
    where.push("(r.title LIKE :kw OR r.markdown_content LIKE :kw)");
    values.kw = `%${params.keyword}%`;
  }
  const sql = `
    SELECT
      r.*,
      ar.status AS latest_run_status,
      ar.error_text AS latest_run_error
    FROM requirements r
    LEFT JOIN agent_runs ar ON ar.id = r.latest_run_id
    WHERE ${where.join(" AND ")}
    ORDER BY r.updated_at DESC, r.id DESC
    LIMIT 200
  `;
  const [rows] = await pool.query<ReqRow[]>(sql, values as never);
  return rows;
}

export async function getRequirement(
  id: number,
  workspaceId: number,
): Promise<{
  requirement: Requirement;
  source: RequirementSource | null;
  latestRun: AgentRun | null;
} | null> {
  const pool = getPool();
  const [rows] = await pool.query<ReqRow[]>(
    "SELECT * FROM requirements WHERE id = :id AND workspace_id = :workspace_id",
    { id, workspace_id: workspaceId },
  );
  const requirement = rows[0];
  if (!requirement) return null;

  let source: RequirementSource | null = null;
  if (requirement.source_id) {
    const [sources] = await pool.query<SourceRow[]>(
      "SELECT * FROM requirement_sources WHERE id = :id AND workspace_id = :workspace_id",
      { id: requirement.source_id, workspace_id: workspaceId },
    );
    source = sources[0] || null;
  }

  let latestRun: AgentRun | null = null;
  if (requirement.latest_run_id) {
    const [runs] = await pool.query<RunRow[]>(
      "SELECT * FROM agent_runs WHERE id = :id AND workspace_id = :workspace_id",
      { id: requirement.latest_run_id, workspace_id: workspaceId },
    );
    latestRun = runs[0] || null;
  }

  return { requirement, source, latestRun };
}

export async function updateRequirement(
  id: number,
  workspaceId: number,
  patch: {
    title?: string;
    markdown_content?: string;
    status?: string;
    module_key?: string;
  },
): Promise<Requirement | null> {
  const pool = getPool();
  const fields: string[] = [];
  const values: Record<string, unknown> = { id, workspace_id: workspaceId };
  if (patch.title != null) {
    fields.push("title = :title");
    values.title = patch.title;
  }
  if (patch.markdown_content != null) {
    fields.push("markdown_content = :markdown_content");
    values.markdown_content = patch.markdown_content;
  }
  if (patch.status != null) {
    fields.push("status = :status");
    values.status = patch.status;
  }
  if (patch.module_key != null) {
    const key = await resolveModuleKey(workspaceId, {
      key: patch.module_key,
    });
    fields.push("module_key = :module_key");
    values.module_key = key;
  }
  if (!fields.length) {
    return (await getRequirement(id, workspaceId))?.requirement || null;
  }

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE requirements SET ${fields.join(", ")}
     WHERE id = :id AND workspace_id = :workspace_id`,
    values as never,
  );
  if (!result.affectedRows) return null;
  return (await getRequirement(id, workspaceId))?.requirement || null;
}

export async function createAndGenerate(input: {
  workspaceId: number;
  sourceType: SourceType;
  title: string;
  content: string;
  moduleKey?: string;
  meta?: unknown;
}): Promise<{
  requirementId: number;
  runId: number;
}> {
  const pool = getPool();
  const conn = await pool.getConnection();
  let requirementId = 0;
  let runId = 0;
  const modules = await ensureModulesForWorkspace(input.workspaceId, conn);
  const moduleKey = await resolveModuleKey(
    input.workspaceId,
    {
      key: input.moduleKey,
      title: input.title,
      content: input.content,
    },
    conn,
  );
  const moduleName =
    modules.find((m) => m.key === moduleKey)?.name ||
    getRequirementModule(moduleKey).name;

  try {
    await conn.beginTransaction();

    const [sourceResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO requirement_sources (workspace_id, type, title, raw_content, meta_json)
       VALUES (:workspace_id, :type, :title, :raw_content, :meta_json)`,
      {
        workspace_id: input.workspaceId,
        type: input.sourceType,
        title: input.title,
        raw_content: input.content,
        meta_json: asJson({
          ...(typeof input.meta === "object" && input.meta
            ? (input.meta as Record<string, unknown>)
            : {}),
          moduleKey,
          moduleName,
        }),
      },
    );
    const sourceId = sourceResult.insertId;

    const placeholder = [
      `# ${input.title}`,
      "",
      "> 需求 Agent 生成中，请稍候…",
      "",
      "## 原始材料摘要",
      "",
      "（生成完成后将替换为本需求正文）",
      "",
    ].join("\n");

    const [reqResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO requirements
        (workspace_id, source_id, title, module_key, status, markdown_content, clarification_json)
       VALUES
        (:workspace_id, :source_id, :title, :module_key, 'draft', :markdown_content, :clarification_json)`,
      {
        workspace_id: input.workspaceId,
        source_id: sourceId,
        title: input.title,
        module_key: moduleKey,
        markdown_content: placeholder,
        clarification_json: asJson([]),
      },
    );
    requirementId = reqResult.insertId;

    const [runResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO agent_runs
        (workspace_id, requirement_id, agent_type, status, prompt_text, started_at)
       VALUES
        (:workspace_id, :requirement_id, 'requirement', 'running', :prompt_text, UTC_TIMESTAMP())`,
      {
        workspace_id: input.workspaceId,
        requirement_id: requirementId,
        prompt_text: `generate from ${input.sourceType}`,
      },
    );
    runId = runResult.insertId;

    await conn.query(
      "UPDATE requirements SET latest_run_id = :run_id WHERE id = :id",
      { run_id: runId, id: requirementId },
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // async generation after commit
  void runGeneration({
    requirementId,
    runId,
    sourceType: input.sourceType,
    title: input.title,
    content: input.content,
  });

  return { requirementId, runId };
}

async function runGeneration(input: {
  requirementId: number;
  runId: number;
  sourceType: SourceType;
  title: string;
  content: string;
}) {
  const pool = getPool();
  try {
    const result = await generateRequirementWithCodex({
      sourceType: input.sourceType,
      title: input.title,
      content: input.content,
      runId: input.runId,
    });

    const clarifications: ClarificationItem[] = result.clarifications || [];
    const status = clarifications.length > 0 ? "clarifying" : "ready";

    await pool.query(
      `UPDATE requirements
       SET title = :title,
           markdown_content = :markdown_content,
           clarification_json = :clarification_json,
           status = :status
       WHERE id = :id`,
      {
        id: input.requirementId,
        title: result.title,
        markdown_content: result.markdown,
        clarification_json: asJson(clarifications),
        status,
      },
    );

    await pool.query(
      `UPDATE agent_runs
       SET status = 'succeeded',
           output_text = :output_text,
           finished_at = UTC_TIMESTAMP()
       WHERE id = :id`,
      {
        id: input.runId,
        output_text: result.rawOutput.slice(0, 60000),
      },
    );
  } catch (err) {
    await pool.query(
      `UPDATE agent_runs
       SET status = 'failed',
           error_text = :error_text,
           finished_at = UTC_TIMESTAMP()
       WHERE id = :id`,
      {
        id: input.runId,
        error_text: String(err).slice(0, 8000),
      },
    );
    await pool.query(
      `UPDATE requirements
       SET markdown_content = CONCAT(
         markdown_content,
         '\n\n---\n\n## 生成失败\n\n',
         :error_text
       ),
       status = 'draft'
       WHERE id = :id`,
      {
        id: input.requirementId,
        error_text: String(err).slice(0, 2000),
      },
    );
  }
}

/** 回收中断后残留的 running/queued 任务（进程重启、Agent 超时未回写） */
export async function reapStaleAgentRuns(maxAgeMinutes = 30): Promise<number> {
  const pool = getPool();
  const age = Math.max(1, maxAgeMinutes);
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE agent_runs
     SET status = 'failed',
         error_text = COALESCE(
           NULLIF(error_text, ''),
           '任务已中断或超时（服务重启/生成进程未回写），请重新生成'
         ),
         finished_at = UTC_TIMESTAMP()
     WHERE status IN ('queued', 'running')
       AND COALESCE(started_at, created_at) < (UTC_TIMESTAMP() - INTERVAL ${age} MINUTE)`,
  );
  return result.affectedRows || 0;
}

export async function regenerate(
  requirementId: number,
  workspaceId: number,
): Promise<number> {
  const detail = await getRequirement(requirementId, workspaceId);
  if (!detail?.source) {
    throw new Error("缺少原始材料，无法重新生成");
  }
  const pool = getPool();
  const [runResult] = await pool.query<ResultSetHeader>(
    `INSERT INTO agent_runs
      (workspace_id, requirement_id, agent_type, status, prompt_text, started_at)
     VALUES
      (:workspace_id, :requirement_id, 'requirement', 'running', :prompt_text, UTC_TIMESTAMP())`,
    {
      workspace_id: workspaceId,
      requirement_id: requirementId,
      prompt_text: `regenerate from ${detail.source.type}`,
    },
  );
  const runId = runResult.insertId;
  await pool.query(
    `UPDATE requirements
     SET latest_run_id = :run_id, status = 'draft'
     WHERE id = :id AND workspace_id = :workspace_id`,
    { run_id: runId, id: requirementId, workspace_id: workspaceId },
  );

  void runGeneration({
    requirementId,
    runId,
    sourceType: detail.source.type,
    title: detail.requirement.title,
    content: detail.source.raw_content,
  });

  return runId;
}
