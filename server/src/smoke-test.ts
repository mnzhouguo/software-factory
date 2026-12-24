/**
 * Smoke test against a running API server.
 * Usage: npm run test:api -w server
 */
const BASE = process.env.API_BASE || "http://127.0.0.1:3780";
const headers = {
  "content-type": "application/json",
  "x-workspace-id": process.env.OH_WORKSPACE_ID || "1",
  authorization: "Bearer " + process.env.OH_ADMIN_TOKEN,
};

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log(`Smoke test -> ${BASE}`);

  const health = await req("/api/health");
  assert(health.status === 200, `health failed: ${health.status}`);
  console.log("OK /api/health");

  const guest = await fetch(BASE + "/api/config");
  assert(guest.status === 401, "anonymous console request must be denied");
  assert(process.env.OH_ADMIN_TOKEN, "请通过 OH_ADMIN_TOKEN 提供管理员会话");

  const config = await req("/api/config");
  assert(config.status === 200, `config failed: ${config.status}`);
  const cfg = config.json as { host?: string; hasSshPassword?: boolean };
  assert(cfg.host, "config missing host");
  assert(cfg.hasSshPassword, "SSH password not configured");
  console.log("OK /api/config", cfg.host);

  const conn = await req("/api/connection/test", { method: "POST" });
  assert(conn.status === 200, `connection test failed: ${conn.status}`);
  const c = conn.json as { ok?: boolean; identity?: string };
  assert(c.ok, `connection not ok: ${JSON.stringify(conn.json)}`);
  console.log("OK /api/connection/test", c.identity?.split("\n")[0]);

  const monitor = await req("/api/monitor");
  assert(monitor.status === 200, `monitor failed: ${monitor.status}`);
  const m = monitor.json as { hostname?: string; loadAverage?: number[] };
  assert(m.hostname, "monitor missing hostname");
  console.log("OK /api/monitor", m.hostname, "load", m.loadAverage);

  const ops = await req("/api/ops");
  assert(ops.status === 200, "ops list failed");
  const list = ops.json as Array<{ id: string }>;
  assert(Array.isArray(list) && list.length > 0, "ops empty");
  console.log("OK /api/ops", list.length);

  const op = await req("/api/ops/uptime", { method: "POST" });
  assert(op.status === 200, `op uptime failed: ${op.status}`);
  const o = op.json as { code?: number; stdout?: string };
  assert(o.code === 0, `uptime exit ${o.code}`);
  console.log("OK /api/ops/uptime", o.stdout?.trim());

  const exec = await req("/api/exec", {
    method: "POST",
    body: JSON.stringify({ command: "echo smoke-ok && hostname" }),
  });
  assert(exec.status === 200, `exec failed: ${exec.status}`);
  const e = exec.json as { code?: number; stdout?: string };
  assert(e.code === 0 && e.stdout?.includes("smoke-ok"), "exec output mismatch");
  console.log("OK /api/exec", e.stdout?.trim());

  const streamRes = await fetch(`${BASE}/api/exec/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      command: "echo stream-a; sleep 1; echo stream-b",
      timeoutMs: 30000,
    }),
  });
  assert(streamRes.status === 200, `stream failed: ${streamRes.status}`);
  const streamText = await streamRes.text();
  assert(streamText.includes('"type":"stdout"'), "stream missing stdout");
  assert(streamText.includes("stream-a"), "stream missing stream-a");
  assert(streamText.includes("stream-b"), "stream missing stream-b");
  assert(streamText.includes('"type":"exit"'), "stream missing exit");
  console.log("OK /api/exec/stream");

  console.log("\nAll smoke tests passed.");
}

main().catch((err) => {
  console.error("SMOKE FAILED:", err);
  process.exit(1);
});
