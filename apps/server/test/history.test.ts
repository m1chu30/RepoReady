import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { createApp } from "../src/app.ts";
import { createScan, createTools, type Scan, type ScanReport } from "../src/engine.ts";
import { HISTORY_LIMIT, ScanHistory, type History } from "../src/history.ts";

const report: ScanReport = {
  schemaVersion: 1, engineVersion: "0.2.0", files: 2, directories: 1,
  skippedLinks: 0, unreadableEntries: 0, truncated: false, hasReadme: true, hasLicense: false,
  score: 90, languages: { TypeScript: 1 }, buildSystems: ["npm"], disabledRules: [],
  findings: [{
    ruleId: "DOC002", severity: "warning", path: "LICENSE", description: "LICENSE is missing",
    resolution: "Add a license", explanation: "Licensing terms are unclear",
  }],
};
const path = resolve("Żółć i spacje");

function directory(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "repoready-history-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function start(t: TestContext, history: History, scan: Scan = async () => report) {
  const server = createApp(scan, history, process.env.REPOREADY_CLI ? createTools(process.env.REPOREADY_CLI) : undefined);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  return {
    post: (route: string, body: object) => fetch(base + route, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
    scan: (body: object = { path }) => fetch(`${base}/scan`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
    history: (suffix = "", method = "GET") => fetch(`${base}/history${suffix}`, { method }),
  };
}

test("persists complete snapshots, orders newest first and prunes old entries", (t) => {
  const file = join(directory(t), "history.sqlite");
  const history = new ScanHistory(file);
  let last: number;
  try {
    for (let i = 0; i < HISTORY_LIMIT; ++i) history.save(path, report);
    last = history.save(path, { ...report, truncated: true });
  } finally {
    history.close();
  }
  const reopened = new ScanHistory(file);
  try {
    const items = reopened.list();
    assert.equal(items.length, HISTORY_LIMIT);
    assert.equal(reopened.get(1), undefined);
    assert.equal(items[0].id, last);
    assert.equal(items[0].truncated, true);
    assert.equal(items[1].truncated, false);
    assert.deepEqual(reopened.get(last), { ...report, truncated: true });
  } finally {
    reopened.close();
  }
});

test("lists summaries, retrieves and downloads a snapshot without rescanning", async (t) => {
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  let calls = 0;
  const api = await start(t, history, async () => {
    calls++;
    return report;
  });
  const response = await api.scan();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-repoready-history"), "saved");
  assert.equal(response.headers.get("x-repoready-history-id"), "1");
  assert.deepEqual(await response.json(), report);
  const list = await api.history();
  assert.equal(list.headers.get("cache-control"), "no-store");
  const { enabled, items } = await list.json();
  assert.equal(enabled, true);
  assert.equal(items.length, 1);
  assert.equal(new Date(items[0].scannedAt).toISOString(), items[0].scannedAt);
  assert.deepEqual(items[0], {
    id: 1, path, scannedAt: items[0].scannedAt, score: 90, files: 2, findingCount: 1, truncated: false,
  });
  assert.deepEqual(await (await api.history("/1")).json(), report);
  const download = await api.history("/1/export");
  assert.equal(download.headers.get("content-disposition"), 'attachment; filename="repoready-1.json"');
  assert.deepEqual(await download.json(), report);
  assert.equal(calls, 1);
});

test("failed, invalid and opted-out scans do not enter history", async (t) => {
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  const api = await start(t, history, async (input) => {
    if (input !== path) throw new Error("scan failed");
    return report;
  });
  assert.equal((await api.scan({ path: resolve("missing") })).status, 422);
  assert.equal((await api.scan({ path, saveHistory: "false" })).status, 400);
  const skipped = await api.scan({ path, saveHistory: false });
  assert.equal(skipped.headers.get("x-repoready-history"), "skipped");
  assert.deepEqual(await skipped.json(), report);
  assert.deepEqual(history.list(), []);
});

test("deletes individual and all entries, rejects malformed ids and never reuses ids", async (t) => {
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  const api = await start(t, history);
  const scans = await Promise.all([api.scan(), api.scan(), api.scan()]);
  assert.equal(new Set(scans.map((r) => r.headers.get("x-repoready-history-id"))).size, 3);
  for (const suffix of ["/0", "/-1", "/01", "/1/export", "/1extra", "/9999999999999999999", "?id=1"]) {
    assert.equal((await api.history(suffix, "DELETE")).status, 404);
  }
  assert.equal(history.list().length, 3);
  assert.equal((await api.history("/2", "DELETE")).status, 204);
  assert.equal((await api.history("/2")).status, 404);
  assert.equal((await api.history("/2", "DELETE")).status, 404);
  assert.deepEqual(history.list().map((entry) => entry.id), [3, 1]);
  assert.equal((await api.history("", "DELETE")).status, 204);
  assert.deepEqual(history.list(), []);
  assert.equal(history.save(path, report), 4);
});

test("scans remain available if history is disabled or storage fails", async (t) => {
  const disabled = await start(t, "off");
  assert.equal((await disabled.scan()).headers.get("x-repoready-history"), "off");
  assert.deepEqual(await (await disabled.history()).json(), { enabled: false, items: [] });
  const unavailable = await start(t, "unavailable");
  assert.equal((await unavailable.scan()).status, 200);
  assert.equal((await unavailable.history()).status, 503);
  const history = new ScanHistory(":memory:");
  history.close();
  const failed = await start(t, history);
  const result = await failed.scan();
  assert.equal(result.headers.get("x-repoready-history"), "unavailable");
  assert.deepEqual(await result.json(), report);
});

test("HTTP → real CLI → saved report survives changes to the repository", {
  skip: process.env.REPOREADY_CLI ? false : "Set REPOREADY_CLI to run the compiled engine",
}, async (t) => {
  const root = directory(t);
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  const api = await start(t, history, createScan(process.env.REPOREADY_CLI!));
  const first = await api.scan({ path: root });
  assert.equal(first.status, 200);
  const before = await first.json();
  assert.equal(before.hasLicense, false);
  writeFileSync(join(root, "LICENSE"), "Example");
  const second = await api.scan({ path: root });
  const after = await second.json();
  assert.equal(after.hasLicense, true);
  assert.ok(after.score > before.score);
  assert.deepEqual(await (await api.history("/1")).json(), before);
  assert.deepEqual(await (await api.history("/2")).json(), after);
});

test("DOC010 retains the v1 shape and respects configuration through the HTTP API", {
  skip: !process.env.REPOREADY_CLI,
}, async (t) => {
  const root = directory(t);
  const api = await start(t, "off", createScan(process.env.REPOREADY_CLI!));
  writeFileSync(join(root, "README.md"), "## Setup\nnpm run serve\n");
  writeFileSync(join(root, "package.json"), JSON.stringify({ scripts: { dev: "node server.js" } }));
  const scan = async (useConfig: boolean): Promise<ScanReport> =>
    (await api.scan({ path: root, useConfig })).json();
  const before = await scan(true);
  assert.equal(before.schemaVersion, 1);
  const finding = before.findings.find((f) => f.ruleId === "DOC010");
  assert.equal(finding?.path, "README.md");
  assert.match(finding.description, /serve .*line 2/);
  writeFileSync(join(root, ".repoready"), "disable = DOC010\n");
  assert.ok(!(await scan(true)).findings.some((f) => f.ruleId === "DOC010"));
  assert.deepEqual((await scan(false)).findings, before.findings);
});

test("configuration and all exports use the CLI, without writing to the project or history", {
  skip: !process.env.REPOREADY_CLI,
}, async (t) => {
  const root = directory(t);
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  const api = await start(t, history, createScan(process.env.REPOREADY_CLI!));
  writeFileSync(join(root, ".repoready"), "disable = DOC002\n");
  const config = await (await api.post("/config", { path: root })).json();
  assert.deepEqual(config.disabledRules, ["DOC002"]);
  assert.ok(config.rules.some((r: { id: string }) => r.id === "CFG001"));
  for (const [format, start] of [["markdown", "# RepoReady"], ["html", "<!doctype html>"], ["json", "{"]]) {
    const r = await api.post("/export", { path: root, format });
    assert.equal(r.status, 200);
    assert.ok(r.headers.get("content-disposition")?.startsWith("attachment"));
    assert.ok((await r.text()).startsWith(start));
  }
  assert.equal((await api.post("/export", { path: root, format: "xml" })).status, 400);
  assert.equal((await api.scan({ path: root, useConfig: 1 })).status, 400);
  writeFileSync(join(root, ".repoready"), "disable = DOC002,");
  assert.equal((await api.post("/config", { path: root })).status, 422);
  assert.equal((await api.scan({ path: root })).status, 422);
  assert.equal((await api.scan({ path: root, useConfig: false, saveHistory: false })).status, 200);
  assert.equal(history.list().length, 0);
});
