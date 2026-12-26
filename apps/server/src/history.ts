import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseReport, type ScanReport } from "./engine.ts";

export const HISTORY_LIMIT = 50;
const MAX_REPORT_BYTES = 32 * 1024 * 1024;

export type History = ScanHistory | "off" | "unavailable";

export function openHistory(): History {
  const mode = process.env.REPOREADY_HISTORY ?? "local";
  if (mode === "off") return "off";
  try {
    if (mode === "memory") return new ScanHistory(":memory:");
    if (mode !== "local") throw new Error("Unknown history mode");
    const directory = process.platform === "win32"
      ? join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "RepoReady")
      : join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "repoready");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    return new ScanHistory(join(directory, "history.sqlite"));
  } catch {
    console.warn("History unavailable. Check REPOREADY_HISTORY and local storage permissions.");
    return "unavailable";
  }
}

export class ScanHistory {
  private readonly db: DatabaseSync;

  constructor(filename: string) {
    this.db = new DatabaseSync(filename, { timeout: 250 });
    try {
      // Prune in the same statement as the insert. Ordering by id also handles
      // multiple completions in one millisecond or a change to the system clock.
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS scans (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          path TEXT NOT NULL,
          scannedAt TEXT NOT NULL,
          score INTEGER NOT NULL,
          files INTEGER NOT NULL,
          findingCount INTEGER NOT NULL,
          truncated INTEGER NOT NULL,
          bytes INTEGER NOT NULL,
          report TEXT NOT NULL
        ) STRICT;
        CREATE TEMP TRIGGER retain_recent_scans AFTER INSERT ON main.scans
        BEGIN
          DELETE FROM scans WHERE id IN (
            SELECT id FROM (
              SELECT id, row_number() OVER (ORDER BY id DESC) AS position,
                     sum(bytes) OVER (ORDER BY id DESC) AS total
              FROM scans
            ) WHERE position > ${HISTORY_LIMIT} OR total > ${MAX_REPORT_BYTES}
          );
        END;
      `);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  save(path: string, report: ScanReport): number {
    const json = JSON.stringify(report);
    const bytes = Buffer.byteLength(json);
    if (bytes > MAX_REPORT_BYTES) throw new Error("Report exceeds history capacity");
    const result = this.db.prepare(`
      INSERT INTO scans (path, scannedAt, score, files, findingCount, truncated, bytes, report)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(path, new Date().toISOString(), report.score, report.files, report.findings.length,
      Number(report.truncated), bytes, json);
    return Number(result.lastInsertRowid);
  }

  list() {
    return this.db.prepare(`
      SELECT id, path, scannedAt, score, files, findingCount, truncated
      FROM scans ORDER BY id DESC
    `).all().map((row) => ({
      id: Number(row.id),
      path: String(row.path),
      scannedAt: String(row.scannedAt),
      score: Number(row.score),
      files: Number(row.files),
      findingCount: Number(row.findingCount),
      truncated: Boolean(row.truncated),
    }));
  }

  get(id: number): ScanReport | undefined {
    const row = this.db.prepare("SELECT report FROM scans WHERE id = ?").get(id);
    return row && parseReport(String(row.report));
  }

  remove(id: number): boolean {
    return this.db.prepare("DELETE FROM scans WHERE id = ?").run(id).changes === 1;
  }

  clear(): void {
    this.db.exec("DELETE FROM scans");
  }

  close(): void {
    this.db.close();
  }
}
