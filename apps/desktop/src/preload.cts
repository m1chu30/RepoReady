import { contextBridge, ipcRenderer } from "electron";
import type { ElectronAPI } from "../../dashboard/src/desktop.ts";

const api: ElectronAPI = {
  selectRepository: () => ipcRenderer.invoke("repo:select"),
  scan: (options) => ipcRenderer.invoke("repo:scan", options),
  history: () => ipcRenderer.invoke("repo:history"),
  snapshot: (id) => ipcRenderer.invoke("repo:snapshot", id),
  exportReport: (format) => ipcRenderer.invoke("repo:export", format),
};
contextBridge.exposeInMainWorld("electronAPI", api);
