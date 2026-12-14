/**
 * Local smoke: require platform API + daemon already running.
 * Usage: npm run smoke -w @oh/domain-agent
 */
const API = process.env.API_BASE || "http://127.0.0.1:3780";
const prompt =
  process.env.SMOKE_PROMPT ||
  "用一句话回答：1+1等于几？只输出数字结果，不要解释。";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error((json as { error?: string }).error || `HTTP ${res.status}`);
  }
  return json;
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log(`[smoke] api=${API}`);

  let workers: { items: Array<{ workerId: string; online: boolean; busy: boolean }> } =
    { items: [] };
  for (let i = 0; i < 30; i++) {
    workers = await req("/api/agent/workers");
    const online = workers.items.filter((w) => w.online);
    console.log(`[smoke] workers online=${online.length}`);
    if (online.length > 0) break;
    await sleep(1000);
  }
  if (!workers.items.some((w) => w.online)) {
    throw new Error("no online worker; start daemon first");
  }

  const created = await req<{
    runId: string;
    status: string;
    workerId: string | null;
  }>("/api/agent/runs", {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  console.log(`[smoke] dispatched runId=${created.runId} status=${created.status}`);

  for (let i = 0; i < 120; i++) {
    const run = await req<{
      runId: string;
      status: string;
      output?: string;
      error?: string;
      progress: string[];
    }>(`/api/agent/runs/${created.runId}`);
    console.log(
      `[smoke] status=${run.status} progress=${run.progress.slice(-1)[0] || "-"}`,
    );
    if (
      run.status === "succeeded" ||
      run.status === "failed" ||
      run.status === "cancelled" ||
      run.status === "timed_out"
    ) {
      console.log("[smoke] final:", {
        status: run.status,
        output: run.output?.slice(0, 500),
        error: run.error,
      });
      if (run.status !== "succeeded") process.exit(1);
      return;
    }
    await sleep(2000);
  }
  throw new Error("timeout waiting for run");
}

main().catch((err) => {
  console.error("[smoke] failed", err);
  process.exit(1);
});
