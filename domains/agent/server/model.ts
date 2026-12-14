import type { WorkerCliConfig } from "../shared/cliConfig.js";
import type { RunStatus } from "../shared/protocol.js";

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

export type AgentRunRecord = {
  runId: string;
  status: RunStatus;
  workerId: string | null;
  prompt: string;
  cwd?: string;
  meta?: Record<string, unknown>;
  output?: string;
  error?: string;
  progress: string[];
  createdAt: string;
  updatedAt: string;
  finishedAt?: string;
};
