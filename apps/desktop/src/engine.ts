import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { parseReport, type ScanReport } from "../../server/src/engine.ts";

export function resolveCli(root: string, resources: string, packaged: boolean, override?: string) {
  const name = process.platform === "win32" ? "repoready.exe" : "repoready";
  const candidates = packaged ? [join(resources, "bin", name)] : override ? [override] :
    ["windows/apps/cli/Release", "windows/apps/cli/Debug", "ninja/apps/cli", "apps/cli/Release",
      "apps/cli/Debug", "apps/cli"].map(dir => join(root, "build", dir, name));
  const file = candidates.find(path => isAbsolute(path) && existsSync(path));
  if (!file) throw new Error(packaged ? "RepoReady CLI missing from resources/bin." :
    "Build the RepoReady CLI first or set REPOREADY_CLI to the absolute executable path.");
  return file;
}

export function scan(executable: string, folder: string, useConfig: boolean, signal: AbortSignal) {
  return new Promise<ScanReport>((resolve, reject) => {
    const args = ["scan", folder, "--format", "json"];
    if (!useConfig) args.push("--no-config");
    const child = spawn(executable, args, {
      shell: false, windowsHide: true, signal, stdio: ["ignore", "pipe", "pipe"],
    });
    let failure = "";
    const stop = (message: string) => {
      failure ||= message;
      child.kill();
    };
    const timer = setTimeout(() => stop("Scan timed out after 60 seconds."), 60_000);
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
      stderr += chunk.slice(0, 2048 - stderr.length);
    });
    child.on("error", () => {
      clearTimeout(timer);
      reject(new Error(signal.aborted ? "Scan cancelled." : "Could not start the RepoReady CLI."));
    });
    child.once("close", code => {
      clearTimeout(timer);
      if (failure || code !== 0) {
        reject(new Error(failure || stderr.trim() || "Repository scan failed."));
        return;
      }
      try {
        resolve(parseReport(Buffer.concat(data).toString("utf8")));
      } catch {
        reject(new Error("The CLI returned an invalid or unsupported JSON report."));
      }
    });
  });
}
