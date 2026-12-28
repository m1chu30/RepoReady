import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parts } from "../dashboard/src/version.ts";
export { isDesktopUpdate } from "../dashboard/src/version.ts";

export function desktopBuild() {
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "package.json"), "utf8"));
  if (typeof version !== "string" || !parts(version)) throw new Error("Invalid desktop version");
  const cmake = readFileSync(join(import.meta.dirname, "../../CMakeLists.txt"), "utf8");
  const engineVersion = /^project\(RepoReady\s+VERSION\s+(\d+\.\d+\.\d+)\s/m.exec(cmake)?.[1];
  if (!engineVersion) throw new Error("Missing CMake engine version");
  return { version, engineVersion, tag: "desktop-v" + version,
    name: "RepoReady-Setup-" + version + "-x64.exe" };
}
