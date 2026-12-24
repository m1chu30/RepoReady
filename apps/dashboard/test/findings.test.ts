import assert from "node:assert/strict";
import { test } from "node:test";
import { filterFindings, type Finding } from "../src/findings.ts";

const make = (ruleId: string, severity: string, path: string): Finding => ({
  ruleId, severity, path, description: "", resolution: "", explanation: "",
});
const all = [make("DOC001", "warning", "README.md"), make("DOC003", "info", "CONTRIBUTING.md")];
const ids = (severity: string, query: string) => filterFindings(all, severity, query).map((f) => f.ruleId);

test("keeps everything without filters", () => {
  assert.deepEqual(ids("all", ""), ["DOC001", "DOC003"]);
});

test("filters by severity", () => {
  assert.deepEqual(ids("info", ""), ["DOC003"]);
});

test("searches without regard to case", () => {
  assert.deepEqual(ids("all", " readme "), ["DOC001"]);
});

test("combines both filters", () => {
  assert.deepEqual(ids("info", "readme"), []);
});
