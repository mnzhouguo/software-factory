const fileModule = await import("node:url");
const root = fileModule
  .fileURLToPath(new URL("../", import.meta.url))
  .replaceAll("\\", "/")
  .replace(/\/$/, "");
const existing = (await listTaskSpaces()).find(
  (s) => s.name === "product-factory-redesign" && s.ownership === "agent",
);
const task = await taskSpace(existing?.id ?? "product-factory-redesign");
const page = (await task.pages())[0];
const fs = await import("node:fs/promises");
const checks = [];
await page.goto("http://127.0.0.1:5173/agent/workers");
await page.waitForFunction(
  () => document.querySelectorAll(".twin-station").length >= 4,
);
await page.click('.twin-station[aria-label^="映禾"]');
await page.waitForFunction(
  () =>
    document.querySelector(".twin-selected-identity h2")?.textContent ===
    "映禾",
);
checks.push({ name: "select spatial member updates inspector", pass: true });
await page.focus('.twin-station[aria-label^="知微"]');
await page.keyboard.press("Enter");
await page.waitForFunction(
  () =>
    document.querySelector(".twin-selected-identity h2")?.textContent ===
    "知微",
);
checks.push({ name: "keyboard selects member", pass: true });
await page.click(".twin-scene-toolbar button");
await page.waitForSelector(".ant-modal-body");
await page.click('loc=role:button[name="保存档案"]');
await page.waitForSelector(".ant-form-item-explain-error");
await page.click(".ant-modal-footer button:nth-child(1)");
checks.push({ name: "member validation blocks empty profile", pass: true });
await page.evaluate(() => {
  const original = window.fetch.bind(window);
  window.__busyFixture = true;
  window.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/agent/workers") {
      const res = await original(input, init);
      const data = await res.json();
      data.items = data.items.map((w, i) =>
        i === 0
          ? {
              ...w,
              busy: window.__busyFixture,
              workDirectory: "/workspace/verified",
            }
          : w,
      );
      return Response.json(data);
    }
    if (url === "/api/agent/runs") {
      const r = await original("/api/agent/workers");
      const workers = await r.json();
      return Response.json({
        items: workers.items.length
          ? [
              {
                runId: "ui-fixture-run",
                workerId: workers.items[0].workerId,
                status: window.__busyFixture ? "running" : "succeeded",
                prompt: "测试场景：验证数字员工任务关联",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                progress: [],
              },
            ]
          : [],
      });
    }
    return original(input, init);
  };
});
await page.click('button:has-text("立即刷新")');
await page.waitForFunction(() =>
  document
    .querySelector(".twin-station.connected")
    ?.textContent?.includes("处理中"),
);
await page.click(".twin-station.connected");
await page.waitForFunction(() =>
  document
    .querySelector(".twin-inspector")
    ?.textContent?.includes("测试场景：验证数字员工任务关联"),
);
checks.push({
  name: "busy heartbeat maps to processing and task context",
  pass: true,
});
checks.push({
  name: "reported work directory takes precedence",
  pass: await page.evaluate(
    () =>
      document.querySelector(".twin-directory")?.textContent ===
      "/workspace/verified",
  ),
});
await page.evaluate(() => {
  window.__busyFixture = false;
});
await page.click('button:has-text("立即刷新")');
await page.waitForFunction(() =>
  document
    .querySelector(".twin-detail-state")
    ?.textContent?.includes("空闲待命"),
);
checks.push({ name: "idle heartbeat updates status", pass: true });
await page.reload();
await page.waitForFunction(
  () => document.querySelectorAll(".twin-station").length >= 4,
);
await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1100,
  deviceScaleFactor: 1,
  mobile: false,
});
await page.screenshot({
  path: root + "/z_docs/ui-refactor/evidence/twin-desktop.png",
});
await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 375,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await page.screenshot({
  path: root + "/z_docs/ui-refactor/evidence/twin-mobile.png",
});
checks.push({
  name: "mobile scene scroll stays inside viewport",
  pass: await page.evaluate(
    () => document.documentElement.scrollWidth <= innerWidth,
  ),
});
await fs.writeFile(
  root + "/z_docs/ui-refactor/evidence/twin-interactions.json",
  JSON.stringify(checks, null, 2),
);
console.log(checks);
if (checks.some((c) => !c.pass)) throw new Error("Twin interactions failed");
