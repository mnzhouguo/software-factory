import assert from "node:assert/strict";
const base = process.env.PRODUCTION_BASE || "http://127.0.0.1:13780";
for (const route of ["/", "/home", "/requirements", "/agent/workers", "/ops/config", "/missing-page"]) {
  const response = await fetch(base + route);
  assert.equal(response.status, 200, route);
  assert.ok((await response.text()).includes('<div id="root"></div>'), route + " serves SPA");
}
for (const route of ["/api/health", "/api/config", "/api/requirements", "/api/agent/employees"]) {
  const response = await fetch(base + route);
  assert.equal(response.status, 200, route);
  assert.ok(response.headers.get("content-type")?.includes("application/json"));
}
const missingApi = await fetch(base + "/api/not-a-real-endpoint");
assert.equal(missingApi.status, 404);
assert.ok(missingApi.headers.get("content-type")?.includes("application/json"));
const index = await (await fetch(base)).text();
const asset = index.match(/src="([^"]+\.js)"/)[1];
const js = await fetch(base + asset);
assert.equal(js.status, 200);
assert.ok(js.headers.get("content-type")?.includes("javascript"));
console.log("Production smoke: 6 deep links, 4 JSON APIs, unknown API 404 and JS asset passed.");
