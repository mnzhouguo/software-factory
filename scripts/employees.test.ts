import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";

const WS_A = 1;
const WS_B = 2;

test("digital team persists profiles and validates employee identity", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-employees-test-"));
  process.env.AGENT_EMPLOYEE_FILE = path.join(dir, "employees.json");
  try {
    const { listEmployees, saveEmployee } =
      await import("../domains/agent/server/employees.js");
    const items = listEmployees(WS_A);
    assert.equal(items.length, 4);
    assert.ok(
      items.every(
        (e) =>
          e.nickname &&
          e.role &&
          e.skills.length &&
          e.workDirectory &&
          e.workerId === null &&
          e.workspaceId === WS_A,
      ),
    );
    const first = items[0];
    saveEmployee(WS_A, first.id, {
      ...first,
      nickname: "测试产品员工",
      workDirectory: "/workspace/product",
    });
    assert.equal(listEmployees(WS_A)[0].nickname, "测试产品员工");
    assert.equal(
      JSON.parse(fs.readFileSync(process.env.AGENT_EMPLOYEE_FILE, "utf8"))[0]
        .workDirectory,
      "/workspace/product",
    );
    assert.throws(() =>
      saveEmployee(WS_A, first.id, { ...first, nickname: " " }),
    );
    assert.throws(() =>
      saveEmployee(WS_A, first.id, { ...first, skills: [] }),
    );
    assert.throws(
      () => saveEmployee(WS_A, "missing", first),
      /不存在/,
    );
    const created = saveEmployee(WS_A, null, {
      nickname: first.nickname,
      role: first.role,
      responsibility: first.responsibility,
      skills: first.skills,
      avatar: first.avatar,
      workDirectory: first.workDirectory,
      workerId: "isolated-test-worker",
    });
    assert.equal(listEmployees(WS_A).length, 5);
    assert.throws(
      () =>
        saveEmployee(WS_A, null, {
          nickname: "重复绑定",
          role: first.role,
          responsibility: first.responsibility,
          skills: first.skills,
          avatar: first.avatar,
          workDirectory: first.workDirectory,
          workerId: "isolated-test-worker",
        }),
      /已绑定/,
    );
    saveEmployee(WS_A, created.id, {
      nickname: created.nickname,
      role: created.role,
      responsibility: created.responsibility,
      skills: created.skills,
      avatar: created.avatar,
      workDirectory: created.workDirectory,
      workerId: null,
    });
    assert.equal(
      listEmployees(WS_A).find((e) => e.id === created.id)?.workerId,
      null,
    );

    const wsB = listEmployees(WS_B);
    assert.equal(wsB.length, 4);
    assert.ok(wsB.every((e) => e.workspaceId === WS_B));
    assert.ok(
      !wsB.some((e) => e.id === first.id),
      "workspaces isolate employee records",
    );

    const { upsertOnlineWorker, heartbeat, markOfflineBySocket } =
      await import("../domains/agent/server/workers.js");
    const socket = new net.Socket();
    const worker = upsertOnlineWorker({
      workerId: "directory-probe",
      name: "目录验证",
      socket,
      workDirectory: "/workspace/runtime",
    });
    assert.equal(worker.workDirectory, "/workspace/runtime");
    assert.equal(worker.busy, false);
    assert.equal(heartbeat(worker.workerId, true)?.busy, true);
    assert.equal(heartbeat(worker.workerId, false)?.busy, false);
    const manualSpace = 3;
    fs.writeFileSync(`${process.env.AGENT_EMPLOYEE_FILE}.${manualSpace}.manual`, "");
    assert.deepEqual(listEmployees(manualSpace), []);
    const added = saveEmployee(manualSpace, null, { ...first, workerId: null });
    assert.deepEqual(listEmployees(manualSpace).map((e) => e.id), [added.id]);
    listEmployees(WS_A);
    assert.ok(
      listEmployees(WS_A).some((e) => e.workerId === worker.workerId),
    );
    markOfflineBySocket(socket);
    assert.ok(
      listEmployees(WS_A).some((e) => e.workerId === worker.workerId),
      "employee survives remote disconnection",
    );
    socket.destroy();
  } finally {
    delete process.env.AGENT_EMPLOYEE_FILE;
    if (dir.startsWith(path.join(os.tmpdir(), "oh-employees-test-")))
      fs.rmSync(dir, { recursive: true });
  }
});
