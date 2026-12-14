import net from "node:net";
import {
  createLineFramer,
  encodeFrame,
  type ClientToPlatform,
  type PlatformToClient,
  type WireMessage,
} from "../../shared/protocol.js";
import {
  appendProgress,
  getRun,
  listRuns,
  updateRunStatus,
  failActiveRunsForWorker,
} from "../runs.js";
import { appendTraffic } from "../trafficLog.js";
import {
  getDesiredCliConfig,
  markConfigurePending,
  setAppliedCliConfig,
  clearAppliedOnOffline,
} from "../cliConfigStore.js";
import {
  heartbeat,
  markOfflineBySocket,
  setWorkerBusy,
  upsertOnlineWorker,
} from "../workers.js";
import { randomUUID } from "node:crypto";

export type AgentTcpServer = {
  port: number;
  close: () => Promise<void>;
  send: (workerId: string, msg: PlatformToClient) => boolean;
  /** Push desired CLI config to one online worker. */
  configureWorker: (workerId: string) => boolean;
  /** Push desired CLI config to all online workers. */
  configureAll: () => { sent: string[]; skipped: string[] };
};

function isClientMsg(msg: WireMessage): msg is ClientToPlatform {
  return (
    msg.type === "register" ||
    msg.type === "heartbeat" ||
    msg.type === "progress" ||
    msg.type === "result" ||
    msg.type === "configure_ok" ||
    msg.type === "configure_error"
  );
}

function pushCliConfig(
  send: (msg: PlatformToClient) => void,
  workerId: string,
) {
  const requestId = randomUUID();
  const config = getDesiredCliConfig(workerId);
  markConfigurePending(workerId, requestId);
  send({ type: "configure", config, requestId });
  console.log(
    `[agent-tcp] configure → ${workerId} sandbox=${config.sandboxMode} req=${requestId}`,
  );
}

export function startAgentTcpServer(options: {
  host?: string;
  port: number;
  workerToken: string;
}): AgentTcpServer {
  const host = options.host || "0.0.0.0";
  const workerSockets = new Map<string, net.Socket>();

  const server = net.createServer((socket) => {
    const remoteAddress = `${socket.remoteAddress || "?"}:${socket.remotePort || "?"}`;
    let workerId: string | null = null;

    const send = (msg: PlatformToClient) => {
      if (socket.destroyed) return;
      appendTraffic({
        direction: "out",
        workerId,
        remoteAddress,
        msg,
      });
      socket.write(encodeFrame(msg));
    };

    appendTraffic({
      direction: "sys",
      remoteAddress,
      msg: { type: "socket_open", remoteAddress },
    });

    const onFrame = createLineFramer((raw) => {
      if (!isClientMsg(raw)) {
        if (raw.type === "error") {
          appendTraffic({
            direction: "in",
            workerId,
            remoteAddress,
            msg: raw,
          });
          console.warn(`[agent-tcp] frame error from ${remoteAddress}: ${raw.message}`);
        }
        return;
      }

      appendTraffic({
        direction: "in",
        workerId: raw.type === "register" ? raw.workerId : workerId,
        remoteAddress,
        msg: raw,
      });

      if (raw.type === "register") {
        if (raw.token !== options.workerToken) {
          send({ type: "error", message: "invalid worker token" });
          socket.end();
          return;
        }
        workerId = raw.workerId;
        upsertOnlineWorker({
          workerId: raw.workerId,
          name: raw.name,
          labels: raw.labels,
          workDirectory: typeof raw.workDirectory === "string" ? raw.workDirectory : undefined,
          socket,
          remoteAddress,
        });
        workerSockets.set(raw.workerId, socket);
        send({ type: "register_ok", workerId: raw.workerId });
        console.log(`[agent-tcp] worker registered: ${raw.workerId} @ ${remoteAddress}`);
        // Sync platform CLI config as soon as the worker comes online.
        pushCliConfig(send, raw.workerId);
        return;
      }

      if (!workerId) {
        send({ type: "error", message: "register first" });
        return;
      }

      if (raw.type === "heartbeat") {
        if (raw.workerId !== workerId) return;
        heartbeat(raw.workerId, raw.busy, raw.capacity);
        return;
      }

      if (raw.type === "progress") {
        const run = getRun(raw.runId);
        if (!run || run.workerId !== workerId || !["dispatched", "running"].includes(run.status)) return;
        appendProgress(raw.runId, raw.message);
        return;
      }

      if (raw.type === "result") {
        const run = getRun(raw.runId);
        if (!run || run.workerId !== workerId) return;
        // Ignore late results after user cancel / terminal states.
        if (
          run.status === "cancelled" ||
          run.status === "timed_out" ||
          run.status === "succeeded" ||
          run.status === "failed"
        ) {
          if (run.workerId && !listRuns().some(other => other.runId !== run.runId && other.workerId === run.workerId && ["dispatched", "running"].includes(other.status))) setWorkerBusy(run.workerId, false);
          return;
        }
        updateRunStatus(raw.runId, raw.ok ? "succeeded" : "failed", {
          output: raw.output,
          error: raw.error,
        });
        if (run.workerId) setWorkerBusy(run.workerId, false);
        console.log(
          `[agent-tcp] run ${raw.runId} => ${raw.ok ? "succeeded" : "failed"}`,
        );
        return;
      }

      if (raw.type === "configure_ok") {
        if (raw.workerId !== workerId) return;
        setAppliedCliConfig(raw.workerId, raw.config);
        console.log(
          `[agent-tcp] configure_ok ${raw.workerId} sandbox=${raw.config.sandboxMode}`,
        );
        return;
      }

      if (raw.type === "configure_error") {
        if (raw.workerId !== workerId) return;
        console.warn(
          `[agent-tcp] configure_error ${raw.workerId}: ${raw.message}`,
        );
      }
    });

    socket.on("data", onFrame);
    socket.on("close", () => {
      const offlineId = markOfflineBySocket(socket);
      if (offlineId) {
        failActiveRunsForWorker(offlineId);
        clearAppliedOnOffline(offlineId);
        workerSockets.delete(offlineId);
        appendTraffic({
          direction: "sys",
          workerId: offlineId,
          remoteAddress,
          msg: { type: "socket_close", workerId: offlineId },
        });
        console.log(`[agent-tcp] worker offline: ${offlineId}`);
      } else {
        appendTraffic({
          direction: "sys",
          remoteAddress,
          msg: { type: "socket_close" },
        });
      }
    });
    socket.on("error", (err) => {
      appendTraffic({
        direction: "sys",
        workerId,
        remoteAddress,
        msg: { type: "socket_error", message: err.message },
      });
      console.warn(`[agent-tcp] socket error ${remoteAddress}: ${err.message}`);
    });
  });

  server.listen(options.port, host);
  console.log(`[agent-tcp] listening tcp://${host}:${options.port}`);

  const sendToWorker = (workerId: string, msg: PlatformToClient) => {
    const socket = workerSockets.get(workerId);
    if (!socket || socket.destroyed) return false;
    appendTraffic({
      direction: "out",
      workerId,
      remoteAddress: `${socket.remoteAddress || "?"}:${socket.remotePort || "?"}`,
      msg,
    });
    socket.write(encodeFrame(msg));
    return true;
  };

  const configureWorker = (workerId: string) => {
    const socket = workerSockets.get(workerId);
    if (!socket || socket.destroyed) return false;
    const requestId = randomUUID();
    const config = getDesiredCliConfig(workerId);
    markConfigurePending(workerId, requestId);
    return sendToWorker(workerId, { type: "configure", config, requestId });
  };

  return {
    port: options.port,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
    send: sendToWorker,
    configureWorker,
    configureAll: () => {
      const sent: string[] = [];
      const skipped: string[] = [];
      for (const workerId of workerSockets.keys()) {
        if (configureWorker(workerId)) sent.push(workerId);
        else skipped.push(workerId);
      }
      return { sent, skipped };
    },
  };
}
