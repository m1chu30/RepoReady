import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

function main() {
  const { RR_DIR, RR_PATH, RR_FAIL, RR_CONFIG, GITHUB_WORKSPACE, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  if (!["none", "info", "warning", "error"].includes(RR_FAIL) || !["true", "false"].includes(RR_CONFIG)) {
    throw new Error("Invalid fail-on or use-config value");
  }
  if (!RR_PATH || isAbsolute(RR_PATH)) throw new Error("Expected a workspace-relative path");
  const base = realpathSync(GITHUB_WORKSPACE);
  const target = resolve(base, RR_PATH);
  for (const dir of [target, realpathSync(target)]) {
    const rel = relative(base, dir);
    if (rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw new Error("Path outside workspace");
  }
  const exe = process.platform === "win32" ? "repoready.exe" : "repoready";
  const binary = [join(RR_DIR, "apps/cli/Release", exe), join(RR_DIR, "apps/cli", exe)].find(existsSync);
  if (!binary) throw new Error("RepoReady executable missing");
  const report = join(RR_DIR, "report.json");
  const args = ["scan", target, "--format", "json", "--output", report];
  if (RR_FAIL !== "none") args.push("--fail-on", RR_FAIL);
  if (RR_CONFIG === "false") args.push("--no-config");
  const { status } = spawnSync(binary, args, { stdio: "inherit", timeout: 120000 });
  if (status !== 0 && status !== 1) throw new Error("Scan failed");
  const data = JSON.parse(readFileSync(report, "utf8"));
  appendFileSync(GITHUB_OUTPUT, `score=${data.score}\nfindings=${data.findings.length}\nreport=${report}\n`);
  const summary = `RepoReady: ${data.score}/100 · ${data.files} files · ${data.findings.length} findings`;
  console.log(summary);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, "### " + summary + "\n");
  if (data.truncated || data.unreadableEntries) throw new Error("Incomplete scan");
  process.exitCode = status;
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
