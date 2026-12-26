import type { Finding } from "./findings.ts";
import type { Snapshot } from "./overview.ts";

export async function historyList(): Promise<{ enabled: boolean; items: Snapshot[] }> {
  const response = await fetch("/api/history", { cache: "no-store" });
  if (!response.ok) throw new Error("Scan history is unavailable.");
  return response.json();
}

export async function snapshot(id: number): Promise<Report> {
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
