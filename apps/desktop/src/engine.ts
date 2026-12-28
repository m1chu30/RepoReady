import { spawn } from "node:child_process";
import { statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { parseReport, type ScanReport } from "../../server/src/engine.ts";

export function resolveCli(root: string, resources: string, packaged: boolean, override?: string) {
  const name = process.platform === "win32" ? "repoready.exe" : "repoready";
  const candidates = packaged ? [join(resources, "bin", name)] : override ? [override] :
    ["windows/apps/cli/Release", "windows/apps/cli/Debug", "ninja/apps/cli", "apps/cli/Release",
      "apps/cli/Debug", "apps/cli"].map(dir => join(root, "build", dir, name));
  const file = candidates.find(path => isAbsolute(path) && statSync(path, { throwIfNoEntry: false })?.isFile());
  if (!file) throw new Error(packaged ? "RepoReady CLI missing from resources/bin. Reinstall RepoReady or check antivirus quarantine." :
    "Build the RepoReady CLI first or set REPOREADY_CLI to the absolute executable path.");
  return file;
}

export function scan(executable: string, folder: string, useConfig: boolean, signal: AbortSignal,
    progress?: (entries: number) => void, timeoutMs = 60_000) {
  if (signal.aborted) return Promise.reject(new Error("Scan cancelled."));
  return new Promise<ScanReport>((resolve, reject) => {
    const args = ["scan", folder, "--format", "json", "--progress"];
    if (!useConfig) args.push("--no-config");
    const child = spawn(executable, args, {
      cwd: dirname(executable), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    });
    let failure = "";
    const stop = (message: string) => {
      if (failure) return;
      failure = message;
      child.kill("SIGKILL");
    };
    const cancel = () => stop("Scan cancelled. Retry when ready.");
    signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => stop("Scan timed out. Retry or select a smaller folder."), timeoutMs);
    const data: Buffer[] = [];
    let bytes = 0;
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (failure) return;
      if (bytes > 10 * 1024 * 1024) stop("Scan output exceeded 10 MiB.");
      else data.push(chunk);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      // Progress records can span pipe chunks. Keep only a bounded tail.
      const text = stderr + chunk;
      const matches = text.matchAll(/Analyzing repository\.\.\. (\d+) entries/g);
      for (const match of matches) {
        if (!failure && match.index + match[0].length > stderr.length) progress?.(Number(match[1]));
      }
      stderr = text.slice(-2048);
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      const reason = error.code === "ENOENT" ? " The executable is missing. Check the installation." : "";
      failure ||= "Could not start the RepoReady CLI." + reason;
    });
    child.once("close", code => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (failure || code !== 0) {
        const detail = stderr.split("Error: ").at(-1)?.trim();
        const inaccessible = /not an accessible directory|cannot be read|Directory not found/i.test(stderr);
        reject(new Error(failure || (inaccessible
          ? "Cannot access this folder. Check its location and permissions, then retry."
          : "Analyzer failed. " + (stderr.includes("Error: ") ? detail : "Retry or check the installation."))));
        return;
      }
      try {
        resolve(parseReport(Buffer.concat(data).toString("utf8")));
      } catch {
        reject(new Error("Invalid analyzer report. Check the CLI version and retry."));
      }
    });
  });
}
