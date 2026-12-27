import type { Report } from "./api.ts";

export interface Snapshot {
  id: number;
  path: string;
  scannedAt: string;
  score: number;
  truncated: boolean;
}

export type Point = { label: string; score: number };

export function trend(history: Snapshot[], path: string, id: number | undefined, report: Report): Point[] {
  const prior = id === undefined ? [] : history.filter((s) => s.path === path && s.id <= id && !s.truncated);
  const points = prior
    .slice(0, 7)
    .reverse()
    .map((s) => ({
      label: new Date(s.scannedAt).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
      score: s.score,
    }));
  if (id === undefined && report.score !== undefined && !report.truncated)
    points.push({ label: "Current scan", score: report.score });
  return points;
}
