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

test("sends scan preferences and reads the saved report ID", async () => {
  let saved: number | undefined;
  const send = (async (_url, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)), { path: "repo", useConfig: false, saveHistory: true });
    return new Response("{}", { headers: { "X-RepoReady-History-Id": "42" } });
  }) as typeof fetch;
  await scanRepository(
    "repo",
    send,
    (id) => {
      saved = id;
    },
    { useConfig: false, saveHistory: true },
  );
  assert.equal(saved, 42);
});
