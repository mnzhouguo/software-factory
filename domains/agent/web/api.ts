import { apiRequest } from "@/api/http";

export type WorkerCliConfig = {
  sandboxMode:
    | "read-only"
    | "workspace-write"
    | "danger-full-access"
    | "approve-for-me"
    | "bypass";
  model?: string;
  forceHttps?: boolean;
  webSearch?: "cached" | "live" | "indexed" | "disabled";
  skipGitRepoCheck?: boolean;
  ephemeral?: boolean;
  ignoreUserConfig?: boolean;
  httpsProxy?: string;
  approvalPolicy?: "on-request" | "never";
};

export type WorkerInfo = {
  workerId: string;
  name: string;
  labels: string[];
  online: boolean;
  busy: boolean;
  capacity: number;
  lastSeenAt: string;
  lastDispatchAt?: string;
  remoteAddress?: string;
  workDirectory?: string;
  cliConfigDesired?: WorkerCliConfig;
  cliConfigApplied?: WorkerCliConfig;
  cliConfigSynced?: boolean;
};

export type AgentRun = {
  runId: string;
  status: string;
  workerId: string | null;
  prompt: string;
  output?: string;
  error?: string;
  progress: string[];
  createdAt: string;
  updatedAt: string;
  finishedAt?: string;
  cwd?: string;
};

export type TrafficEntry = {
  id: string;
  at: string;
  direction: "in" | "out" | "sys";
  workerId: string | null;
  remoteAddress?: string;
  type: string;
  payload: unknown;
};

export type CliConfigSnapshot = {
  desired: WorkerCliConfig;
  applied: WorkerCliConfig | null;
  pendingRequestId: string | null;
  usesWorkerOverride: boolean;
  globalDefault: WorkerCliConfig;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, init);
}

export const agentApi = {
  employees: () =>
    request<{ items: DigitalEmployee[] }>("/api/agent/employees"),
  saveEmployee: (id: string | null, body: Omit<DigitalEmployee, "id">) =>
    request<DigitalEmployee>(
      id
        ? `/api/agent/employees/${encodeURIComponent(id)}`
        : "/api/agent/employees",
      { method: id ? "PUT" : "POST", body: JSON.stringify(body) },
    ),
  workers: () => request<{ items: WorkerInfo[] }>("/api/agent/workers"),
  runs: () => request<{ items: AgentRun[] }>("/api/agent/runs"),
  getRun: (runId: string) => request<AgentRun>(`/api/agent/runs/${runId}`),
  createRun: (body: { prompt: string; cwd?: string; labels?: string[]; workerId?: string }) =>
    request<AgentRun>("/api/agent/runs", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  cancelRun: (runId: string) =>
    request<AgentRun>(`/api/agent/runs/${runId}/cancel`, {
      method: "POST",
    }),
  traffic: (params?: {
    limit?: number;
    includeHeartbeat?: boolean;
    workerId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.includeHeartbeat) q.set("includeHeartbeat", "1");
    if (params?.workerId) q.set("workerId", params.workerId);
    const suffix = q.toString() ? `?${q}` : "";
    return request<{ items: TrafficEntry[] }>(`/api/agent/traffic${suffix}`);
  },
  clearTraffic: () =>
    request<{ ok: boolean; cleared: number }>("/api/agent/traffic", {
      method: "DELETE",
    }),
  cliConfigMeta: () =>
    request<{
      globalDefault: WorkerCliConfig;
      sandboxModes: Array<{
        mode: WorkerCliConfig["sandboxMode"];
        hint: string;
      }>;
      webSearchModes: NonNullable<WorkerCliConfig["webSearch"]>[];
    }>("/api/agent/cli-config"),
  putGlobalCliConfig: (body: Partial<WorkerCliConfig> & { sync?: boolean }) =>
    request<{
      ok: boolean;
      globalDefault: WorkerCliConfig;
      push: { sent: string[]; skipped: string[] } | null;
    }>("/api/agent/cli-config", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  getWorkerCliConfig: (workerId: string) =>
    request<CliConfigSnapshot>(
      `/api/agent/workers/${encodeURIComponent(workerId)}/cli-config`,
    ),
  putWorkerCliConfig: (
    workerId: string,
    body: Partial<WorkerCliConfig> & { sync?: boolean },
  ) =>
    request<
      CliConfigSnapshot & {
        ok: boolean;
        desired: WorkerCliConfig;
        pushed: boolean;
      }
    >(`/api/agent/workers/${encodeURIComponent(workerId)}/cli-config`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  syncWorkerCliConfig: (workerId: string) =>
    request<CliConfigSnapshot & { ok: boolean; pushed: boolean }>(
      `/api/agent/workers/${encodeURIComponent(workerId)}/cli-config/sync`,
      { method: "POST" },
    ),
};

export type DigitalEmployee = {
  id: string;
  nickname: string;
  role: string;
  responsibility: string;
  /** 专家人设 / 系统提示词；客户端注入 developerInstructions。 */
  systemPrompt?: string;
  skills: string[];
  avatar: "blue" | "teal" | "amber" | "violet" | "rose" | "slate";
  workDirectory: string;
  workerId: string | null;
  workspaceId?: number;
};
