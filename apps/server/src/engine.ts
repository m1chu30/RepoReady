import { execFile } from "node:child_process";

export interface ScanReport {
  schemaVersion: 1;
  files: number;
  findings: unknown[];
  [key: string]: unknown;
}

export type Scan = (repositoryPath: string) => Promise<ScanReport>;

export function parseReport(text: string): ScanReport {
  const data: unknown = JSON.parse(text);
  if (typeof data === "object" && data !== null) {
    const report = data as Record<string, unknown>;
    if (report.schemaVersion === 1 && typeof report.files === "number" && Array.isArray(report.findings)) {
      return report as ScanReport;
    }
  }
  throw new Error("Unsupported report format");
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
