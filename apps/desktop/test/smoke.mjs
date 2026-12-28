// Run via Electron after build. The parent supplies a disposable data directory.
import { desktopBuild } from "../build-version.ts";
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
  web.on("console-message", event => console.log(event.message));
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
      await waitFor("document.querySelector('.actions .primary') && !!window.electronAPI");
      assert.equal(await run("document.querySelector('.brand small').innerText"), "Desktop · v" + desktopBuild().version);
      assert.equal(await run("typeof require"), "undefined");
      if (!restore) {
        assert.equal(await run("document.querySelector('.score')"), null);
        await run("document.querySelector('.actions .primary').click()");
      }
      if (restore) {
        await run("document.querySelector('.scanRow').click()");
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
      const page = name => run(`Array.from(document.querySelectorAll('nav button')).find(b => b.textContent === '${name}').click()`);
      await page("Settings");
      await waitFor("!!document.querySelector('.settings')");
      assert.deepEqual(await run("Array.from(document.querySelectorAll('[aria-label=\"About RepoReady\"] p'), p => p.innerText)"),
        ["Desktop v" + desktopBuild().version, "Engine v" + desktopBuild().engineVersion]);
      const saving = "Array.from(document.querySelectorAll('label')).find(l => l.textContent.includes('Save scans')).querySelector('input')";
      assert.equal(await run(saving + ".checked"), !restore);
      if (!restore) {
        await run(saving + ".click()");
      } else {
        await page("History");
        await waitFor("!!document.querySelector('.historyEntry .delete')");
        await run("document.querySelector('.historyEntry .delete').click()");
        await waitFor("document.body.innerText.includes('No saved scans yet')");
        assert.equal(await run("window.electronAPI.history().then(h => h.items.length)"), 0);
        await page("Results");
        await waitFor("document.body.innerText.includes('No report open')");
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
