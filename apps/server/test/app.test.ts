import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { createScan, parseReport, type ScanReport } from "../src/engine.ts";

const report: ScanReport = {
  schemaVersion: 1, engineVersion: "0.2.0", files: 1, directories: 0,
  skippedLinks: 0, unreadableEntries: 0, truncated: false, hasReadme: true, hasLicense: true,
  score: 100, languages: {}, buildSystems: [], disabledRules: [], findings: [],
};
const failing = resolve("missing");
const server = createApp(async (path) => {
  if (path === failing) throw new Error("boom");
  return report;
});
let base = "";

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.close();
});

function post(body: string, type = "application/json") {
  return fetch(`${base}/api/scan`, { method: "POST", headers: { "Content-Type": type }, body });
}

test("reports health", async () => {
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
});

test("returns the engine report", async () => {
  const response = await post(JSON.stringify({ path: resolve(".") }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), report);
});

test("rejects invalid requests", async () => {
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("null")).status, 400);
  assert.equal((await post(JSON.stringify({ path: "relative" }))).status, 400);
  assert.equal((await post(JSON.stringify({ path: "//server/share" }))).status, 400);
  assert.equal((await post("{}", "text/plain")).status, 415);
  assert.equal((await post("x".repeat(20_000))).status, 413);
  assert.equal((await fetch(`${base}/unknown`)).status, 404);
});

test("rejects a foreign Host header", async () => {
  const status = await new Promise((done) => {
    request(`${base}/api/health`, { headers: { Host: "evil.example" } }, (response) => {
      response.resume();
      done(response.statusCode);
    }).end();
  });
  assert.equal(status, 403);
});

test("hides engine errors", async () => {
  const response = await post(JSON.stringify({ path: failing }));
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), { error: "The directory could not be scanned" });
});

test("rejects unsupported reports and a missing executable", async () => {
  assert.throws(() => parseReport('{"schemaVersion":2}'));
  await assert.rejects(createScan(resolve("no-such-cli"))(resolve(".")));
});

test("validates the v1 report fields and preserves additions", () => {
  for (const change of [
    { files: -1 }, { directories: 1.5 }, { skippedLinks: "1" }, { score: 101 }, { score: null },
    { truncated: 0 }, { languages: [] }, { languages: { C: -1 } }, { disabledRules: [1] },
    { findings: [null] }, { findings: [{ severity: "error" }] }, { buildSystems: {} },
  ]) {
    assert.throws(() => parseReport(JSON.stringify({ ...report, ...change })));
  }
  const extended = { ...report, extra: true };
  assert.deepEqual(parseReport(JSON.stringify(extended)), extended);
});
