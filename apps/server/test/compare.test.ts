import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import type { ScanReport } from "../src/engine.ts";

const script = fileURLToPath(new URL("../../../scripts/compare.mjs", import.meta.url));
const issue = {
  ruleId: "DOC008", path: "docs/a.md", severity: "warning" as const,
  description: "Broken link", resolution: "Update the link", explanation: "Missing file",
};
const report: ScanReport = {
  schemaVersion: 1, engineVersion: "0.2.0", files: 1, directories: 0, skippedLinks: 0,
  unreadableEntries: 0, truncated: false, hasReadme: true, hasLicense: true, score: 90,
  languages: {}, buildSystems: [], disabledRules: [], findings: [issue],
};

function compare(t: TestContext, changes: Partial<ScanReport>, ...args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), "repoready-compare-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, "before.json"), "\uFEFF" + JSON.stringify(report));
  writeFileSync(join(cwd, "after.json"), JSON.stringify({...report, ...changes}));
  return spawnSync(process.execPath, [script, "before.json", "after.json", ...args], {cwd, encoding:"utf8"});
}

test("detects replacements with the same score and escapes line breaks", t => {
  const changes = {findings:[{...issue, path:"żółć\nb.md"}]};
  const result = compare(t, changes, "--fail-on-new");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /New: 1/);
  assert.match(result.stdout, /Resolved: 1/);
  assert.ok(result.stdout.includes("żółć\\nb.md"));
  assert.equal(compare(t, changes).status, 0);
});

test("shows text changes but only fails on higher severity or new findings", t => {
  const changed = compare(t, {findings:[{...issue, description:"Updated"}]}, "--fail-on-new");
  assert.equal(changed.status, 0);
  assert.match(changed.stdout, /Changed: 1/);
  assert.equal(compare(t, {findings:[{...issue, severity:"error"}]}, "--fail-on-new").status, 1);
  const fixed = compare(t, {findings:[], score:100}, "--fail-on-new");
  assert.equal(fixed.status, 0);
  assert.ok(fixed.stdout.includes("90 -> 100 (+10)"));
});

test("rejects incomplete, ambiguous or incompatible comparisons", t => {
  for (const change of [{truncated:true}, {unreadableEntries:1}, {engineVersion:"0.3.0"},
    {disabledRules:["DOC002"]}, {score:101}, {findings:[issue,issue]}]) {
    const result = compare(t, change);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  }
});
