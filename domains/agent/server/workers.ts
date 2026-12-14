import type net from "node:net";
import {
  getAppliedCliConfig,
  getDesiredCliConfig,
} from "./cliConfigStore.js";
import type { WorkerInfo } from "./model.js";

type Session = {
  info: WorkerInfo;
  socket: net.Socket;
};

const sessions = new Map<string, Session>();

export function upsertOnlineWorker(input: {
  workerId: string;
  name?: string;
  labels?: string[];
  socket: net.Socket;
  remoteAddress?: string;
  workDirectory?: string;
}): WorkerInfo {
  const existing = sessions.get(input.workerId);
  const info: WorkerInfo = {
    workerId: input.workerId,
    name: input.name || existing?.info.name || input.workerId,
    labels: input.labels || existing?.info.labels || [],
    online: true,
    busy: existing?.info.busy ?? false,
    capacity: existing?.info.capacity ?? 1,
    lastSeenAt: new Date().toISOString(),
    remoteAddress: input.remoteAddress || existing?.info.remoteAddress,
    workDirectory: input.workDirectory || existing?.info.workDirectory,
  };
  sessions.set(input.workerId, { info, socket: input.socket });
  return info;
}

export function markOfflineBySocket(socket: net.Socket): string | null {
  for (const [id, session] of sessions) {
    if (session.socket === socket) {
      session.info.online = false;
      session.info.busy = false;
      session.info.lastSeenAt = new Date().toISOString();
      sessions.delete(id);
      return id;
    }
  }
  return null;
}

export function heartbeat(
  workerId: string,
  busy: boolean,
  capacity?: number,
): WorkerInfo | undefined {
  const session = sessions.get(workerId);
  if (!session) return undefined;
  session.info.busy = busy;
  if (typeof capacity === "number") session.info.capacity = capacity;
  session.info.lastSeenAt = new Date().toISOString();
  session.info.online = true;
  return session.info;
}

function cliConfigCoreEqual(
  desired: ReturnType<typeof getDesiredCliConfig>,
  applied: ReturnType<typeof getDesiredCliConfig>,
): boolean {
  if (desired.sandboxMode !== applied.sandboxMode) return false;
  if (desired.forceHttps !== applied.forceHttps) return false;
  if (desired.webSearch !== applied.webSearch) return false;
  if (desired.skipGitRepoCheck !== applied.skipGitRepoCheck) return false;
  if (desired.ephemeral !== applied.ephemeral) return false;
  if (desired.ignoreUserConfig !== applied.ignoreUserConfig) return false;
  if (desired.approvalPolicy !== applied.approvalPolicy) return false;
  // Empty desired model/proxy means "keep worker local value".
  if (desired.model && desired.model !== (applied.model || "")) return false;
  if (desired.httpsProxy && desired.httpsProxy !== (applied.httpsProxy || "")) {
    return false;
  }
  return true;
}

export function listWorkers(): WorkerInfo[] {
  return [...sessions.values()].map((s) => {
    const desired = getDesiredCliConfig(s.info.workerId);
    const applied = getAppliedCliConfig(s.info.workerId);
    return {
      ...s.info,
      cliConfigDesired: desired,
      cliConfigApplied: applied,
      cliConfigSynced: !!applied && cliConfigCoreEqual(desired, applied),
    };
  });
}

export function getWorkerSocket(workerId: string): net.Socket | undefined {
  return sessions.get(workerId)?.socket;
}

export function pickIdleWorker(labels?: string[]): WorkerInfo | undefined {
  let workers = listWorkers().filter(
    (w) => w.online && !w.busy && w.capacity > 0,
  );
  if (labels?.length) {
    workers = workers.filter((w) => labels.every((l) => w.labels.includes(l)));
  }
  if (!workers.length) return undefined;
  // Prefer the idle worker that has waited longest since last dispatch.
  workers.sort((a, b) => {
    const at = a.lastDispatchAt || "";
    const bt = b.lastDispatchAt || "";
    if (at === bt) return a.workerId < b.workerId ? -1 : 1;
    if (!at) return -1;
    if (!bt) return 1;
    return at < bt ? -1 : 1;
  });
  return workers[0];
}

export function setWorkerBusy(workerId: string, busy: boolean): void {
  const session = sessions.get(workerId);
  if (!session) return;
  session.info.busy = busy;
  session.info.lastSeenAt = new Date().toISOString();
  if (busy) {
    session.info.lastDispatchAt = session.info.lastSeenAt;
  }
}
