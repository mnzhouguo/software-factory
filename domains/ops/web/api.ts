import { apiRequest } from "@/api/http";

export type PublicConfig = {
  host: string;
  port: number;
  user: string;
  uid?: number;
  description?: string;
  hasSshPassword: boolean;
  hasSmbPassword: boolean;
  apiPort: number;
};

export type MonitorSnapshot = {
  collectedAt: string;
  hostname: string;
  uptime: string;
  loadAverage: number[];
  memory: {
    totalKb: number;
    usedKb: number;
    freeKb: number;
    availableKb: number;
  };
  disks: Array<{
    filesystem: string;
    size: string;
    used: string;
    avail: string;
    usePercent: number;
    mountedOn: string;
  }>;
  topProcesses: Array<{
    pid: string;
    user: string;
    cpu: string;
    mem: string;
    command: string;
  }>;
};

export type OpPreset = {
  id: string;
  title: string;
  description: string;
  command: string;
};

export type ExecResult = {
  code: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  command?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, init);
}

export const api = {
  health: () => request<{ ok: boolean }>("/api/health"),
  config: () => request<PublicConfig>("/api/config"),
  saveConfig: (body: Omit<PublicConfig, "hasSshPassword" | "hasSmbPassword" | "apiPort">) =>
    request<{ ok: boolean; config: PublicConfig }>("/api/config", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  testConnection: () =>
    request<{ ok: boolean; identity: string; durationMs: number }>(
      "/api/connection/test",
      { method: "POST" },
    ),
  monitor: () => request<MonitorSnapshot>("/api/monitor"),
  ops: () => request<OpPreset[]>("/api/ops"),
  runOp: (id: string) =>
    request<ExecResult & { preset: OpPreset }>(`/api/ops/${id}`, {
      method: "POST",
    }),
  exec: (command: string, timeoutMs?: number) =>
    request<ExecResult>("/api/exec", {
      method: "POST",
      body: JSON.stringify({ command, timeoutMs }),
    }),
  /**
   * Stream remote command output as NDJSON chunks.
   * Events: start | stdout | stderr | exit | error
   */
  execStream: async (
    command: string,
    handlers: {
      onStart?: (command: string) => void;
      onStdout?: (data: string) => void;
      onStderr?: (data: string) => void;
      onExit?: (code: number, durationMs: number) => void;
      onError?: (message: string) => void;
    },
    options?: { timeoutMs?: number; signal?: AbortSignal },
  ) => {
    const { getHttpWorkspaceId } = await import("@/api/http");
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    const wsId = getHttpWorkspaceId();
    if (wsId != null) headers["x-workspace-id"] = String(wsId);
    const res = await fetch("/api/exec/stream", {
      method: "POST",
      headers,
      body: JSON.stringify({
        command,
        timeoutMs: options?.timeoutMs,
      }),
      signal: options?.signal,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(
        (data as { error?: string }).error || `HTTP ${res.status}`,
      );
    }
    if (!res.body) {
      throw new Error("stream body unavailable");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const handleLine = (line: string) => {
      if (!line.trim()) return;
      const evt = JSON.parse(line) as {
        type: string;
        command?: string;
        data?: string;
        code?: number;
        durationMs?: number;
        message?: string;
      };
      switch (evt.type) {
        case "start":
          handlers.onStart?.(evt.command || command);
          break;
        case "stdout":
          handlers.onStdout?.(evt.data || "");
          break;
        case "stderr":
          handlers.onStderr?.(evt.data || "");
          break;
        case "exit":
          handlers.onExit?.(evt.code ?? 0, evt.durationMs ?? 0);
          break;
        case "error":
          handlers.onError?.(evt.message || "stream error");
          break;
        default:
          break;
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) handleLine(line);
    }
    if (buffer.trim()) handleLine(buffer);
  },
};

export function formatBytesFromKb(kb: number): string {
  if (!kb || kb <= 0) return "0 B";
  const bytes = kb * 1024;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
