import { test } from "node:test";
import assert from "node:assert/strict";
import { trend } from "../src/overview.ts";

import type { Report } from "../src/api.ts";

const sample: Report = { files: 1, directories: 1, truncated: false, languages: {}, buildSystems: [], findings: [] };

test("chart includes at most seven complete scores through the selected scan in chronological order", () => {
  const history = Array.from({ length: 12 }, (_, i) => ({
    id: 12 - i,
    path: i === 2 ? "other" : "repo",
    score: 12 - i,
    scannedAt: "2026-12-20T12:00Z",
    truncated: i === 4,
  }));
  assert.deepEqual(
    trend(history, "repo", 11, sample).map((point) => point.score),
    [3, 4, 5, 6, 7, 9, 11],
  );
});

test("unsaved scans use only the current score and partial scans omit it", () => {
  assert.deepEqual(trend([], "repo", undefined, { ...sample, score: 0 }), [
    { label: "Current scan", score: 0 },
  ]);
  assert.deepEqual(trend([], "repo", undefined, { ...sample, truncated: true }), []);
});
