import type { Report } from "./api.ts";
import type { Snapshot } from "./overview.ts";

export interface ElectronAPI {
  selectRepository(): Promise<string | null>;
  scan(options: { saveHistory: boolean; useConfig: boolean }): Promise<{ report: Report; id?: number }>;
  history(): Promise<{ enabled: boolean; items: Snapshot[] }>;
  snapshot(id: number): Promise<Report>;
  exportReport(format: "json" | "markdown"): Promise<boolean>;
}

declare global {
  interface Window {
    readonly electronAPI?: ElectronAPI;
  }
}
