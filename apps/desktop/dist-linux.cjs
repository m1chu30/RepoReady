const { build, Platform, Arch } = require("electron-builder");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createReadStream, existsSync, unlinkSync, writeFileSync } = require("node:fs");
const { dirname, join, resolve } = require("node:path");
const { desktopBuild } = require("./build-version.ts");
const { devDependencies } = require("./package.json");

async function pack() {
  if (process.platform !== "linux" || process.arch !== "x64") {
    throw new Error("Build on Linux with x64 Node.js.");
  }
  const { version, engineVersion } = desktopBuild();
  const root = resolve(__dirname, "../..");
  const output = join(root, "out/linux");
  const cli = join(root, "build/linux-dist/apps/cli/repoready");
  await build({
    projectDir: __dirname, publish: "never",
    targets: Platform.LINUX.createTarget(["AppImage", "deb"], Arch.x64),
    config: {
      appId: "com.m1chu30.repoready", productName: "RepoReady",
      directories: { output }, electronVersion: devDependencies.electron,
      electronDist: dirname(require("electron")), asar: true, npmRebuild: false,
      extraMetadata: { desktopName: "repoready-desktop.desktop", homepage: "https://github.com/m1chu30/RepoReady" },
      files: ["dist/apps/**/*.js", "dist/apps/**/*.cjs", "dist/ui/**/*"],
      extraResources: [
        { from: cli, to: "bin/repoready" },
        { from: join(root, "LICENSE"), to: "LICENSE-RepoReady.txt" },
      ],
      linux: {
        executableName: "repoready-desktop", category: "Development",
        icon: join(root, "apps/dashboard/src/logo.svg"), syncDesktopName: true,
        artifactName: "RepoReady-" + version + "-linux-x64.${ext}",
        maintainer: "m1chu30 <265763946+m1chu30@users.noreply.github.com>",
      },
      deb: { packageName: "repoready-desktop" },
      afterPack: async ({ appOutDir }) => {
        const demo = join(appOutDir, "resources/default_app.asar");
        if (existsSync(demo)) unlinkSync(demo);
        const file = join(appOutDir, "resources/bin/repoready");
        const report = JSON.parse(execFileSync(file, ["scan", join(root, "engine"), "--format", "json"],
          { encoding: "utf8", timeout: 60000 }));
        if (report.engineVersion !== engineVersion || !report.files) throw new Error("Wrong bundled CLI");
      },
    },
  });
  for (const ext of ["AppImage", "deb"]) {
    const name = "RepoReady-" + version + "-linux-x64." + ext;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(join(output, name))) hash.update(chunk);
    writeFileSync(join(output, name + ".sha256"), hash.digest("hex") + "  " + name + "\n");
  }
}

pack().catch(error => { console.error(error); process.exit(1); });
