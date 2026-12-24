/**
 * 把旁路「芯片适配专家」的已发布 Skill / 知识 / 专家包迁到星座内「驱动适配」。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { fileURLToPath } from "node:url";

const base = process.env.OH_API_BASE ?? "http://127.0.0.1:3780";
const workspaceId = process.env.OH_WORKSPACE_ID ?? "1";
const CHIP_ID = "4d1b6d68-dc66-4592-bc94-1a9761f33157";

async function api(p, { method = "GET", body } = {}) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Id": workspaceId,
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

async function main() {
  const employees = await api("/api/agent/employees");
  const list = employees.json?.items ?? employees.json ?? [];
  const driver = list.find((e) => e.role === "驱动适配");
  assert.ok(driver?.id, "找不到星座内「驱动适配」");
  const chip = list.find((e) => e.id === CHIP_ID);
  assert.ok(chip, "找不到旁路芯片适配专家（可能已迁完）");

  console.log(`driver=${driver.id} chip=${chip.id}`);

  const chipSkills = await api(`/api/agent/employees/${CHIP_ID}/skills`);
  const driverSkills = await api(`/api/agent/employees/${driver.id}/skills`);
  const driverByAction = new Map(
    (driverSkills.json?.items ?? []).map((s) => [s.action, s]),
  );

  for (const skill of chipSkills.json?.items ?? []) {
    if (!skill.publishedContent || !skill.publishedVersion) continue;
    const content = skill.publishedContent;
    const action = skill.action;
    let target = driverByAction.get(action);
    if (!target) {
      const created = await api(`/api/agent/employees/${driver.id}/skills`, {
        method: "POST",
        body: { name: skill.publishedName || skill.name, action, content },
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      target = created.json;
    } else if (target.content !== content) {
      const updated = await api(
        `/api/agent/employees/${driver.id}/skills/${target.id}`,
        {
          method: "PUT",
          body: {
            name: skill.publishedName || skill.name,
            content,
            version: target.version,
          },
        },
      );
      assert.equal(updated.status, 200, JSON.stringify(updated.json));
      target = updated.json;
    }
    if (target.publishedVersion !== target.version) {
      const published = await api(
        `/api/agent/employees/${driver.id}/skills/${target.id}/publish`,
        { method: "POST", body: { version: target.version } },
      );
      assert.equal(published.status, 200, JSON.stringify(published.json));
    }
    console.log(`  skill -> driver: ${action}`);
  }

  const chipKb = await api(`/api/agent/employees/${CHIP_ID}/knowledge`);
  if (chipKb.status === 200) {
    for (const doc of chipKb.json.documents ?? []) {
      const full = await api(
        `/api/agent/employees/${CHIP_ID}/knowledge/documents/${doc.id}`,
      );
      const content = full.json.content;
      const driverKb = await api(
        `/api/agent/employees/${driver.id}/knowledge`,
      );
      const existing = (driverKb.json?.documents ?? []).find(
        (d) => d.path === doc.path,
      );
      if (existing) {
        const cur = await api(
          `/api/agent/employees/${driver.id}/knowledge/documents/${existing.id}`,
        );
        if (cur.json?.content !== content) {
          const updated = await api(
            `/api/agent/employees/${driver.id}/knowledge/documents/${existing.id}`,
            {
              method: "PUT",
              body: { path: doc.path, content, version: existing.version },
            },
          );
          assert.equal(updated.status, 200);
        }
      } else {
        const created = await api(
          `/api/agent/employees/${driver.id}/knowledge/documents`,
          { method: "POST", body: { path: doc.path, content } },
        );
        assert.equal(created.status, 201, JSON.stringify(created.json));
      }
      console.log(`  knowledge -> driver: ${doc.path}`);
    }
  }

  const pack = await api(
    `/api/agent/employees/${driver.id}/expert-package/publish`,
    { method: "POST", body: { requiresLocal: ["deveco-device-cli"] } },
  );
  assert.equal(pack.status, 201, JSON.stringify(pack.json));
  console.log(
    `package on 驱动适配 v${pack.json.version} skills=${pack.json.skills.length}`,
  );

  // 删除旁路员工的 skills（再从 JSON 去掉员工需手工/API；员工 PUT 无 delete，直接改文件）
  for (const skill of chipSkills.json?.items ?? []) {
    await api(`/api/agent/employees/${CHIP_ID}/skills/${skill.id}`, {
      method: "DELETE",
      body: { version: skill.version },
    });
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const file = path.join(root, ".data", "digital-employees.json");
  const all = JSON.parse(fs.readFileSync(file, "utf8"));
  const next = all.filter((e) => e.id !== CHIP_ID);
  fs.writeFileSync(file, JSON.stringify(next, null, 2), "utf8");
  console.log("removed orphan 芯片适配专家 from digital-employees.json");

  const checklist = path.join(root, "docs", "chip-expert-skill-checklist.md");
  fs.writeFileSync(
    checklist,
    [
      "# 芯片适配能力（挂在星座「驱动适配」）",
      "",
      `employeeId（驱动适配）: \`${driver.id}\``,
      `packageVersion: v${pack.json.version}`,
      "",
      "## Actions",
      "",
      ...pack.json.manifest.skillActions.map((a) => `- [x] ${a}`),
      "",
      "## Knowledge",
      "",
      ...(pack.json.knowledge || []).map((k) => `- [x] ${k.path}`),
      "",
      "> 勿再创建旁路「芯片适配专家」岗位；内容归属生态集群「适配与开发 → 驱动适配」。",
      "",
    ].join("\n"),
    "utf8",
  );

  console.log(`OK use employeeId=${driver.id} (驱动适配)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
