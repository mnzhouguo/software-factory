import {
  DEFAULT_WORKER_CLI_CONFIG,
  normalizeCliConfig,
  type WorkerCliConfig,
} from "../shared/cliConfig.js";

let globalDesired: WorkerCliConfig = { ...DEFAULT_WORKER_CLI_CONFIG };
const perWorkerDesired = new Map<string, WorkerCliConfig>();
const applied = new Map<string, WorkerCliConfig>();
const pendingRequest = new Map<string, string>();

export function getGlobalCliConfig(): WorkerCliConfig {
  return { ...globalDesired };
}

export function setGlobalCliConfig(
  input: Partial<WorkerCliConfig>,
): WorkerCliConfig {
  globalDesired = normalizeCliConfig(input, globalDesired);
  return getGlobalCliConfig();
}

export function getDesiredCliConfig(workerId: string): WorkerCliConfig {
  const local = perWorkerDesired.get(workerId);
  return normalizeCliConfig(local || globalDesired, globalDesired);
}

export function setDesiredCliConfig(
  workerId: string,
  input: Partial<WorkerCliConfig>,
): WorkerCliConfig {
  const next = normalizeCliConfig(input, getDesiredCliConfig(workerId));
  perWorkerDesired.set(workerId, next);
  return { ...next };
}

export function clearPerWorkerCliConfig(workerId: string): WorkerCliConfig {
  perWorkerDesired.delete(workerId);
  return getDesiredCliConfig(workerId);
}

export function getAppliedCliConfig(
  workerId: string,
): WorkerCliConfig | undefined {
  const cfg = applied.get(workerId);
  return cfg ? { ...cfg } : undefined;
}

export function setAppliedCliConfig(
  workerId: string,
  input: Partial<WorkerCliConfig>,
): WorkerCliConfig {
  const next = normalizeCliConfig(input, getDesiredCliConfig(workerId));
  applied.set(workerId, next);
  pendingRequest.delete(workerId);
  return { ...next };
}

export function markConfigurePending(workerId: string, requestId: string) {
  pendingRequest.set(workerId, requestId);
}

export function getPendingRequestId(workerId: string): string | undefined {
  return pendingRequest.get(workerId);
}

export function clearAppliedOnOffline(workerId: string) {
  applied.delete(workerId);
  pendingRequest.delete(workerId);
}

export function listCliConfigSnapshot(workerId: string) {
  return {
    desired: getDesiredCliConfig(workerId),
    applied: getAppliedCliConfig(workerId) || null,
    pendingRequestId: getPendingRequestId(workerId) || null,
    usesWorkerOverride: perWorkerDesired.has(workerId),
    globalDefault: getGlobalCliConfig(),
  };
}
