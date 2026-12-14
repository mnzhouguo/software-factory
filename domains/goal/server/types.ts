import type { RequirementModuleKey } from "./modules.js";

export type SourceType = "wechat_chat" | "meeting_transcript" | "manual";

export type RequirementStatus = "draft" | "clarifying" | "ready" | "archived";

export type RequirementSource = {
  id: number;
  workspace_id: number;
  type: SourceType;
  title: string;
  raw_content: string;
  meta_json: unknown;
  created_at: Date;
};

export type Requirement = {
  id: number;
  workspace_id: number;
  source_id: number | null;
  title: string;
  module_key: RequirementModuleKey | string;
  status: RequirementStatus;
  markdown_content: string;
  clarification_json: unknown;
  latest_run_id: number | null;
  created_at: Date;
  updated_at: Date;
  /** Joined from agent_runs when listing */
  latest_run_status?: AgentRun["status"] | null;
  latest_run_error?: string | null;
};

export type AgentRun = {
  id: number;
  workspace_id: number;
  requirement_id: number | null;
  agent_type: string;
  status: "queued" | "running" | "succeeded" | "failed";
  prompt_text: string | null;
  output_text: string | null;
  error_text: string | null;
  started_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
};

export type ClarificationItem = {
  question: string;
  reason?: string;
};
