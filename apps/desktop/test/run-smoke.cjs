const { spawnSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const dir = mkdtempSync(join(require("node:os").tmpdir(), "repoready-smoke-"));
try {
  mkdirSync(join(dir, "test repo"));
  for (const args of [[], ["--restore"]]) {
    const child = spawnSync(require("electron"), [join(__dirname, "smoke.mjs"), ...args], {
      stdio: "inherit", timeout: 35000, env: { ...process.env, REPOREADY_TEST_DIR: dir },
    });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error("Desktop smoke failed: " + child.status);
  }
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
