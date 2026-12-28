import assert from "node:assert/strict";
import { realpathSync, readdirSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { test, type TestContext } from "node:test";
import { ScanHistory } from "../../server/src/history.ts";
import { resolveCli, scan } from "../src/engine.ts";
import { createService } from "../src/service.ts";

const root = resolve(import.meta.dirname, "../../..");
const settings = { saveHistory: true, useConfig: true };
function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "repoready-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("packaged CLI uses resources/bin and ignores environment overrides", t => {
  const dir = setup(t);
  assert.throws(() => resolveCli(root, dir, true, process.execPath), /missing/);
  mkdirSync(join(dir, "bin"));
  const file = join(dir, "bin", process.platform === "win32" ? "repoready.exe" : "repoready");
  writeFileSync(file, "");
  assert.equal(resolveCli(root, dir, true, process.execPath), file);
  assert.equal(resolveCli(root, dir, false, process.execPath), process.execPath);
});

test("cancelled selection, invalid IPC and missing tools are handled", async t => {
  const root = setup(t);
  const signal = new AbortController().signal;
  const api = createService({ root, signal, packaged: false, resources: root,
    select: async () => undefined, destination: async () => undefined });
  await assert.rejects(api.previewTemplates(), /Scan a repository/);
  assert.equal(await api.selectRepository(), null);
  await assert.rejects(api.scan(settings), /Select a repository/);
  await assert.rejects(api.clearHistory(), /unavailable/);
  await assert.rejects(api.deleteScan(1), /unavailable/);
  for (const id of [-1,0,1.5,NaN,Number.MAX_SAFE_INTEGER+1])
    await assert.rejects(api.deleteScan(id), /Invalid/);
  await assert.rejects(api.snapshot(-1), /Invalid scan ID/);
  await assert.rejects(api.exportReport("json"), /Invalid export/);
  await assert.rejects(scan(join(root, "missing"), root, true, signal), /Could not start/);
});

test("native scan, history reopen, opt-out and exports", async t => {
  if (!process.env.REPOREADY_CLI) {
    try { resolveCli(root, "", false); }
    catch { return t.skip("Build the CLI to run this integration test."); }
  }
  let history: ScanHistory;
  t.after(() => history?.close());
  const dir = setup(t);
  const folder = join(realpathSync(dir), "Repo \u0141\u00f3d\u017a & spaces");
  mkdirSync(folder);
  writeFileSync(join(folder, "README.md"), "# Test");
  writeFileSync(join(folder, ".repoready"), "disable = DOC002\n");
  const file = join(dir, "history.sqlite");
  history = new ScanHistory(file);
  const open = () => createService({
    root, history, signal: new AbortController().signal, packaged: false, resources: dir,
    select: async () => folder, destination: async ext => join(dir, "export." + ext),
  });
  const api = open();
  assert.equal(await api.selectRepository(), folder);
  const { report, id } = await api.scan(settings);
  assert.ok(id);
  assert.equal(report.findings.some(f => f.ruleId === "DOC002"), false);
  // A second scan uses the same native selection.
  const next = await api.scan({ saveHistory: false, useConfig: false });
  assert.equal(next.id, undefined);
  assert.ok(next.report.findings.some(f => f.ruleId === "DOC002"));
  history.close();
  history = new ScanHistory(file);
  const restored = open();
  const { items } = await restored.history();
  assert.equal(items.length, 1);
  assert.equal(items[0].path, folder);
  assert.equal(items[0].score, report.score);
  assert.deepEqual(await restored.snapshot(id), report);
  assert.ok(await restored.exportReport("json"));
  assert.ok(await restored.exportReport("markdown"));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "export.json"), "utf8")), report);
  assert.match(readFileSync(join(dir, "export.md"), "utf8"), /RepoReady report/);
  await assert.rejects(restored.exportReport("json"), /already exists/);
  const { token } = await restored.previewTemplates();
  assert.deepEqual(readdirSync(folder).sort(), [".repoready", "README.md"]);
  const selection = { token, selected: ["CONTRIBUTING.md"], confirm: true as const };
  const result = await restored.applyTemplates(selection);
  assert.deepEqual(result.created, selection.selected);
  await assert.rejects(restored.applyTemplates(selection), /expired/);
  const rescan = await restored.scan({ ...settings, saveHistory: false });
  assert.ok(!rescan.report.findings.some(f => f.ruleId === "DOC003"));
  assert.equal(rescan.report.files, report.files + 1);
  assert.equal((await restored.scan({ ...settings, saveHistory: false })).report.files, rescan.report.files);
  await restored.snapshot(id);
  const second = history.save(folder, report);
  await restored.deleteScan(id);
  await assert.rejects(restored.deleteScan(id), /unavailable/);
  await assert.rejects(restored.exportReport("json"), /Invalid export/);
  assert.deepEqual((await restored.history()).items.map(item => item.id), [second]);
  await restored.snapshot(second);
  await restored.clearHistory();
  await assert.rejects(restored.previewTemplates(), /Scan a repository/);
  await assert.rejects(restored.scan(settings), /Select a repository/);
  await assert.rejects(restored.exportReport("json"), /Invalid export/);
  history.close();
  history = new ScanHistory(file);
  assert.deepEqual(history.list(), []);
  assert.equal(readFileSync(join(folder,"README.md"),"utf8"), "# Test");
});

test("real CLI progress, cancellation, retry, timeout and shutdown", {
  skip: !process.env.REPOREADY_CLI,
}, async t => {
  const folder = realpathSync(setup(t));
  const history = new ScanHistory(":memory:");
  t.after(() => history.close());
  let picks = 0;
  const lifetime = new AbortController();
  const api = createService({
    root, history, signal: lifetime.signal, packaged: false, resources: root,
    select: async () => { picks++; return folder; }, destination: async () => undefined,
  });
  const cli = process.env.REPOREADY_CLI!;
  await assert.rejects(scan(cli, join(folder, "missing"), true, lifetime.signal), /Cannot access/);
  writeFileSync(join(folder, ".repoready"), "disable = BROKEN\n");
  await assert.rejects(scan(cli, folder, true, lifetime.signal), /Analyzer failed/);
  for (let i = 0; i < 520; i++) writeFileSync(join(folder, "file-" + i), "");
  const progress: number[] = [];
  await scan(cli, folder, false, lifetime.signal, n => progress.push(n));
  assert.ok(progress.includes(512));
  assert.equal(progress.at(-1), 521);
  await assert.rejects(scan(cli, folder, false, lifetime.signal, undefined, 1), /timed out/);
  await api.selectRepository();
  const options = { ...settings, useConfig: false };
  const pending = api.scan(options);
  await assert.rejects(api.scan(options), /already running/);
  assert.equal(await api.cancelScan(), true);
  await assert.rejects(pending, /cancelled/);
  assert.equal(await api.cancelScan(), false);
  assert.equal(await api.scanProgress(), null);
  assert.deepEqual(history.list(), []);
  await assert.rejects(api.scan(settings), /Analyzer failed/);
  assert.deepEqual(history.list(), []);
  await api.scan(options);
  await api.scan(options);
  assert.equal(picks, 1);
  assert.equal(history.list().length, 2);
  const closing = api.scan(options);
  lifetime.abort();
  await assert.rejects(closing, /cancelled/);
  await assert.rejects(api.scan(options), /cancelled/);
  assert.equal(history.list().length, 2);
});
