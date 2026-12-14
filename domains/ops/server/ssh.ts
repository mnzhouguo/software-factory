import { Client, type ConnectConfig } from "ssh2";
import { getSshPassword, readServerConfig } from "../../../server/src/config.js";

export type ExecResult = {
  code: number;
  stdout: string;
  stderr: string;
  durationMs: number;
};

function connectConfig(): ConnectConfig {
  const cfg = readServerConfig();
  return {
    host: cfg.host,
    port: cfg.port,
    username: cfg.user,
    password: getSshPassword(),
    readyTimeout: 45_000,
    tryKeyboard: false,
    keepaliveInterval: 10_000,
  };
}

export function withSsh<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    const timer = setTimeout(() => {
      client.end();
      reject(new Error("SSH connection timeout"));
    }, 50_000);

    client
      .on("ready", async () => {
        clearTimeout(timer);
        try {
          const result = await fn(client);
          client.end();
          resolve(result);
        } catch (err) {
          client.end();
          reject(err);
        }
      })
      .on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      })
      .connect(connectConfig());
  });
}

export function execCommand(
  command: string,
  timeoutMs = 60_000,
): Promise<ExecResult> {
  const started = Date.now();
  return withSsh(
    (client) =>
      new Promise<ExecResult>((resolve, reject) => {
        client.exec(command, { pty: false }, (err, stream) => {
          if (err) {
            reject(err);
            return;
          }

          let stdout = "";
          let stderr = "";
          let settled = false;

          const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            stream.close();
            reject(new Error(`Command timeout after ${timeoutMs}ms`));
          }, timeoutMs);

          stream
            .on("close", (code: number | null) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve({
                code: code ?? 0,
                stdout,
                stderr,
                durationMs: Date.now() - started,
              });
            })
            .on("data", (data: Buffer) => {
              stdout += data.toString("utf8");
            });

          stream.stderr.on("data", (data: Buffer) => {
            stderr += data.toString("utf8");
          });
        });
      }),
  );
}

export type StreamChunk =
  | { type: "stdout"; data: string }
  | { type: "stderr"; data: string }
  | { type: "exit"; code: number; durationMs: number }
  | { type: "error"; message: string };

export function execCommandStream(
  command: string,
  onChunk: (chunk: StreamChunk) => void,
  options?: { timeoutMs?: number; signal?: AbortSignal },
): Promise<void> {
  const timeoutMs = options?.timeoutMs ?? 60_000;
  const signal = options?.signal;
  const started = Date.now();

  return withSsh(
    (client) =>
      new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new Error("aborted"));
          return;
        }

        client.exec(command, { pty: false }, (err, stream) => {
          if (err) {
            reject(err);
            return;
          }

          let settled = false;
          const finish = (fn: () => void) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
            fn();
          };

          const timer = setTimeout(() => {
            finish(() => {
              stream.close();
              onChunk({
                type: "error",
                message: `Command timeout after ${timeoutMs}ms`,
              });
              reject(new Error(`Command timeout after ${timeoutMs}ms`));
            });
          }, timeoutMs);

          const onAbort = () => {
            finish(() => {
              stream.close();
              onChunk({ type: "error", message: "aborted" });
              reject(new Error("aborted"));
            });
          };
          signal?.addEventListener("abort", onAbort, { once: true });

          stream
            .on("close", (code: number | null) => {
              finish(() => {
                onChunk({
                  type: "exit",
                  code: code ?? 0,
                  durationMs: Date.now() - started,
                });
                resolve();
              });
            })
            .on("data", (data: Buffer) => {
              onChunk({ type: "stdout", data: data.toString("utf8") });
            });

          stream.stderr.on("data", (data: Buffer) => {
            onChunk({ type: "stderr", data: data.toString("utf8") });
          });
        });
      }),
  );
}

export async function testConnection(): Promise<{
  ok: boolean;
  identity: string;
  durationMs: number;
}> {
  const started = Date.now();
  const result = await execCommand("whoami; id; hostname", 20_000);
  return {
    ok: result.code === 0,
    identity: result.stdout.trim(),
    durationMs: Date.now() - started,
  };
}
