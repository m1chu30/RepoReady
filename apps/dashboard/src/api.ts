import type { Finding } from "./findings.ts";

export interface Report {
  score?: number;
  files: number;
  directories: number;
  truncated: boolean;
  languages: Record<string, number>;
  buildSystems: string[];
  findings: Finding[];
}

export async function scanRepository(path: string, send: typeof fetch = fetch): Promise<Report> {
  let response: Response;
  let body: unknown;
  try {
    response = await send("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
    body = await response.json();
  } catch {
    throw new Error("Cannot reach the RepoReady API. Start it with: npm start");
  }
  if (!response.ok) {
    throw new Error((body as { error?: string }).error ?? "Scan failed");
  }
  return body as Report;
}
