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

export const sample: Report = {
  files: 128,
  directories: 24,
  score: 60,
  truncated: false,
  languages: { TypeScript: 58, CSS: 11, HTML: 4 },
  buildSystems: ["npm"],
  findings: [
    {
      ruleId: "SEC002",
      severity: "error",
      description: "Environment file is tracked by Git",
      path: ".env",
      resolution: "Remove the file from Git tracking and rotate any exposed secrets.",
      explanation: "Committed secrets stay in the repository history.",
    },
    {
      ruleId: "DOC008",
      severity: "warning",
      description: "README links to a missing file",
      path: "docs/setup.md",
      resolution: "Fix the link in README.md or add the missing setup guide.",
      explanation: "New contributors cannot follow the setup instructions.",
    },
    {
      ruleId: "DOC003",
      severity: "info",
      description: "CONTRIBUTING is missing",
      path: "CONTRIBUTING.md",
      resolution: "Add contribution guidelines for new developers.",
      explanation: "Explain how to set up the project and submit a pull request.",
    },
    {
      ruleId: "CI001",
      severity: "info",
      description: "No CI configuration found",
      path: ".github/workflows",
      resolution: "Add a workflow that builds and tests the project.",
      explanation: "Automated checks catch problems before merging.",
    },
  ],
};

export const sampleTrend = [25, 35, 45, 40, 60, 55, 60].map((score, i) => ({
  score,
  label: "Dec " + (17 + i),
}));
