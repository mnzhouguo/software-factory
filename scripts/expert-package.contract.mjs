/**
 * 专家包契约冒烟：需本机 API 已启动（默认 http://127.0.0.1:3780）。
 * 用法: node scripts/expert-package.contract.mjs
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.OH_API_BASE ?? "http://127.0.0.1:3780";
const workspaceId = process.env.OH_WORKSPACE_ID ?? "1";
assert(process.env.OH_ADMIN_TOKEN, "请通过 OH_ADMIN_TOKEN 提供管理员会话");

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Id": workspaceId,
      Authorization: "Bearer " + process.env.OH_ADMIN_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function skillMd(action, description) {
  return `---\nname: ${action}\ndescription: ${description}\n---\n\n# ${action}\n\n契约测试用 Skill。\n`;
}

async function main() {
  const health = await api("/api/health");
  assert.equal(health.status, 200, "health 应 200");
  assert.equal(health.json?.ok, true);

  const employees = await api("/api/agent/employees");
  assert.equal(employees.status, 200, "employees 应 200");
  const first = employees.json?.items?.[0] ?? employees.json?.[0];
  assert.ok(first?.id, "至少有一个员工");
  const agentId = first.id;

  const a1 = `pkg-a-${randomUUID().slice(0, 8)}`;
  const a2 = `pkg-b-${randomUUID().slice(0, 8)}`;

  const create1 = await api(`/api/agent/employees/${agentId}/skills`, {
    method: "POST",
    body: {
      name: "契约A",
      action: a1,
      content: skillMd(a1, "专家包契约测试 A"),
    },
  });
  assert.equal(create1.status, 201, `create skill A: ${JSON.stringify(create1.json)}`);
  const create2 = await api(`/api/agent/employees/${agentId}/skills`, {
    method: "POST",
    body: {
      name: "契约B",
      action: a2,
      content: skillMd(a2, "专家包契约测试 B"),
    },
  });
  assert.equal(create2.status, 201, `create skill B: ${JSON.stringify(create2.json)}`);

  const pub1 = await api(
    `/api/agent/employees/${agentId}/skills/${create1.json.id}/publish`,
    { method: "POST", body: { version: create1.json.version } },
  );
  assert.equal(pub1.status, 200, `publish A: ${JSON.stringify(pub1.json)}`);
  const pub2 = await api(
    `/api/agent/employees/${agentId}/skills/${create2.json.id}/publish`,
    { method: "POST", body: { version: create2.json.version } },
  );
  assert.equal(pub2.status, 200, `publish B: ${JSON.stringify(pub2.json)}`);

  const emptyAgent = randomUUID();
  const emptyPack = await api(
    `/api/agent/employees/${emptyAgent}/expert-package/publish`,
    { method: "POST", body: {} },
  );
  assert.equal(emptyPack.status, 404, "不存在员工应 404");

  const pack = await api(
    `/api/agent/employees/${agentId}/expert-package/publish`,
    { method: "POST", body: { requiresLocal: ["deveco-device-cli"] } },
  );
  assert.equal(pack.status, 201, `publish package: ${JSON.stringify(pack.json)}`);
  assert.ok(pack.json.version >= 1);
  assert.ok(Array.isArray(pack.json.skills));
  assert.ok(pack.json.skills.length >= 2);
  for (const skill of pack.json.skills) {
    assert.ok(skill.action);
    assert.ok(skill.skillMd?.includes("---"));
    assert.ok(skill.contentHash?.length === 64);
  }
  assert.deepEqual(
    new Set(pack.json.manifest.skillActions).has(a1),
    true,
  );
  assert.deepEqual(
    new Set(pack.json.manifest.skillActions).has(a2),
    true,
  );

  const latest = await api(
    `/api/agent/employees/${agentId}/expert-package/latest`,
  );
  assert.equal(latest.status, 200);
  assert.equal(latest.json.version, pack.json.version);
  assert.equal(latest.json.skills.length, pack.json.skills.length);
  assert.deepEqual(
    latest.json.manifest.skillActions.sort(),
    pack.json.manifest.skillActions.sort(),
  );

  const published = await api(
    `/api/agent/employees/${agentId}/skills/published`,
  );
  assert.equal(published.status, 200);
  assert.ok(Array.isArray(published.json.items));

  const experts = await api("/api/agent/collab/experts");
  assert.equal(experts.status, 200);

  // cleanup test skills
  for (const skill of [create1.json, create2.json]) {
    await api(`/api/agent/employees/${agentId}/skills/${skill.id}`, {
      method: "DELETE",
      body: { version: skill.version + (skill.id === create1.json.id || skill.id === create2.json.id ? 0 : 0) },
    });
  }
  // after publish, version may still be original; refresh and delete
  const all = await api(`/api/agent/employees/${agentId}/skills`);
  for (const item of all.json.items ?? []) {
    if (item.action === a1 || item.action === a2) {
      await api(`/api/agent/employees/${agentId}/skills/${item.id}`, {
        method: "DELETE",
        body: { version: item.version },
      });
    }
  }

  console.log(
    `OK expert-package contract: agent=${agentId} package=v${pack.json.version} skills=${pack.json.skills.length}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
