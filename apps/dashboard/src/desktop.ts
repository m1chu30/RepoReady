import type { Applied, Preview, Selection } from "../../server/src/templates.ts";
import type { Report } from "./api.ts";
import type { Snapshot } from "./overview.ts";

export interface ElectronAPI extends RepositoryAPI {
  updates(manual: boolean): Promise<import("../../server/src/updates.ts").Release[]>;
  openRelease(version: string): Promise<void>;
}

export interface RepositoryAPI {
  previewTemplates(): Promise<Preview>;
  applyTemplates(input: Selection): Promise<Applied>;
  selectRepository(): Promise<string | null>;
  cancelScan(): Promise<boolean>;
  scanProgress(): Promise<number | null>;
  scan(options: { saveHistory: boolean; useConfig: boolean }): Promise<{ report: Report; id?: number }>;
  history(): Promise<{ enabled: boolean; items: Snapshot[] }>;
  deleteScan(id: number): Promise<void>;
  clearHistory(): Promise<void>;
  snapshot(id: number): Promise<Report>;
  exportReport(format: "json" | "markdown"): Promise<boolean>;
}

declare global {
  interface Window {
    readonly electronAPI?: ElectronAPI;
  }
}
