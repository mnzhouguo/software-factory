/** Newline-delimited JSON frames over TCP. */

import type { WorkerCliConfig } from "./cliConfig.js";

export type RunStatus =
  | "queued"
  | "dispatched"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "timed_out";

export type { WorkerCliConfig } from "./cliConfig.js";

export type ClientToPlatform =
  | {
      type: "register";
      workerId: string;
      token: string;
      name?: string;
      labels?: string[];
      workDirectory?: string;
    }
  | {
      type: "heartbeat";
      workerId: string;
      busy: boolean;
      capacity?: number;
    }
  | {
      type: "progress";
      runId: string;
      message: string;
    }
  | {
      type: "result";
      runId: string;
      ok: boolean;
      output?: string;
      error?: string;
    }
  | {
      type: "configure_ok";
      workerId: string;
      config: WorkerCliConfig;
      requestId?: string;
    }
  | {
      type: "configure_error";
      workerId: string;
      message: string;
      requestId?: string;
    };

export type PlatformToClient =
  | { type: "register_ok"; workerId: string }
  | {
      type: "dispatch";
      runId: string;
      prompt: string;
      cwd?: string;
      meta?: Record<string, unknown>;
    }
  | { type: "cancel"; runId: string }
  | {
      type: "configure";
      config: WorkerCliConfig;
      requestId?: string;
    }
  | { type: "error"; message: string };

export type WireMessage = ClientToPlatform | PlatformToClient;

export function encodeFrame(msg: WireMessage): Buffer {
  return Buffer.from(`${JSON.stringify(msg)}\n`, "utf8");
}

export function createLineFramer(onMessage: (msg: WireMessage) => void) {
  let buffer = "";
  return (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      try {
        onMessage(JSON.parse(line) as WireMessage);
      } catch (err) {
        onMessage({
          type: "error",
          message: `invalid json frame: ${String(err)}`,
        });
      }
    }
  };
}
