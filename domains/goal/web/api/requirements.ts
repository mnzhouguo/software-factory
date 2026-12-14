import { apiRequest } from "@/api/http";
import type {
  RequirementModule,
  RequirementModuleKey,
} from "../domain/requirementModules";

export type SourceType = "wechat_chat" | "meeting_transcript" | "manual";
export type RequirementStatus = "draft" | "clarifying" | "ready" | "archived";

export type Requirement = {
  id: number;
  source_id: number | null;
  title: string;
  module_key: RequirementModuleKey | string;
  status: RequirementStatus;
  markdown_content: string;
  clarification_json: unknown;
  latest_run_id: number | null;
  created_at: string;
  updated_at: string;
  latest_run_status?: AgentRun["status"] | null;
  latest_run_error?: string | null;
};

export type RequirementSource = {
  id: number;
  type: SourceType;
  title: string;
  raw_content: string;
  meta_json: unknown;
  created_at: string;
};

export type AgentRun = {
  id: number;
  requirement_id: number | null;
  agent_type: string;
  status: "queued" | "running" | "succeeded" | "failed";
  prompt_text: string | null;
  output_text: string | null;
  error_text: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, init);
}

export const requirementsApi = {
  modules: () =>
    request<{ items: RequirementModule[] }>("/api/requirements/modules"),
  createModule: (body: {
    key: string;
    name: string;
    description?: string | null;
    domain: string;
    domainKey: string;
  }) =>
    request<{ ok: boolean; item: RequirementModule }>(
      "/api/requirements/modules",
      { method: "POST", body: JSON.stringify(body) },
    ),
  updateModule: (
    key: string,
    body: {
      name?: string;
      description?: string | null;
      domain?: string;
      domainKey?: string;
    },
  ) =>
    request<{ ok: boolean; item: RequirementModule }>(
      `/api/requirements/modules/${encodeURIComponent(key)}`,
      { method: "PATCH", body: JSON.stringify(body) },
    ),
  deleteModule: (key: string) =>
    request<{ ok: boolean }>(
      `/api/requirements/modules/${encodeURIComponent(key)}`,
      { method: "DELETE" },
    ),
  list: (params?: { status?: string; keyword?: string; moduleKey?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.keyword) q.set("keyword", params.keyword);
    if (params?.moduleKey) q.set("moduleKey", params.moduleKey);
    const suffix = q.toString() ? `?${q}` : "";
    return request<{ items: Requirement[] }>(`/api/requirements${suffix}`);
  },
  detail: (id: number) =>
    request<{
      requirement: Requirement;
      source: RequirementSource | null;
      latestRun: AgentRun | null;
    }>(`/api/requirements/${id}`),
  generate: (body: {
    sourceType: SourceType;
    title: string;
    content: string;
    moduleKey?: string;
  }) =>
    request<{ ok: boolean; requirementId: number; runId: number }>(
      "/api/requirements/generate",
      { method: "POST", body: JSON.stringify(body) },
    ),
  wecomDefaults: () =>
    request<{ ok: boolean; account: string; conv: string; owcBin: string }>(
      "/api/requirements/wecom/defaults",
    ),
  wecomStatus: () =>
    request<{ ok: boolean; owcBin: string; data: unknown }>(
      "/api/requirements/wecom/status",
    ),
  wecomBootstrap: () =>
    request<{
      ok: boolean;
      owcBin: string;
      connected: boolean;
      accounts: Array<{
        id: string;
        label: string;
        keyStatus: string;
        hasMessageDb: boolean;
        lastActivity: string | null;
        root: string;
        ready: boolean;
      }>;
      defaults: { account: string; conv: string };
      warning?: string;
    }>("/api/requirements/wecom/bootstrap"),
  wecomSessions: (params?: {
    account?: string;
    query?: string;
    limit?: number;
    groupsOnly?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.account) q.set("account", params.account);
    if (params?.query) q.set("query", params.query);
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.groupsOnly === false) q.set("groupsOnly", "0");
    const suffix = q.toString() ? `?${q}` : "";
    return request<{
      ok: boolean;
      account: string;
      count: number;
      items: Array<{
        id: string;
        name: string;
        remark: string | null;
        lastMessageTime: string | null;
        kind: "group" | "direct" | "other";
      }>;
    }>(`/api/requirements/wecom/sessions${suffix}`);
  },
  wecomHistory: (params?: {
    account?: string;
    conv?: string;
    limit?: number;
    refresh?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.account) q.set("account", params.account);
    if (params?.conv) q.set("conv", params.conv);
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.refresh) q.set("refresh", "1");
    const suffix = q.toString() ? `?${q}` : "";
    return request<{
      ok: boolean;
      account: string;
      conv: string;
      count: number;
      content: string;
      items: Array<{
        message_id?: string;
        sender_name?: string;
        send_time?: string;
        text?: string | null;
        type_label?: string;
      }>;
    }>(`/api/requirements/wecom/history${suffix}`);
  },
  wecomGenerate: (body?: {
    account?: string;
    conv?: string;
    limit?: number;
    title?: string;
    refresh?: boolean;
    content?: string;
    moduleKey?: string;
  }) =>
    request<{
      ok: boolean;
      requirementId: number;
      runId: number;
      conv: string;
      count: number;
      message: string;
    }>("/api/requirements/wecom/generate", {
      method: "POST",
      body: JSON.stringify(body || {}),
    }),
  regenerate: (id: number) =>
    request<{ ok: boolean; runId: number }>(`/api/requirements/${id}/regenerate`, {
      method: "POST",
    }),
  update: (
    id: number,
    body: Partial<
      Pick<Requirement, "title" | "markdown_content" | "status" | "module_key">
    >,
  ) =>
    request<{ ok: boolean; requirement: Requirement }>(`/api/requirements/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
};
