const fs = await import("node:fs/promises");
const { fileURLToPath } = await import("node:url");
const root = fileURLToPath(new URL("../", import.meta.url))
  .replaceAll("\\", "/")
  .replace(/\/$/, "");
const evidence = root + "/z_docs/ui-refactor/evidence";
await fs.mkdir(evidence, { recursive: true });
const existing = (await listTaskSpaces()).find(
  (s) => s.name === "product-factory-redesign" && s.ownership === "agent",
);
const task = await taskSpace(existing?.id ?? "product-factory-redesign");
console.log({ taskSpaceId: task.spaceId });
const page = (await task.pages())[0] ?? (await task.newPage());
const axe = await fs.readFile(
  root + "/node_modules/axe-core/axe.min.js",
  "utf8",
);
const results = [];
for (const route of [
  "/home",
  "/requirements",
  "/agent/workers",
  "/agent/runs",
  "/agent/traffic",
  "/ops/monitor",
  "/ops/command",
  "/ops/presets",
  "/ops/config",
]) {
  await page.goto("http://127.0.0.1:5173" + route, { timeout: 60000 });
  await page.waitForFunction(() => !!document.querySelector("h1"), undefined, {
    timeout: 30000,
  });
  await page.evaluate(axe);
  for (const width of [1440, 1024, 768, 375]) {
    await page.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const r = await page.evaluate(async () => {
      const r = await axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      });
      return {
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        violations: r.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes
            .map((n) => ({ target: n.target, summary: n.failureSummary }))
            .slice(0, 5),
        })),
      };
    });
    if (width === 1440 || width === 375)
      await page.screenshot({
        path:
          evidence + "/" + route.replaceAll("/", "-") + "-" + width + ".png",
      });
    results.push({ route, ...r });
    if (r.violations.length) console.log(JSON.stringify(results.at(-1)));
  }
  console.log("checked " + route);
}
await fs.writeFile(
  evidence + "/ui-audit.json",
  JSON.stringify(results, null, 2),
);
console.log({
  total: results.length,
  failed: results.filter((r) => r.violations.length || r.scroll > r.width)
    .length,
});

if (results.some((r) => r.violations.length || r.scroll > r.width))
  throw new Error("UI acceptance failed; see evidence/ui-audit.json");
