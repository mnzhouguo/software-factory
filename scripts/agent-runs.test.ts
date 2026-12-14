import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawnSync } from "node:child_process";

test("task dispatch targets an available worker and persists task history", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-agent-runs-test-"));
  process.env.AGENT_RUNS_FILE = path.join(dir, "runs.json");
  try {
    const { bindAgentTcpServer, dispatchPrompt, cancelRun } = await import("../domains/agent/server/orchestration.js");
    const { upsertOnlineWorker, setWorkerBusy, markOfflineBySocket, listWorkers } = await import("../domains/agent/server/workers.js");
    const { updateRunStatus, failActiveRunsForWorker, getRun } = await import("../domains/agent/server/runs.js");
    const sent: Array<{ worker: string; type: string }> = [];
    bindAgentTcpServer({ port: 0, close: async () => {}, configureWorker: () => true, configureAll: () => ({sent: [], skipped: []}), send: (worker, frame) => { sent.push({worker, type: frame.type}); return true; } });
    const socketA = new net.Socket(); const socketB = new net.Socket();
    upsertOnlineWorker({workerId: "a", socket: socketA}); upsertOnlineWorker({workerId: "b", socket: socketB});
    setWorkerBusy("a", true);
    assert.throws(() => dispatchPrompt({prompt: "test", workerId: "a"}), /不可用/);
    assert.throws(() => dispatchPrompt({prompt: "test", workerId: "missing"}), /不可用/);
    const run = dispatchPrompt({prompt: "Review project", workerId: "b", cwd: "/project"});
    assert.equal(run.workerId, "b"); assert.equal(run.status, "dispatched"); assert.equal(run.cwd, "/project");
    assert.deepEqual(sent, [{worker:"b",type:"dispatch"}]);
    assert.equal(cancelRun(run.runId).status, "cancelled");
    assert.equal(listWorkers().find(w => w.workerId === "b")?.busy, true, "worker stays busy until its process has stopped");
    assert.deepEqual(sent[1], {worker:"b",type:"cancel"});
    updateRunStatus(run.runId, "succeeded", {output: "done"});
    const records = JSON.parse(fs.readFileSync(process.env.AGENT_RUNS_FILE, "utf8"));
    assert.equal(records.length, 1); assert.equal(records[0].status, "succeeded"); assert.equal(records[0].output, "done");
    const script = `import { listRuns } from './domains/agent/server/runs.ts'; console.log(JSON.stringify(listRuns()));`;
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {cwd: process.cwd(), env: process.env, encoding: "utf8"});
    assert.equal(child.status, 0, child.stderr); assert.equal(JSON.parse(child.stdout)[0].output, "done");
    setWorkerBusy("b", false);
    const interrupted = dispatchPrompt({prompt: "in progress", workerId: "b"});
    const recovery = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {cwd: process.cwd(), env: process.env, encoding: "utf8"});
    assert.equal(recovery.status, 0, recovery.stderr);
    const recovered = JSON.parse(recovery.stdout).find((item: {runId: string}) => item.runId === interrupted.runId);
    assert.equal(recovered.status, "failed"); assert.match(recovered.error, /服务重启/);
    failActiveRunsForWorker("b");
    assert.equal(getRun(interrupted.runId)?.status, "failed");
    assert.match(getRun(interrupted.runId)?.error || "", /连接中断/);
    assert.equal(getRun(run.runId)?.status, "succeeded");
    markOfflineBySocket(socketA); markOfflineBySocket(socketB); socketA.destroy(); socketB.destroy();
  } finally {
    delete process.env.AGENT_RUNS_FILE;
    if (dir.startsWith(path.join(os.tmpdir(), "oh-agent-runs-test-"))) fs.rmSync(dir, {recursive:true});
  }
});
