import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { createScan } from "./engine.ts";

const executable =
  process.env.REPOREADY_CLI ??
  fileURLToPath(new URL("../../../build/windows/apps/cli/Debug/repoready.exe", import.meta.url));

if (!existsSync(executable)) {
  console.error(`RepoReady CLI not found: ${executable}\nBuild the C++ project first.`);
  process.exit(1);
}

const port = Number(process.env.PORT ?? 4317);
createApp(createScan(executable)).listen(port, "127.0.0.1", () => {
  console.log(`RepoReady API listening on http://127.0.0.1:${port}`);
});
