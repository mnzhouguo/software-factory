import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../../server/src/config.js";
import type { RunStatus } from "../shared/protocol.js";
import type { AgentRunRecord } from "./model.js";

const runsFile = process.env.AGENT_RUNS_FILE || path.join(ROOT, ".data", "agent-runs.json");
const runs = new Map<string, AgentRunRecord>();
let recoveredInterruptedRuns = false;
if (fs.existsSync(runsFile)) {
  const saved: unknown = JSON.parse(fs.readFileSync(runsFile, "utf8"));
  if (!Array.isArray(saved)) throw new Error("Invalid agent run history");
  for (const item of saved as AgentRunRecord[]) {
    if (!item || typeof item.runId !== "string") throw new Error("Invalid agent run record");
    // A server restart loses the live TCP session; do not report old work as running.
    if (["queued", "dispatched", "running"].includes(item.status)) {
      item.status = "failed";
      item.error = "服务重启，执行状态已中断。请检查远端结果后重新下发。";
      item.updatedAt = item.finishedAt = new Date().toISOString();
      recoveredInterruptedRuns = true;
    }
    runs.set(item.runId, item);
  }
}

function persist() {
  fs.mkdirSync(path.dirname(runsFile), { recursive: true });
  const temp = `${runsFile}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify([...runs.values()], null, 2), "utf8");
  fs.renameSync(temp, runsFile);
}
if (recoveredInterruptedRuns) persist();

function touch(run: AgentRunRecord): AgentRunRecord {
  run.updatedAt = new Date().toISOString();
  persist();
  return run;
}

export function createRun(input: {
  prompt: string;
  cwd?: string;
  workspaceId?: number;
  meta?: Record<string, unknown>;
}): AgentRunRecord {
  const now = new Date().toISOString();
  const run: AgentRunRecord = {
    runId: randomUUID(),
    status: "queued",
    workerId: null,
    prompt: input.prompt,
    cwd: input.cwd,
    meta: {
      ...(input.meta || {}),
      workspaceId:
        input.workspaceId ??
        (Number(input.meta?.workspaceId) || 1),
    },
    progress: [],
    createdAt: now,
    updatedAt: now,
  };
  runs.set(run.runId, run);
  persist();
  return run;
}

export function getRun(runId: string): AgentRunRecord | undefined {
  return runs.get(runId);
}

export function listRuns(workspaceId?: number): AgentRunRecord[] {
  const all = [...runs.values()].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1,
  );
  if (workspaceId == null) return all;
  return all.filter((run) => {
    const id = Number(run.meta?.workspaceId ?? 1);
    return id === workspaceId;
  });
}

export function failActiveRunsForWorker(workerId: string): void {
  for (const run of runs.values()) {
    if (run.workerId === workerId && ["dispatched", "running"].includes(run.status)) {
      updateRunStatus(run.runId, "failed", {
        error: "执行服务连接中断，无法确认远端任务结果。请检查远端状态后重新下发。",
      });
    }
  }
}

export function updateRunStatus(
  runId: string,
  status: RunStatus,
  patch?: Partial<
    Pick<AgentRunRecord, "workerId" | "output" | "error" | "finishedAt">
  >,
): AgentRunRecord | undefined {
  const run = runs.get(runId);
  if (!run) return undefined;
  run.status = status;
  if (patch?.workerId !== undefined) run.workerId = patch.workerId;
  if (patch?.output !== undefined) run.output = patch.output;
  if (patch?.error !== undefined) run.error = patch.error;
  if (patch?.finishedAt !== undefined) run.finishedAt = patch.finishedAt;
  if (
    status === "succeeded" ||
    status === "failed" ||
    status === "cancelled" ||
    status === "timed_out"
  ) {
    run.finishedAt = run.finishedAt || new Date().toISOString();
  }
  return touch(run);
}

export function appendProgress(
  runId: string,
  message: string,
): AgentRunRecord | undefined {
  const run = runs.get(runId);
  if (!run) return undefined;
  run.progress.push(message);
  if (run.progress.length > 200) {
    run.progress.splice(0, run.progress.length - 200);
  }
  if (run.status === "dispatched") {
    run.status = "running";
  }
  return touch(run);
}
