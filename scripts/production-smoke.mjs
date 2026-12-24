import assert from "node:assert/strict";
const base = process.env.PRODUCTION_BASE || "http://127.0.0.1:3780";
for (const route of ["/", "/home", "/work", "/agent/workers", "/ops/config", "/missing-page"]) {
  const response = await fetch(base + route);
  assert.equal(response.status, 200, route);
  assert.ok((await response.text()).includes('<div id="root"></div>'), route + " serves SPA");
}
const headers = {
  "X-Workspace-Id": process.env.OH_WORKSPACE_ID || "1",
  Authorization: "Bearer " + process.env.OH_ADMIN_TOKEN,
};
assert.ok(process.env.OH_ADMIN_TOKEN, "Set OH_ADMIN_TOKEN");
assert.equal((await fetch(base + "/api/workspaces")).status, 401);
for (const route of ["/api/health", "/api/config", "/api/workspaces", "/api/agent/employees"]) {
  const response = await fetch(base + route, { headers });
  assert.equal(response.status, 200, route);
  assert.ok(response.headers.get("content-type")?.includes("application/json"));
}
const missingApi = await fetch(base + "/api/not-a-real-endpoint", { headers });
assert.equal(missingApi.status, 404);
assert.ok(missingApi.headers.get("content-type")?.includes("application/json"));
const index = await (await fetch(base)).text();
const asset = index.match(/src="([^"]+\.js)"/)[1];
const js = await fetch(base + asset);
assert.equal(js.status, 200);
assert.ok(js.headers.get("content-type")?.includes("javascript"));
console.log("Production smoke: 6 deep links, 4 JSON APIs, unknown API 404 and JS asset passed.");
