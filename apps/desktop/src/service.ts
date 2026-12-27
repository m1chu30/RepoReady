import { writeFile } from "node:fs/promises";
import type { ElectronAPI } from "../../dashboard/src/desktop.ts";
import type { ScanHistory } from "../../server/src/history.ts";
import type { ScanReport } from "../../server/src/engine.ts";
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

export function createService(runtime: Runtime): ElectronAPI {
  const { history } = runtime;
  let folder: string | undefined;
  let current: ScanReport | undefined;
  return {
    async selectRepository() {
      folder = await runtime.select();
      return folder ?? null;
    },
    async scan(options) {
      if (!folder || !options || typeof options !== "object" ||
          !("saveHistory" in options) || typeof options.saveHistory !== "boolean" ||
          !("useConfig" in options) || typeof options.useConfig !== "boolean")
        throw new Error("Select a repository first and check the scan settings.");
      const selected = folder;
      folder = undefined;
      const cli = resolveCli(runtime.root, runtime.resources,
        runtime.packaged, process.env.REPOREADY_CLI);
      const report = await scan(cli, selected, options.useConfig, runtime.signal);
      current = report;
      let id: number | undefined;
      if (history && options.saveHistory) {
        try { id = history.save(selected, report); }
        catch { console.warn("Scan completed but could not be saved."); }
      }
      return { report, id };
    },
    async history() {
      return { enabled: !!history, items: history?.list() ?? [] };
    },
    async snapshot(id) {
      if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new Error("Invalid scan ID.");
      const report = history?.get(id);
      if (!report) throw new Error("This saved report is unavailable.");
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
