import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

const child = spawn(resolve(process.argv[2]), ["dashboard"], {
  stdio: ["pipe", "pipe", "inherit"],
  env: { ...process.env, PORT: "0", REPOREADY_HISTORY: "memory", REPOREADY_EXIT_ON_EOF: "1" },
});
const exit = once(child, "exit");
const timer = setTimeout(() => child.kill(), 30000);
try {
  let base;
  for await (const line of createInterface({ input: child.stdout })) {
    const url = line.match(/http:\/\/127\.0\.0\.1:\d+/);
    if (url) { base = url[0]; break; }
  }
  assert.ok(base, "Dashboard did not start");
  const index = await (await fetch(base)).text();
  const script = index.match(/src="(\/assets\/[^"]+\.js)"/);
  assert.ok(script);
  assert.equal((await fetch(base + script[1])).status, 200);
  assert.equal((await fetch(base + "/src/main.ts")).status, 404);
  const r = await fetch(base + "/api/scan", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: process.cwd() }),
  });
  assert.equal(r.status, 200);
  const report = await r.json();
  assert.equal(report.schemaVersion, 1);
  assert.deepEqual(await (await fetch(base + "/api/history/1")).json(), report);
  console.log("Dashboard, live scan and history OK");
} finally {
  child.stdin.end();
  const [code] = await exit;
  clearTimeout(timer);
  assert.equal(code, 0);
}
