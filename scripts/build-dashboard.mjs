import { cpSync, copyFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";

if (!process.argv[2]) throw new Error("Missing CLI output directory");
const target = resolve(process.argv[2], "dashboard");
mkdirSync(target, { recursive: true });
copyFileSync("apps/server/package.json", join(target, "package.json"));
cpSync("apps/server/src", join(target, "src"), { recursive: true });
await build({
  root: resolve("apps/dashboard"),
  build: { outDir: join(target, "src", "web"), emptyOutDir: false },
});
