import { contextBridge, ipcRenderer } from "electron";
import type { ElectronAPI } from "../../dashboard/src/desktop.ts";

const api: ElectronAPI = {
  previewTemplates: () => ipcRenderer.invoke("repo:preview"),
  applyTemplates: input => ipcRenderer.invoke("repo:apply", input),
  updates: manual => ipcRenderer.invoke("repo:updates", manual),
  openRelease: version => ipcRenderer.invoke("repo:openRelease", version),
  selectRepository: () => ipcRenderer.invoke("repo:select"),
  cancelScan: () => ipcRenderer.invoke("repo:cancelScan"),
  scanProgress: () => ipcRenderer.invoke("repo:scanProgress"),
  scan: (options) => ipcRenderer.invoke("repo:scan", options),
  history: () => ipcRenderer.invoke("repo:history"),
  deleteScan: id => ipcRenderer.invoke("repo:deleteScan", id),
  clearHistory: () => ipcRenderer.invoke("repo:clearHistory"),
  snapshot: (id) => ipcRenderer.invoke("repo:snapshot", id),
  exportReport: (format) => ipcRenderer.invoke("repo:export", format),
};
contextBridge.exposeInMainWorld("electronAPI", api);
