import { execFile } from "node:child_process";

interface Finding {
  ruleId: string;
  severity: "error" | "warning" | "info";
  description: string;
  path: string;
  resolution: string;
  explanation: string;
}

export interface ScanReport {
  schemaVersion: 1;
  engineVersion: string;
  files: number;
  directories: number;
  skippedLinks: number;
  unreadableEntries: number;
  truncated: boolean;
  hasReadme: boolean;
  hasLicense: boolean;
  score: number;
  languages: Record<string, number>;
  buildSystems: string[];
  disabledRules: string[];
  findings: Finding[];
  [key: string]: unknown;
}

export type Scan = (repositoryPath: string) => Promise<ScanReport>;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function finding(value: unknown): value is Finding {
  return object(value) &&
    (value.severity === "error" || value.severity === "warning" || value.severity === "info") &&
    ["ruleId", "description", "path", "resolution", "explanation"].every((key) => typeof value[key] === "string");
}

function isReport(value: unknown): value is ScanReport {
  return object(value) && value.schemaVersion === 1 && typeof value.engineVersion === "string" &&
    count(value.files) && count(value.directories) && count(value.skippedLinks) && count(value.unreadableEntries) &&
    typeof value.truncated === "boolean" && typeof value.hasReadme === "boolean" && typeof value.hasLicense === "boolean" &&
    count(value.score) && value.score <= 100 && object(value.languages) && Object.values(value.languages).every(count) &&
    strings(value.buildSystems) && strings(value.disabledRules) &&
    Array.isArray(value.findings) && value.findings.every(finding);
}

export function parseReport(text: string): ScanReport {
  const data: unknown = JSON.parse(text);
  if (!isReport(data)) throw new Error("Unsupported report format");
  return data;
}

export function createScan(executable: string): Scan {
  return (repositoryPath) =>
    new Promise((resolve, reject) => {
      // execFile does not use a shell, so the path is never interpreted as a command.
      execFile(
        executable,
        ["scan", repositoryPath, "--format", "json"],
        { timeout: 60_000, maxBuffer: 10 * 1024 * 1024, windowsHide: true },
        (error, stdout) => {
          if (error) {
            reject(error);
            return;
          }
          try {
            resolve(parseReport(stdout));
          } catch (parseError) {
            reject(parseError);
          }
        },
      );
    });
}
