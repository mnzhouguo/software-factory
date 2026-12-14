/**
 * Page-level E2E: create software factory, switch workspaces, verify data isolation.
 * Uses the same ego-browser taskSpace API as ui-acceptance.mjs.
 */
const fs = await import("node:fs/promises");
const { fileURLToPath } = await import("node:url");

const root = fileURLToPath(new URL("../", import.meta.url))
  .replaceAll("\\", "/")
  .replace(/\/$/, "");
const evidence = root + "/z_docs/ui-refactor/evidence/workspace";
await fs.mkdir(evidence, { recursive: true });

const BASE = process.env.E2E_BASE || "http://127.0.0.1:5173";
const API = process.env.E2E_API || "http://127.0.0.1:3780";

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
    throw new Error(`${method} ${path} -> ${res.status}: ${data.error || JSON.stringify(data)}`);
  }
  return data;
}

const stamp = Date.now().toString(36);
const factoryName = `E2E工厂-${stamp}`;
const reqTitleA = `默认空间需求-${stamp}`;
const reqTitleB = `隔离工厂需求-${stamp}`;

console.log("1) API: list / create workspaces");
const before = await api("/api/workspaces");
const defaultWs =
  before.items.find((w) => w.slug === "openharmony") || before.items[0];
if (!defaultWs) throw new Error("missing default workspace");

const created = await api("/api/workspaces", {
  method: "POST",
  body: {
    name: factoryName,
    description: "E2E isolation factory",
  },
});
const factory = created.item;
console.log("   default=", defaultWs.id, defaultWs.name, "factory=", factory.id, factory.name);

console.log("2) API: seed requirements in both workspaces");
const seedA = await api("/api/requirements/generate", {
  method: "POST",
  workspaceId: defaultWs.id,
  body: {
    sourceType: "manual",
    title: reqTitleA,
    content: `# ${reqTitleA}\n\n默认工作空间隔离验证材料，用于确认数据不会泄漏到其他软件工厂。`,
  },
});
const seedB = await api("/api/requirements/generate", {
  method: "POST",
  workspaceId: factory.id,
  body: {
    sourceType: "manual",
    title: reqTitleB,
    content: `# ${reqTitleB}\n\n新建软件工厂隔离验证材料，用于确认数据不会泄漏到默认工作空间。`,
  },
});
console.log("   reqA=", seedA.requirementId, "reqB=", seedB.requirementId);

const listA = await api("/api/requirements", { workspaceId: defaultWs.id });
const listB = await api("/api/requirements", { workspaceId: factory.id });
const titlesA = listA.items.map((i) => i.title);
const titlesB = listB.items.map((i) => i.title);
if (!titlesA.includes(reqTitleA)) throw new Error("default workspace missing seeded requirement");
if (titlesA.includes(reqTitleB)) throw new Error("default workspace leaked factory requirement");
if (!titlesB.includes(reqTitleB)) throw new Error("factory missing seeded requirement");
if (titlesB.includes(reqTitleA)) throw new Error("factory leaked default requirement");
console.log("   API isolation OK", { a: titlesA.length, b: titlesB.length });

const empA = await api("/api/agent/employees", { workspaceId: defaultWs.id });
const empB = await api("/api/agent/employees", { workspaceId: factory.id });
if (!empA.items?.length || !empB.items?.length) {
  throw new Error("employees not seeded per workspace");
}
const empIdsA = new Set(empA.items.map((e) => e.id));
if (empB.items.some((e) => empIdsA.has(e.id))) {
  throw new Error("employee ids leaked across workspaces");
}
console.log("   employee isolation OK", empA.items.length, empB.items.length);

const modsA = await api("/api/requirements/modules", {
  workspaceId: defaultWs.id,
});
const modsB = await api("/api/requirements/modules", {
  workspaceId: factory.id,
});
if (!modsA.items?.length || !modsB.items?.length) {
  throw new Error("requirement modules not seeded per workspace");
}
const patchedName = `E2E模块-${stamp}`;
await api(`/api/requirements/modules/perf`, {
  method: "PATCH",
  workspaceId: factory.id,
  body: { name: patchedName },
});
const modsA2 = await api("/api/requirements/modules", {
  workspaceId: defaultWs.id,
});
const modsB2 = await api("/api/requirements/modules", {
  workspaceId: factory.id,
});
const nameA = modsA2.items.find((m) => m.key === "perf")?.name;
const nameB = modsB2.items.find((m) => m.key === "perf")?.name;
if (nameB !== patchedName) {
  throw new Error("factory module patch failed");
}
if (nameA === patchedName) {
  throw new Error("requirement modules leaked across workspaces");
}
console.log("   module isolation OK", {
  a: nameA,
  b: nameB,
  countA: modsA.items.length,
  countB: modsB.items.length,
});

console.log("3) Page E2E via ego-browser");
const existing = (await listTaskSpaces()).find(
  (s) => s.name === "workspace-isolation-e2e" && s.ownership === "agent",
);
const task = await taskSpace(existing?.id ?? "workspace-isolation-e2e");
const page = (await task.pages())[0] ?? (await task.newPage());

await page.goto(BASE + "/home", { timeout: 60000 });
await page.waitForFunction(
  () => !!document.querySelector(".factory-brand-switcher"),
  undefined,
  { timeout: 30000 },
);

await page.evaluate((id) => {
  localStorage.setItem("oh.workspaceId", String(id));
}, defaultWs.id);
await page.goto(BASE + "/requirements", { timeout: 60000 });
await page.waitForFunction(
  () => !!document.querySelector("h1") || !!document.querySelector(".ant-pro-table"),
  undefined,
  { timeout: 30000 },
);
await page.waitForTimeout?.(1500);
await new Promise((r) => setTimeout(r, 1500));

const pageA = await page.evaluate((title) => {
  const brand = document.querySelector(".factory-brand-switcher")?.innerText || "";
  const body = document.body.innerText || "";
  return { brand, hasTitle: body.includes(title), bodySample: body.slice(0, 400) };
}, reqTitleA);
console.log("   default page brand:", pageA.brand.replace(/\s+/g, " ").trim());
if (!pageA.brand.includes(defaultWs.name) && !pageA.brand.includes("OpenHarmony")) {
  console.warn("   warn: brand may not show default name yet", pageA.brand);
}
await page.screenshot({ path: evidence + "/requirements-default.png" });

await page.evaluate((id) => {
  localStorage.setItem("oh.workspaceId", String(id));
}, factory.id);
await page.goto(BASE + "/home", { timeout: 60000 });
await page.waitForFunction(
  () => {
    const t = document.querySelector(".factory-brand-switcher")?.innerText || "";
    return t.length > 0;
  },
  undefined,
  { timeout: 30000 },
);
await new Promise((r) => setTimeout(r, 1200));

const pageHomeB = await page.evaluate((name) => {
  const brand = document.querySelector(".factory-brand-switcher")?.innerText || "";
  const header = document.querySelector(".header-project")?.textContent || "";
  return {
    brand: brand.replace(/\s+/g, " ").trim(),
    header,
    matched: brand.includes(name) || header.includes(name),
  };
}, factoryName);
console.log("   factory home:", pageHomeB);
if (!pageHomeB.matched) {
  throw new Error(`UI did not switch to factory brand: ${pageHomeB.brand} / ${pageHomeB.header}`);
}
await page.screenshot({ path: evidence + "/home-factory.png" });

await page.goto(BASE + "/requirements", { timeout: 60000 });
await page.waitForFunction(
  () => !!document.querySelector("h1") || !!document.querySelector(".ant-pro-table"),
  undefined,
  { timeout: 30000 },
);
await new Promise((r) => setTimeout(r, 1500));

const pageB = await page.evaluate((titleB, titleA) => {
  const body = document.body.innerText || "";
  return {
    hasB: body.includes(titleB),
    hasA: body.includes(titleA),
    brand: (document.querySelector(".factory-brand-switcher")?.innerText || "")
      .replace(/\s+/g, " ")
      .trim(),
  };
}, reqTitleB, reqTitleA);
console.log("   factory requirements:", pageB);
await page.screenshot({ path: evidence + "/requirements-factory.png" });

if (!pageB.hasB) {
  throw new Error("factory requirements page missing factory-only requirement");
}
if (pageB.hasA) {
  throw new Error("factory requirements page leaked default-workspace requirement");
}

// UI: open brand menu and create another factory
await page.evaluate(() => {
  document.querySelector(".factory-brand-switcher")?.click();
});
await new Promise((r) => setTimeout(r, 600));
const menuOpened = await page.evaluate(() => {
  const items = [...document.querySelectorAll(".ant-dropdown-menu-item")].map(
    (el) => el.textContent?.trim() || "",
  );
  return items;
});
console.log("   brand menu items:", menuOpened);
if (!menuOpened.some((t) => t.includes("新建软件工厂"))) {
  throw new Error("brand dropdown missing create action");
}
await page.screenshot({ path: evidence + "/brand-menu.png" });

await page.evaluate(() => {
  const item = [...document.querySelectorAll(".ant-dropdown-menu-item")].find(
    (el) => (el.textContent || "").includes("新建软件工厂"),
  );
  item?.click();
});
await new Promise((r) => setTimeout(r, 500));
const modalVisible = await page.evaluate(
  () => !!document.querySelector(".ant-modal-content"),
);
if (!modalVisible) throw new Error("create factory modal did not open");

const uiFactoryName = `UI工厂-${stamp}`;
const filled = await page.evaluate((name) => {
  const input = document.querySelector(
    '.ant-modal-content input[placeholder*="智慧座舱"]',
  );
  if (!(input instanceof HTMLInputElement)) {
    return { ok: false, reason: "name input missing" };
  }
  input.focus();
  input.click();
  const proto = window.HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  const tracker = input._valueTracker;
  if (tracker) tracker.setValue("");
  desc?.set?.call(input, name);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, data: name }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return { ok: input.value === name, value: input.value };
}, uiFactoryName);
console.log("   form fill:", filled);
if (!filled.ok) {
  throw new Error(`failed to fill factory name: ${JSON.stringify(filled)}`);
}

const clickCreate = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll(".ant-modal-content button")].map(
    (b) => ({
      text: (b.textContent || "").replace(/\s+/g, ""),
      className: b.className,
    }),
  );
  const ok = [...document.querySelectorAll(".ant-modal-content button")].find(
    (b) => {
      const text = (b.textContent || "").replace(/\s+/g, "");
      return text === "创建" || text.includes("创建");
    },
  );
  if (!ok) return { ok: false, buttons };
  ok.click();
  return { ok: true, buttons };
});
console.log("   click create:", clickCreate);
if (!clickCreate.ok) throw new Error("create button missing");
await new Promise((r) => setTimeout(r, 2500));

const modalStillOpen = await page.evaluate(
  () =>
    !!document.querySelector(".ant-modal-wrap:not([style*='display: none']) .ant-modal-content"),
);
if (modalStillOpen) {
  const errText = await page.evaluate(
    () =>
      document.querySelector(".ant-form-item-explain-error")?.textContent ||
      document.querySelector(".ant-message-notice")?.textContent ||
      "modal still open",
  );
  throw new Error(`create factory failed: ${errText}`);
}

const afterUiCreate = await page.evaluate((name) => {
  const brand = (document.querySelector(".factory-brand-switcher")?.innerText || "")
    .replace(/\s+/g, " ")
    .trim();
  const header = document.querySelector(".header-project")?.textContent || "";
  return {
    brand,
    header,
    matched: brand.includes(name) || header.includes(name),
  };
}, uiFactoryName);
console.log("   after UI create:", afterUiCreate);
await page.screenshot({ path: evidence + "/after-ui-create.png" });
if (!afterUiCreate.matched) {
  throw new Error("UI create did not switch to new factory");
}

const workspacesAfter = await api("/api/workspaces");
if (!workspacesAfter.items.some((w) => w.name === uiFactoryName)) {
  throw new Error("UI-created factory missing from API list");
}

await fs.writeFile(
  evidence + "/workspace-e2e.json",
  JSON.stringify(
    {
      ok: true,
      defaultWs,
      factory,
      uiFactoryName,
      titlesA,
      titlesB,
      pageA,
      pageB,
      pageHomeB,
      afterUiCreate,
    },
    null,
    2,
  ),
);

console.log("WORKSPACE E2E PASSED");
