import type { AgentRunRecord } from "./model.js";
import { createRun, getRun, updateRunStatus } from "./runs.js";
import type { AgentTcpServer } from "./tcp/server.js";
import { listWorkers, pickIdleWorker, setWorkerBusy } from "./workers.js";

let tcpServer: AgentTcpServer | null = null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function bindAgentTcpServer(server: AgentTcpServer): void {
  tcpServer = server;
}

export function getAgentTcpServer(): AgentTcpServer | null {
  return tcpServer;
}

export function dispatchPrompt(input: {
  prompt: string;
  cwd?: string;
  workspaceId?: number;
  meta?: Record<string, unknown>;
  labels?: string[];
  workerId?: string;
}): AgentRunRecord {
  if (!tcpServer) {
    throw new Error("Agent TCP server not started");
  }

  const worker = input.workerId
    ? listWorkers().find(w => w.workerId === input.workerId && w.online && !w.busy && w.capacity > 0)
    : pickIdleWorker(input.labels);
  if (input.workerId && !worker) throw new Error("所选 Agent 当前不可用，请刷新后重新选择");

  const run = createRun({
    prompt: input.prompt,
    cwd: input.cwd,
    workspaceId: input.workspaceId,
    meta: input.meta,
  });

  if (!worker) {
    updateRunStatus(run.runId, "failed", {
      error: "no idle worker online",
    });
    return getRun(run.runId)!;
  }

  const ok = tcpServer.send(worker.workerId, {
    type: "dispatch",
    runId: run.runId,
    prompt: input.prompt,
    cwd: input.cwd,
    meta: input.meta,
  });

  if (!ok) {
    updateRunStatus(run.runId, "failed", {
      error: `failed to push dispatch to worker ${worker.workerId}`,
    });
    return getRun(run.runId)!;
  }

  setWorkerBusy(worker.workerId, true);
  updateRunStatus(run.runId, "dispatched", { workerId: worker.workerId });
  return getRun(run.runId)!;
}

export function cancelRun(runId: string): AgentRunRecord {
  if (!tcpServer) {
    throw new Error("Agent TCP server not started");
  }
  const run = getRun(runId);
  if (!run) {
    throw new Error("run not found");
  }
  if (
    run.status === "succeeded" ||
    run.status === "failed" ||
    run.status === "cancelled" ||
    run.status === "timed_out"
  ) {
    return run;
  }

  if (run.workerId) {
    if (!tcpServer.send(run.workerId, { type: "cancel", runId })) {
      throw new Error("执行服务已断开，无法发送取消请求");
    }
    // The worker may still be terminating the process. Its result or heartbeat
    // will release it; assigning another task now can race with cancellation.
  }

  updateRunStatus(runId, "cancelled", {
    error: "已发送取消请求；远程进程停止前，Agent 仍可能处于忙碌状态。",
  });
  return getRun(runId)!;
}

/** Block until Agent TCP run reaches a terminal status (for in-process callers). */
export async function dispatchPromptAndWait(input: {
  prompt: string;
  cwd?: string;
  meta?: Record<string, unknown>;
  labels?: string[];
  timeoutMs?: number;
}): Promise<AgentRunRecord> {
  const run = dispatchPrompt(input);
  if (
    run.status === "failed" ||
    run.status === "succeeded" ||
    run.status === "cancelled" ||
    run.status === "timed_out"
  ) {
    return run;
  }

  const timeoutMs = input.timeoutMs ?? 300_000;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    await sleep(1000);
    const current = getRun(run.runId);
    if (!current) {
      throw new Error(`agent run disappeared: ${run.runId}`);
    }
    if (
      current.status === "succeeded" ||
      current.status === "failed" ||
      current.status === "cancelled" ||
      current.status === "timed_out"
    ) {
      return current;
    }
  }

  updateRunStatus(run.runId, "timed_out", {
    error: `wait timeout (>${timeoutMs}ms)`,
  });
  const timed = getRun(run.runId)!;
  if (timed.workerId) {
    tcpServer?.send(timed.workerId, { type: "cancel", runId: timed.runId });
    setWorkerBusy(timed.workerId, false);
  }
  return timed;
}
