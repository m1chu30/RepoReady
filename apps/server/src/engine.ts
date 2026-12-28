import { createTemplates } from "./templates.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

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

export type Scan = (repositoryPath: string, useConfig?: boolean) => Promise<ScanReport>;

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

const run = promisify(execFile);
export type Format = "json" | "html" | "markdown";

async function invoke(executable: string, args: string[]) {
  const { stdout } = await run(executable, args, {
    timeout: 60_000, maxBuffer: 10 * 1024 * 1024, windowsHide: true, encoding: "utf8",
  });
  return stdout;
}

export function createTools(executable: string) {
  return {
    templates: createTemplates(args => invoke(executable, args)),
    async config(path: string) {
      const data: unknown = JSON.parse(await invoke(executable, ["config", path]));
      if (!object(data) || !strings(data.disabledRules) || !Array.isArray(data.rules) ||
          !data.rules.every((r) => object(r) && typeof r.id === "string" &&
            typeof r.description === "string" && typeof r.severity === "string")) {
        throw new Error("Unsupported configuration");
      }
      return { rules: data.rules, disabledRules: data.disabledRules };
    },
    async export(path: string, format: Format, useConfig = true) {
      const args = ["scan", path, "--format", format];
      if (!useConfig) args.push("--no-config");
      return invoke(executable, args);
    },
  };
}

export function createScan(executable: string): Scan {
  const tools = createTools(executable);
  return async (path, useConfig) => parseReport(await tools.export(path, "json", useConfig));
}
