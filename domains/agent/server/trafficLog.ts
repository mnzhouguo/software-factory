import { randomUUID } from "node:crypto";
import type { WireMessage } from "../shared/protocol.js";

export type TrafficDirection = "in" | "out" | "sys";

export type TrafficEntry = {
  id: string;
  at: string;
  direction: TrafficDirection;
  workerId: string | null;
  remoteAddress?: string;
  type: string;
  payload: unknown;
};

const MAX = 1000;
const entries: TrafficEntry[] = [];

function redact(msg: WireMessage): unknown {
  if (msg.type === "register") {
    return {
      ...msg,
      token: msg.token ? "***" : "",
    };
  }
  return msg;
}

export function appendTraffic(input: {
  direction: TrafficDirection;
  workerId?: string | null;
  remoteAddress?: string;
  msg: WireMessage | { type: string; [k: string]: unknown };
}): TrafficEntry {
  const entry: TrafficEntry = {
    id: randomUUID(),
    at: new Date().toISOString(),
    direction: input.direction,
    workerId: input.workerId ?? null,
    remoteAddress: input.remoteAddress,
    type: input.msg.type,
    payload: "type" in input.msg && input.msg.type === "register"
      ? redact(input.msg as WireMessage)
      : input.msg,
  };
  entries.push(entry);
  if (entries.length > MAX) {
    entries.splice(0, entries.length - MAX);
  }
  return entry;
}

export function listTraffic(options?: {
  limit?: number;
  includeHeartbeat?: boolean;
  workerId?: string;
}): TrafficEntry[] {
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), MAX);
  const includeHeartbeat = options?.includeHeartbeat ?? false;
  let list = entries;
  if (!includeHeartbeat) {
    list = list.filter((e) => e.type !== "heartbeat");
  }
  if (options?.workerId) {
    list = list.filter((e) => e.workerId === options.workerId);
  }
  return list.slice(-limit).reverse();
}

export function clearTraffic(): number {
  const n = entries.length;
  entries.length = 0;
  return n;
}
