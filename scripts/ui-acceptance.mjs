// 在已登录的 Ego 页面上运行，使用该标签页的真实权限与数据。
import { mkdir, writeFile, readFile } from "node:fs/promises";

export async function auditConsole(
  page,
  folder,
  { agent, team, device },
  widths = [1440, 1280],
) {
  const axe = await readFile(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
  const origin = new URL(await page.url()).origin;
  await mkdir(folder, { recursive: true });
  const routes = [
    "home",
    "work",
    "tasks",
    "reviews",
    "staff",
    "audit",
    "knowledge",
    "agent/workers",
    "agent/skills",
    "agent/connectors",
    "agent/nodes",
    "agent/runs",
    "agent/traffic",
    "ops/monitor",
    "ops/command",
    "ops/presets",
    "ops/config",
    "unknown",
  ];
  const pages = routes.map((route) => [route.replace("/", "-"), "/" + route]);
  if (agent)
    for (const id of ["configuration", "short-memory", "long-memory", "knowledge", "skills", "mcp"])
      pages.push(["profile-" + id, "/agent/workers/" + agent + "#" + id]);
  if (team) pages.push(["team", "/work?source=team&project=" + team]);
  if (device) pages.push(["device", "/work?source=device&project=" + device]);
  const failures = [];
  for (const width of widths) {
    await page.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height: width === 1440 ? 900 : 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const report = [];
    for (const [key, path] of pages) {
      try {
        await page.goto(origin + path);
        await page.waitForFunction(
          () => {
            const main = document.querySelector("main");
            return (
              main?.innerText.trim().length > 5 &&
              !main.querySelector(".ant-spin-spinning,.console-loading,[aria-busy=true]") &&
              !main.innerText.includes("正在加载工作空间") &&
              (location.pathname !== "/ops/monitor" || !!main.querySelector(".ops-board"))
            );
          },
          undefined,
          { timeout: 30000 },
        );
        const state = await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          const main = document.querySelector("main");
          const clips = [
            document.documentElement,
            main,
            ...document.querySelectorAll(
              ".primary-page,.primary-page-body,.console-toolbar,.console-panel,.detail-workspace",
            ),
          ].filter((el) => el.scrollWidth > el.clientWidth + 2);
          const nav = document.querySelector(".factory-sidebar");
          return {
            width: innerWidth,
            path: location.pathname + location.search + location.hash,
            title: document.title.split(" · ")[0],
            alert: main.querySelector(".ops-alert")?.textContent.slice(0, 30) || "",
            overflow: clips.map((el) => el.className || el.tagName),
            navOverflow: nav.scrollHeight - nav.clientHeight,
            error: main.querySelector(".ant-alert-error,.ant-result-error")?.innerText.slice(0, 100) || "",
          };
        });
        if (width === widths[0]) {
          state.accessibility = await page.evaluate(async (src) => {
            if (!window.axe) (0, eval)(src);
            const audit = await window.axe.run(document, {
              runOnly: {
                type: "rule",
                values: ["button-name", "link-name", "nested-interactive", "duplicate-id-aria", "image-alt"],
              },
            });
            return audit.violations.map((v) => ({
              id: v.id,
              targets: v.nodes.slice(0, 3).map((n) => n.target),
            }));
          }, axe);
        }
        await page.screenshot({ path: folder + "/" + key + "-" + width + ".png" });
        if (
          state.width !== width ||
          state.overflow.length ||
          state.navOverflow > 1 ||
          state.error ||
          state.path !== path
        )
          failures.push([key, width, state]);
        report.push({ key, ...state });
      } catch (error) {
        failures.push([key, width, error.message.slice(0, 150)]);
      }
    }
    await writeFile(folder + "/report-" + width + ".json", JSON.stringify(report, null, 2));
    console.log(
      width,
      report.length,
      "/",
      pages.length,
      report.filter((r) => r.accessibility?.length).map((r) => r.key),
    );
  }
  if (failures.length) throw Error(JSON.stringify(failures).slice(0, 1600));
}
