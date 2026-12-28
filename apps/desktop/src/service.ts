import { writeFile } from "node:fs/promises";
import type { RepositoryAPI } from "../../dashboard/src/desktop.ts";
import type { ScanHistory } from "../../server/src/history.ts";
import { createTools, type ScanReport } from "../../server/src/engine.ts";
import { toJson, toMarkdown } from "../../dashboard/src/export.ts";
import { resolveCli, scan } from "./engine.ts";

interface Runtime {
  root: string;
  resources: string;
  packaged: boolean;
  signal: AbortSignal;
  history?: ScanHistory;
  select(): Promise<string | undefined>;
  destination(extension: string): Promise<string | undefined>;
}

export function createService(runtime: Runtime): RepositoryAPI {
  const { history } = runtime;
  let active: string | undefined;
  let templates: ReturnType<typeof createTools>["templates"] | undefined;
  const executable = () => resolveCli(runtime.root, runtime.resources, runtime.packaged, process.env.REPOREADY_CLI);
  let running: AbortController | undefined;
  let entries: number | null = null;
  let folder: string | undefined;
  let currentId: number | undefined;
  let current: ScanReport | undefined;
  function clearCurrent() {
    current = undefined;
    currentId = undefined;
    active = undefined;
    templates = undefined;
    folder = undefined;
  }
  return {
    async previewTemplates() {
      if (!active) throw new Error("Scan a repository first.");
      templates = createTools(executable()).templates;
      return templates.preview(active);
    },
    async applyTemplates(input) {
      if (!active || !templates) throw new Error("Refresh the preview.");
      const result = await templates.apply(active, input);
      folder = active;
      return result;
    },
    async selectRepository() {
      const picked = await runtime.select();
      if (picked) folder = picked;
      return picked ?? null;
    },
    async scanProgress() {
      return running ? entries : null;
    },
    async cancelScan() {
      if (!running || running.signal.aborted) return false;
      running.abort();
      return true;
    },
    async scan(options) {
      if (running) throw new Error("A scan is already running.");
      if (!folder || !options || typeof options !== "object" ||
          !("saveHistory" in options) || typeof options.saveHistory !== "boolean" ||
          !("useConfig" in options) || typeof options.useConfig !== "boolean")
        throw new Error("Select a repository first and check the scan settings.");
      const selected = folder;
      entries = null;
      running = new AbortController();
      const signal = AbortSignal.any([runtime.signal, running.signal]);
      let report: ScanReport;
      try {
        report = await scan(executable(), selected, options.useConfig, signal,
          count => { entries = count; });
        if (signal.aborted) throw new Error("Scan cancelled.");
        if (report.truncated || report.unreadableEntries > 0) {
          throw new Error("Incomplete scan. Check permissions or select a smaller folder. No report saved.");
        }
      } finally {
        running = undefined;
      }
      active = selected;
      templates = undefined;
      current = report;
      let id: number | undefined;
      if (history && options.saveHistory) {
        try { id = history.save(selected, report); }
        catch { console.warn("Scan completed but could not be saved."); }
      }
      currentId = id;
      return { report, id };
    },
    async history() {
      return { enabled: !!history, items: history?.list() ?? [] };
    },
    async deleteScan(id) {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid scan ID.");
      if (!history?.remove(id)) throw new Error("Saved scan unavailable.");
      if (id === currentId) {
        clearCurrent();
      }
    },
    async clearHistory() {
      if (!history) throw new Error("History unavailable.");
      history.clear();
      if (currentId !== undefined) {
        clearCurrent();
      }
    },
    async snapshot(id) {
      if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new Error("Invalid scan ID.");
      const report = history?.get(id);
      if (!report) throw new Error("This saved report is unavailable.");
      active = history?.list().find(item => item.id === id)?.path;
      folder = active;
      templates = undefined;
      currentId = id;
      current = report;
      return report;
    },
    async exportReport(format) {
      if (!current || (format !== "json" && format !== "markdown")) throw new Error("Invalid export.");
      const extension = format === "json" ? "json" : "md";
      const path = await runtime.destination(extension);
      if (!path) return false;
      if (!path.toLowerCase().endsWith("." + extension))
        throw new Error("Choose a ." + extension + " file.");
      await writeFile(path, format === "json" ? toJson(current) : toMarkdown(current), { flag: "wx" })
        .catch((err: NodeJS.ErrnoException) => {
          throw new Error(err.code === "EEXIST" ? "File already exists. Choose a new name." : "Could not save report.");
        });
      return true;
    },
  };
}
