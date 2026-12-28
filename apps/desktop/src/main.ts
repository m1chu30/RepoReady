import { updateService, releaseUrl } from "../../server/src/updates.ts";
import { shell, app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ScanHistory } from "../../server/src/history.ts";
import { createService } from "./service.ts";

app.setName("RepoReady");
if (process.platform === "win32") app.setAppUserModelId("com.m1chu30.repoready");
const lifetime = new AbortController();
let history: ScanHistory | undefined;
app.on("before-quit", () => lifetime.abort());
app.on("will-quit", () => history?.close());
app.on("window-all-closed", () => app.quit());

async function start() {
  const ui = resolve(import.meta.dirname, "../../../ui/index.html");
  const win = new BrowserWindow({
    width: 1190, height: 820, minWidth: 660, minHeight: 480,
    backgroundColor: "#090a0f", autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#00000000", symbolColor: "#8b8e99", height: 47 },
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  const web = win.webContents;
  web.once("destroyed", () => lifetime.abort());
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  web.on("will-navigate", event => event.preventDefault());
  web.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  web.session.setPermissionCheckHandler(() => false);

  try {
    history = new ScanHistory(join(app.getPath("userData"), "history.sqlite"));
  } catch {
    console.warn("Local scan history is unavailable.");
  }
  let working = false;
  function handle<T>(channel: string, run: (input: T) => unknown, concurrent = false) {
    ipcMain.handle("repo:" + channel, async (event: IpcMainInvokeEvent, input: T) => {
      if (event.sender !== web || event.senderFrame !== web.mainFrame ||
          web.getURL() !== pathToFileURL(ui).href) throw new Error("Untrusted window.");
      if (concurrent) return run(input);
      if (working) throw new Error("Another operation is in progress.");
      working = true;
      try { return await run(input); }
      finally { working = false; }
    });
  }
  const api = createService({
    root: app.isPackaged ? process.resourcesPath : resolve(app.getAppPath(), "../.."),
    resources: process.resourcesPath,
    packaged: app.isPackaged, signal: lifetime.signal, history,
    async select() {
      const result = await dialog.showOpenDialog(win, {
        title: "Select Repository", properties: ["openDirectory"],
      });
      return result.canceled ? undefined : result.filePaths[0];
    },
    async destination(extension) {
      const result = await dialog.showSaveDialog(win, {
        title: "Export report", defaultPath: "repoready-report." + extension,
        filters: [{ name: extension === "json" ? "JSON" : "Markdown", extensions: [extension] }],
      });
      return result.canceled ? undefined : result.filePath;
    },
  });
  handle("preview", api.previewTemplates);
  handle("apply", api.applyTemplates);
  const updates = updateService();
  handle<boolean>("updates", manual => updates(manual === true), true);
  handle<string>("openRelease", version => shell.openExternal(releaseUrl(version, process.platform)), true);
  handle("select", api.selectRepository);
  handle("cancelScan", api.cancelScan, true);
  handle("scanProgress", api.scanProgress, true);
  handle("scan", api.scan);
  handle("history", api.history);
  handle("deleteScan", api.deleteScan);
  handle("clearHistory", api.clearHistory);
  handle("snapshot", api.snapshot);
  handle("export", api.exportReport);
  await win.loadFile(ui);
}

app.whenReady().then(start).catch(error => {
  console.error(error);
  dialog.showErrorBox("RepoReady", "Could not start the desktop dashboard. Check the build output.");
  app.quit();
});
