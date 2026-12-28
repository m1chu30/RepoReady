import type { Finding } from "./findings.ts";
import type { Snapshot } from "./overview.ts";

export async function historyList(): Promise<{ enabled: boolean; items: Snapshot[] }> {
  if (typeof window !== "undefined" && window.electronAPI) return window.electronAPI.history();
  const response = await fetch("/api/history", { cache: "no-store" });
  if (!response.ok) throw new Error("Scan history is unavailable.");
  return response.json();
}

export async function deleteHistory(id: number | "all"): Promise<void> {
  if (id !== "all" && (!Number.isSafeInteger(id) || id < 1)) throw new Error("Invalid scan ID.");
  const desktop = window.electronAPI;
  if (desktop) return id === "all" ? desktop.clearHistory() : desktop.deleteScan(id);
  const response = await fetch(id === "all" ? "/api/history" : "/api/history/" + id, { method: "DELETE" });
  if (!response.ok) throw new Error("Could not delete the saved scan history.");
}

export async function snapshot(id: number): Promise<Report> {
  if (typeof window !== "undefined" && window.electronAPI) return window.electronAPI.snapshot(id);
  const response = await fetch("/api/history/" + id);
  if (!response.ok) throw new Error("This saved report is no longer available.");
  return response.json();
}

export interface Report {
  score?: number;
  files: number;
  directories: number;
  truncated: boolean;
  languages: Record<string, number>;
  buildSystems: string[];
  findings: Finding[];
}

export async function scanRepository(
  path: string,
  send: typeof fetch = fetch,
  saved?: (id: number) => void,
  options: { saveHistory?: boolean; useConfig?: boolean } = {},
): Promise<Report> {
  if (typeof window !== "undefined" && window.electronAPI) {
    const { report, id } = await window.electronAPI.scan({
      saveHistory: options.saveHistory ?? true,
      useConfig: options.useConfig ?? true,
    });
    if (id !== undefined) saved?.(id);
    return report;
  }
  let response: Response;
  let body: unknown;
  try {
    response = await send("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...options, path }),
    });
    body = await response.json();
  } catch {
    throw new Error("Cannot reach the RepoReady API. Start it with: npm start");
  }
  if (!response.ok) {
    throw new Error((body as { error?: string }).error ?? "Scan failed");
  }
  const id = Number(response.headers.get("X-RepoReady-History-Id"));
  if (Number.isSafeInteger(id) && id > 0) saved?.(id);
  return body as Report;
}
