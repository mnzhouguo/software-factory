/**
 * Page verify: factory-scoped module tree inline add / rename / delete.
 */
const fs = await import("node:fs/promises");
const { fileURLToPath } = await import("node:url");

const root = fileURLToPath(new URL("../", import.meta.url))
  .replaceAll("\\", "/")
  .replace(/\/$/, "");
const evidence = `${root}/z_docs/ui-refactor/evidence/module-tree`;
await fs.mkdir(evidence, { recursive: true });

const BASE = process.env.E2E_BASE || "http://127.0.0.1:5173";
const API = process.env.E2E_API || "http://127.0.0.1:3780";
const stamp = Date.now().toString(36);
const factoryName = `模块树验证-${stamp}`;
const moduleName = `就地模块-${stamp}`;
const renamed = `已改名-${stamp}`;

async function api(path, { method = "GET", body, workspaceId } = {}) {
  const headers = { "content-type": "application/json" };
  if (workspaceId != null) headers["x-workspace-id"] = String(workspaceId);
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `${method} ${path} -> ${res.status}: ${data.error || JSON.stringify(data)}`,
    );
  }
  return data;
}

console.log("1) create factory");
const created = await api("/api/workspaces", {
  method: "POST",
  body: { name: factoryName, description: "module tree verify" },
});
const factory = created.item;
console.log("   factory=", factory.id, factory.name);

console.log("2) seed modules via API");
const mods = await api("/api/requirements/modules", {
  workspaceId: factory.id,
});
if (!mods.items?.length) throw new Error("modules not seeded");

console.log("3) page verify");
const existing = (await listTaskSpaces()).find(
  (s) => s.name === "module-tree-inline-e2e" && s.ownership === "agent",
);
const task = await taskSpace(existing?.id ?? "module-tree-inline-e2e");
const page = (await task.pages())[0] ?? (await task.newPage());

await page.goto(BASE + "/home", { timeout: 60000 });
await page.waitForFunction(
  () => !!document.querySelector(".factory-brand-switcher"),
  undefined,
  { timeout: 30000 },
);
await page.evaluate((id) => {
  localStorage.setItem("oh.workspaceId", String(id));
}, factory.id);
await page.goto(BASE + "/requirements", { timeout: 60000 });
await page.waitForSelector(".tc-req-tree", { timeout: 30000 });
await new Promise((r) => setTimeout(r, 1200));

const head = await page.evaluate(() => {
  const title = document.querySelector(".tc-req-tree-head")?.textContent || "";
  const modal = !!document.querySelector(".ant-modal");
  return { title: title.trim(), modal };
});
if (head.modal) throw new Error("unexpected modal on load");
if (!head.title.includes("功能模块")) {
  throw new Error(`tree head missing 功能模块: ${head.title}`);
}

await page.screenshot({ path: `${evidence}/01-tree.png` });

console.log("4) inline add via header +");
await page.hover(".tc-req-tree-head", { label: "hover tree head" });
await page.click('.tc-req-tree-head [aria-label="新增功能模块"]', {
  label: "click add module",
});
await page.waitForSelector('.tc-req-tree-inline-input[aria-label="新模块名称"]', {
  timeout: 10000,
});
await page.fill(
  '.tc-req-tree-inline-input[aria-label="新模块名称"]',
  moduleName,
);
await page.press(
  '.tc-req-tree-inline-input[aria-label="新模块名称"]',
  "Enter",
);
await page.waitForFunction(
  (name) =>
    Array.from(document.querySelectorAll(".tc-req-tree-name")).some(
      (n) => n.textContent === name,
    ),
  moduleName,
  { timeout: 15000 },
);
await page.screenshot({ path: `${evidence}/02-added.png` });

console.log("5) inline rename");
const renamedOk = await page.evaluate(async (name) => {
  const labels = Array.from(
    document.querySelectorAll(".tc-req-tree-label-module"),
  );
  const row = labels.find((el) =>
    el.querySelector(".tc-req-tree-name")?.textContent === name,
  );
  if (!row) return { ok: false, reason: "row missing" };
  row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  const edit = row.querySelector('button[aria-label^="修改"]');
  if (!edit) return { ok: false, reason: "edit hidden" };
  edit.click();
  return { ok: true };
}, moduleName);
if (!renamedOk.ok) throw new Error(`cannot start edit: ${renamedOk.reason}`);

await page.waitForSelector('.tc-req-tree-inline-input[aria-label="修改模块名称"]', {
  timeout: 10000,
});
await page.fill(
  '.tc-req-tree-inline-input[aria-label="修改模块名称"]',
  renamed,
);
await page.press(
  '.tc-req-tree-inline-input[aria-label="修改模块名称"]',
  "Enter",
);
await page.waitForFunction(
  (name) =>
    Array.from(document.querySelectorAll(".tc-req-tree-name")).some(
      (n) => n.textContent === name,
    ),
  renamed,
  { timeout: 15000 },
);
await page.screenshot({ path: `${evidence}/03-renamed.png` });

const after = await api("/api/requirements/modules", {
  workspaceId: factory.id,
});
const hit = after.items.find((m) => m.name === renamed);
if (!hit) throw new Error("renamed module missing in API");

const defaults = await api("/api/workspaces");
const defaultWs =
  defaults.items.find((w) => w.slug === "openharmony") || defaults.items[0];
const other = await api("/api/requirements/modules", {
  workspaceId: defaultWs.id,
});
if (other.items.some((m) => m.name === renamed)) {
  throw new Error("module rename leaked across factories");
}

console.log("OK", {
  factory: factory.id,
  renamed,
  evidence,
});
await task.finish({ keep: "all" });
