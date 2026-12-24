/**
 * 创建「芯片适配专家」并灌入 device-cli Skills + 案例索引，再发布专家包 v1。
 * 依赖：API 已启动；默认读 D:\\code\\_tmp_device_cli
 * 用法: node scripts/seed-chip-expert.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const base = process.env.OH_API_BASE ?? "http://127.0.0.1:3780";
const workspaceId = process.env.OH_WORKSPACE_ID ?? "1";
const skillsRoot =
  process.env.DEVICE_CLI_ROOT ?? "D:\\code\\_tmp_device_cli";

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

function parseFrontmatterName(content) {
  const match = /^---\s*\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!match) throw new Error("缺少 YAML frontmatter");
  const nameLine = match[1]
    .split(/\r?\n/)
    .find((line) => /^\s*name\s*:/.test(line));
  if (!nameLine) throw new Error("frontmatter 缺少 name");
  return nameLine
    .replace(/^\s*name\s*:\s*/, "")
    .replace(/^["']|["']$/g, "")
    .trim();
}

async function main() {
  const health = await api("/api/health");
  assert.equal(health.json?.ok, true, "API 未就绪");

  const skillsDir = path.join(skillsRoot, "skills");
  assert.ok(fs.existsSync(skillsDir), `找不到 skills: ${skillsDir}`);

  const skillFiles = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(skillsDir, d.name, "SKILL.md"))
    .filter((p) => fs.existsSync(p));
  assert.ok(skillFiles.length >= 1, "没有 SKILL.md");

  // 挂在星座「适配与开发 → 驱动适配」，禁止再建旁路「芯片适配专家」岗位。
  const employees = await api("/api/agent/employees");
  const list = employees.json?.items ?? employees.json ?? [];
  const expert = list.find((e) => e.role === "驱动适配");
  assert.ok(expert?.id, "找不到星座内数字员工「驱动适配」");

  const agentId = expert.id;
  console.log(`expert(驱动适配)=${agentId}`);

  const existing = await api(`/api/agent/employees/${agentId}/skills`);
  const byAction = new Map(
    (existing.json?.items ?? []).map((item) => [item.action, item]),
  );

  const checklist = [];
  for (const file of skillFiles) {
    const content = fs.readFileSync(file, "utf8");
    const action = parseFrontmatterName(content);
    const displayName = action;
    checklist.push(action);

    let skill = byAction.get(action);
    if (!skill) {
      const created = await api(`/api/agent/employees/${agentId}/skills`, {
        method: "POST",
        body: { name: displayName, action, content },
      });
      assert.equal(
        created.status,
        201,
        `创建 Skill ${action}: ${JSON.stringify(created.json)}`,
      );
      skill = created.json;
    } else if (skill.content !== content) {
      const updated = await api(
        `/api/agent/employees/${agentId}/skills/${skill.id}`,
        {
          method: "PUT",
          body: { name: displayName, content, version: skill.version },
        },
      );
      assert.equal(
        updated.status,
        200,
        `更新 Skill ${action}: ${JSON.stringify(updated.json)}`,
      );
      skill = updated.json;
    }

    if (skill.publishedVersion !== skill.version) {
      const published = await api(
        `/api/agent/employees/${agentId}/skills/${skill.id}/publish`,
        { method: "POST", body: { version: skill.version } },
      );
      assert.equal(
        published.status,
        200,
        `发布 Skill ${action}: ${JSON.stringify(published.json)}`,
      );
    }
    console.log(`  skill ok: ${action}`);
  }

  const knowledgeDocs = [
    {
      path: "cases/INDEX.md",
      file: path.join(skillsRoot, "cases", "INDEX.md"),
    },
    {
      path: "cases/README.md",
      file: path.join(skillsRoot, "cases", "README.md"),
    },
    {
      path: "README.md",
      file: path.join(skillsRoot, "README.md"),
    },
  ];

  for (const doc of knowledgeDocs) {
    if (!fs.existsSync(doc.file)) continue;
    const content = fs.readFileSync(doc.file, "utf8");
    const kb = await api(`/api/agent/employees/${agentId}/knowledge`);
    const existingDoc = (kb.json?.documents ?? []).find(
      (d) => d.path === doc.path,
    );
    if (existingDoc) {
      const full = await api(
        `/api/agent/employees/${agentId}/knowledge/documents/${existingDoc.id}`,
      );
      if (full.json?.content === content) {
        console.log(`  knowledge skip: ${doc.path}`);
        continue;
      }
      const updated = await api(
        `/api/agent/employees/${agentId}/knowledge/documents/${existingDoc.id}`,
        {
          method: "PUT",
          body: {
            path: doc.path,
            content,
            version: existingDoc.version,
          },
        },
      );
      assert.equal(updated.status, 200, `更新知识 ${doc.path}`);
    } else {
      const created = await api(
        `/api/agent/employees/${agentId}/knowledge/documents`,
        { method: "POST", body: { path: doc.path, content } },
      );
      assert.equal(
        created.status,
        201,
        `创建知识 ${doc.path}: ${JSON.stringify(created.json)}`,
      );
    }
    console.log(`  knowledge ok: ${doc.path}`);
  }

  const pack = await api(
    `/api/agent/employees/${agentId}/expert-package/publish`,
    {
      method: "POST",
      body: { requiresLocal: ["deveco-device-cli"] },
    },
  );
  assert.equal(pack.status, 201, `发布专家包: ${JSON.stringify(pack.json)}`);

  const latest = await api(
    `/api/agent/employees/${agentId}/expert-package/latest`,
  );
  assert.equal(latest.status, 200);
  assert.equal(latest.json.version, pack.json.version);
  for (const action of checklist) {
    assert.ok(
      latest.json.manifest.skillActions.includes(action),
      `包内缺少 ${action}`,
    );
  }
  assert.ok(latest.json.knowledge.length >= 1, "知识应非空");

  const checklistPath = path.join(
    process.cwd(),
    "docs",
    "chip-expert-skill-checklist.md",
  );
  fs.mkdirSync(path.dirname(checklistPath), { recursive: true });
  fs.writeFileSync(
    checklistPath,
    [
      "# 芯片适配专家 Skill checklist",
      "",
      `employeeId: \`${agentId}\``,
      `packageVersion: v${pack.json.version}`,
      "",
      "## Actions",
      "",
      ...checklist.map((a) => `- [x] ${a}`),
      "",
      "## Knowledge",
      "",
      ...latest.json.knowledge.map((k) => `- [x] ${k.path}`),
      "",
    ].join("\n"),
    "utf8",
  );

  console.log(
    `OK chip expert package v${pack.json.version}: skills=${latest.json.skills.length} knowledge=${latest.json.knowledge.length}`,
  );
  console.log(`employeeId=${agentId}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
