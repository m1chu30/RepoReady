import { readFileSync } from "node:fs";
import { join } from "node:path";

// Supported desktop releases are stable or numbered betas, never CLI or Action tags.
function parts(version: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(version);
  if (!match) return;
  const values = match.slice(1).map(part => part === undefined ? Infinity : Number(part));
  if (match.slice(1).some((part, i) => part !== undefined &&
      (!Number.isSafeInteger(values[i]) || String(values[i]) !== part))) return;
  return values;
}

export function isDesktopUpdate(installed: string, tag: string, allowBeta = false) {
  if (!tag.startsWith("desktop-v")) return false;
  const next = parts(tag.slice("desktop-v".length));
  const current = parts(installed);
  if (!current || !next || (!allowBeta && Number.isFinite(next[3]))) return false;
  const index = next.findIndex((value, i) => value !== current[i]);
  return index !== -1 && next[index] > current[index];
}

export function desktopBuild() {
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "package.json"), "utf8"));
  if (typeof version !== "string" || !parts(version)) throw new Error("Invalid desktop version");
  const cmake = readFileSync(join(import.meta.dirname, "../../CMakeLists.txt"), "utf8");
  const engineVersion = /^project\(RepoReady\s+VERSION\s+(\d+\.\d+\.\d+)\s/m.exec(cmake)?.[1];
  if (!engineVersion) throw new Error("Missing CMake engine version");
  return { version, engineVersion, tag: "desktop-v" + version,
    name: "RepoReady-Setup-" + version + "-x64.exe" };
}
