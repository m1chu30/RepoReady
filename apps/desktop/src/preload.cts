import { contextBridge, ipcRenderer } from "electron";
import type { ElectronAPI } from "../../dashboard/src/desktop.ts";

const api: ElectronAPI = {
  previewTemplates: () => ipcRenderer.invoke("repo:preview"),
  applyTemplates: input => ipcRenderer.invoke("repo:apply", input),
  selectRepository: () => ipcRenderer.invoke("repo:select"),
  cancelScan: () => ipcRenderer.invoke("repo:cancelScan"),
  scanProgress: () => ipcRenderer.invoke("repo:scanProgress"),
  scan: (options) => ipcRenderer.invoke("repo:scan", options),
  history: () => ipcRenderer.invoke("repo:history"),
  snapshot: (id) => ipcRenderer.invoke("repo:snapshot", id),
  exportReport: (format) => ipcRenderer.invoke("repo:export", format),
};
contextBridge.exposeInMainWorld("electronAPI", api);
