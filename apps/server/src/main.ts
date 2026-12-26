import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { createScan, createTools } from "./engine.ts";
import { openHistory } from "./history.ts";
import { loadWeb } from "./web.ts";

const executable =
  process.argv[2] ??
  process.env.REPOREADY_CLI ??
  fileURLToPath(new URL("../../../build/windows/apps/cli/Debug/repoready.exe", import.meta.url));

if (!existsSync(executable)) {
  console.error(`RepoReady CLI not found: ${executable}\nBuild the C++ project first.`);
  process.exit(1);
}

const port = Number(process.env.PORT ?? 4317);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid PORT");
const web = process.argv[2] ? loadWeb(fileURLToPath(new URL("./web", import.meta.url))) : undefined;
const history = openHistory();
const server = createApp(createScan(executable), history, createTools(executable), web);
server.once("error", () => {
  console.error("Could not listen on the local port. Set PORT to another available port.");
  process.exitCode = 1;
});
server.once("close", () => {
  if (typeof history !== "string") history.close();
});
server.listen(port, "127.0.0.1", () => {
  if (process.env.REPOREADY_EXIT_ON_EOF === "1") {
    process.stdin.once("end", () => server.close());
    process.stdin.resume();
  }
  const address = server.address();
  if (address && typeof address !== "string") {
    console.log(`RepoReady ${web ? "dashboard" : "API"} listening on http://127.0.0.1:${address.port}`);
  }
  if (typeof history !== "string") console.log("Scan history enabled. Set REPOREADY_HISTORY=off to disable.");
});
