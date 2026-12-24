import assert from "node:assert/strict";
import { test } from "node:test";
import { scanRepository } from "../src/api.ts";

const reply = (body: string, status: number) => (async () => new Response(body, { status })) as typeof fetch;

test("returns the report", async () => {
  assert.deepEqual(await scanRepository("C:\\repo", reply('{"files":1}', 200)), { files: 1 });
});

test("shows the API error", async () => {
  await assert.rejects(scanRepository("x", reply('{"error":"Bad path"}', 400)), /Bad path/);
});

test("explains an unreachable API", async () => {
  await assert.rejects(scanRepository("x", reply("", 502)), /Cannot reach/);
});
