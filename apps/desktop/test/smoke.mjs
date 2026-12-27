// Run via Electron after build. The parent supplies a disposable data directory.
import { app, dialog } from "electron";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const dir = process.env.REPOREADY_TEST_DIR;
if (!dir || !dir.includes("repoready-smoke-")) throw new Error("Missing test directory.");
const root = resolve(import.meta.dirname, "..");
app.getAppPath = () => root;
app.setPath("userData", dir);
const repo = join(dir, "test repo");
const restore = process.argv.includes("--restore");
dialog.showErrorBox = (_, message) => { console.error(message); app.exit(1); };
dialog.showOpenDialog = async (_, options) => {
  assert.deepEqual(options.properties, ["openDirectory"]);
  return { canceled: false, filePaths: [repo] };
};
dialog.showSaveDialog = async (_, options) => ({
  canceled: false, filePath: join(dir, options.defaultPath),
});
const timeout = setTimeout(() => { console.error("Desktop smoke test timed out"); app.exit(1); }, 25000);
app.once("browser-window-created", (_, win) => {
  const web = win.webContents;
  web.on("preload-error", (_, file, error) => console.error(file, error));
  web.on("console-message", (_, details) => console.log(details.message));
  const run = script => web.executeJavaScript(script);
  async function waitFor(script) {
    for (let i = 0; i < 80; i++) {
      if (await run(script)) return;
      await delay(80);
    }
    throw new Error(script + " failed: " + await run("document.body.innerText.slice(0,500)"));
  }
  web.once("did-finish-load", async () => {
    try {
      await waitFor("document.querySelector('.actions .primary') && window.electronAPI");
      assert.equal(await run("typeof require"), "undefined");
      if (!restore) {
        assert.equal(await run("document.querySelector('.score')"), null);
        await run("document.querySelector('.actions .primary').click()");
      }
      await waitFor("document.querySelector('.score') && document.querySelector('h1').textContent === 'test repo'");
      const items = await run("window.electronAPI.history().then(h => h.items)");
      assert.equal(items.length, 1);
      assert.equal(items[0].path, repo);
      if (!restore) {
        for (const format of ["json", "markdown"]) {
          assert.equal(await run("window.electronAPI.exportReport('" + format + "')"), true);
        }
        const json = JSON.parse(readFileSync(join(dir, "repoready-report.json"), "utf8"));
        assert.equal(json.score, items[0].score);
        assert.equal(json.schemaVersion, 1);
        assert.match(readFileSync(join(dir, "repoready-report.md"), "utf8"), /RepoReady report/);
      }
      console.log(restore ? "Persistent history OK" : "Electron, React, IPC, C++ and export OK");
      clearTimeout(timeout);
      win.close();
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
void import("../dist/apps/desktop/src/main.js").catch(error => { console.error(error); app.exit(1); });
