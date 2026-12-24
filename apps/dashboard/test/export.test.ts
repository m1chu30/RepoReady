import assert from "node:assert/strict";
import { test } from "node:test";
import type { Report } from "../src/api.ts";
import { toJson, toMarkdown } from "../src/export.ts";

const report: Report = {
  files: 2,
  directories: 0,
  truncated: false,
  languages: { "C++": 2 },
  buildSystems: [],
  findings: [
    {
      ruleId: "SEC001",
      severity: "warning",
      description: "Environment file found",
      path: "a`b\n# injected/.env",
      resolution: "Remove it.",
      explanation: "It may hold secrets.",
    },
  ],
};

test("exports the whole report as JSON", () => {
  assert.deepEqual(JSON.parse(toJson(report)), report);
});

test("exports findings as Markdown", () => {
  const markdown = toMarkdown(report);
  assert.match(markdown, /### SEC001: Environment file found/);
  assert.match(markdown, /Languages: C\+\+ \(2\)/);
});

test("keeps file names inside code spans", () => {
  assert.ok(toMarkdown(report).includes("- Path: `a?b?# injected/.env`"));
});
