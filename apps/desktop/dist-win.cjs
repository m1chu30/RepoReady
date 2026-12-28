const { build, Platform, Arch } = require("electron-builder");
const { dirname, join, resolve } = require("node:path");
const { readFileSync, writeFileSync, existsSync, unlinkSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { desktopBuild } = require("./build-version.ts");
const { devDependencies } = require("./package.json");

const root = resolve(__dirname, "../..");
const output = join(root, "out", "windows");
const native = join(root, "build", "win-dist", "apps", "cli", "Release");
const icon = "assets/repoready.ico";

async function pack() {
  if (process.platform !== "win32" || process.arch !== "x64") {
    throw new Error("Run this target on Windows with x64 Node.js.");
  }
  const exe = join(native, "repoready.exe");
  if (!existsSync(exe)) throw new Error("Build the x64 Release CLI before packaging.");
  const { name, version, engineVersion } = desktopBuild();
  const config = {
    appId: "com.m1chu30.repoready",
    buildVersion: version,
    buildNumber: version.split("-beta.")[1] ?? "0",
    productName: "RepoReady",
    directories: { output },
    electronVersion: devDependencies.electron,
    electronDist: dirname(require("electron")),
    asar: true,
    npmRebuild: false,
    files: ["dist/apps/**/*.js", "dist/apps/**/*.cjs", "dist/ui/**/*"],
    extraResources: [
      { from: native, to: "bin", filter: ["repoready.exe", "*.dll"] },
      { from: join(root, "LICENSE"), to: "LICENSE-RepoReady.txt" },
    ],
    win: { icon, artifactName: name },
    nsis: {
      oneClick: false, perMachine: false, allowElevation: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true, createStartMenuShortcut: true,
      installerIcon: icon, uninstallerIcon: icon,
      runAfterFinish: false, deleteAppDataOnUninstall: false,
    },
    afterPack: async ({ appOutDir }) => {
      const demo = join(appOutDir, "resources", "default_app.asar");
      if (existsSync(demo)) unlinkSync(demo);
      const file = join(appOutDir, "resources", "bin", "repoready.exe");
      if (!existsSync(file)) throw new Error("Packaged engine missing.");
      const result = execFileSync(file, ["scan", join(root, "engine"), "--format", "json"], {
        cwd: appOutDir, env: { ...process.env, PATH: join(process.env.SystemRoot, "System32") },
        windowsHide: true, timeout: 60000, encoding: "utf8",
      });
      const { parseReport } = await import("./dist/apps/server/src/engine.js");
      const report = parseReport(result);
      if (report.engineVersion !== engineVersion || !report.files) throw new Error("Unexpected packaged scan.");
      console.log("Packaged CLI verified:", report.engineVersion, report.files, "files");
    },
  };
  await build({ projectDir: __dirname, targets: Platform.WINDOWS.createTarget(["nsis"], Arch.x64),
    config, publish: "never" });
  const file = join(output, name);
  const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
  writeFileSync(file + ".sha256", digest + "  " + name + "\n");
  console.log("Installer:", file, "\nSHA256:", digest);
}

pack().catch(error => { console.error(error); process.exit(1); });
