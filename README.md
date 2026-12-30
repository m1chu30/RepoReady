<p align="center"><img src="apps/dashboard/src/logo.svg" width="72" alt="RepoReady purple cube"></p>

# RepoReady

**Make every repository ready for its next contributor.** Find broken setup instructions, missing project files and gaps in CI before someone opens an issue. Run a read-only scan locally or check every pull request.

[![MIT](https://img.shields.io/badge/license-MIT-7366de)](LICENSE)
[![Windows x64 desktop beta 2](https://img.shields.io/badge/Windows_x64-desktop_beta_2-7366de)](https://github.com/m1chu30/RepoReady/releases/tag/desktop-v0.2.0-beta.2)
[![Linux x64 desktop beta 2 preview](https://img.shields.io/badge/Linux_x64-desktop_beta_2_preview-7366de)](https://github.com/m1chu30/RepoReady/releases/tag/desktop-linux-v0.2.0-beta.2)
[![CLI 0.2.0](https://img.shields.io/badge/CLI-0.2.0-357555)](https://github.com/m1chu30/RepoReady/releases/tag/v0.2.0)

**[Download Beta 2 for Windows x64](https://github.com/m1chu30/RepoReady/releases/tag/desktop-v0.2.0-beta.2)** · **[Download Beta 2 for Linux x64 (preview)](https://github.com/m1chu30/RepoReady/releases/tag/desktop-linux-v0.2.0-beta.2)** · [CLI and browser dashboard 0.2.0](https://github.com/m1chu30/RepoReady/releases/tag/v0.2.0) · [GitHub Action](#github-action) · [Build from source](#build-from-source)

*RepoReady dashboard · A real scan of the Orbit Notes demo project.*

![Development dashboard showing the Orbit Notes sample scan with readiness score, file hotspots, language breakdown and suggested fixes](docs/images/dashboard.png)

## Installation and first scan

| Interface | Published builds | First scan |
| --- | --- | --- |
| Desktop Beta 2 | Windows x64 | Install, open RepoReady, choose **Select Repository** and pick the project root. No extra runtime required. |
| Desktop Beta 2 (preview) | Linux x64 (AppImage or .deb) | Launch the AppImage or install the Debian package, then select your repository. No separate Node.js or CLI installation required. |
| CLI 0.2.0 | Windows x64, Linux x64, macOS arm64 | Extract the archive and run the executable with `scan .` from your project. |
| Local browser dashboard | Same archives as the CLI | Keep the adjacent `dashboard` folder. Install Node.js 24.12+, run `repoready dashboard` and open the printed local URL. |

### Windows desktop

The [beta installer](https://github.com/m1chu30/RepoReady/releases/download/desktop-v0.2.0-beta.2/RepoReady-Setup-0.2.0-beta.2-x64.exe) is **unsigned** and Windows may show an unknown publisher warning. Save the [published checksum](https://github.com/m1chu30/RepoReady/releases/download/desktop-v0.2.0-beta.2/RepoReady-Setup-0.2.0-beta.2-x64.exe.sha256) in the same folder. Run this in PowerShell there before installing.

```powershell
$file = ".\RepoReady-Setup-0.2.0-beta.2-x64.exe"
$expected = ((Get-Content "$file.sha256" -Raw).Trim() -split '\s+')[0]
if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $expected) { throw "Checksum mismatch" }
```

Stop if verification fails. The checksum checks file integrity and does not authenticate the publisher. The Beta 2 app displays version 0.2.0-beta.2.

### Linux desktop (x64 preview)

Choose the [AppImage](https://github.com/m1chu30/RepoReady/releases/download/desktop-linux-v0.2.0-beta.2/RepoReady-0.2.0-beta.2-linux-x64.AppImage) ([SHA-256](https://github.com/m1chu30/RepoReady/releases/download/desktop-linux-v0.2.0-beta.2/RepoReady-0.2.0-beta.2-linux-x64.AppImage.sha256)) or the [.deb package](https://github.com/m1chu30/RepoReady/releases/download/desktop-linux-v0.2.0-beta.2/RepoReady-0.2.0-beta.2-linux-x64.deb) ([SHA-256](https://github.com/m1chu30/RepoReady/releases/download/desktop-linux-v0.2.0-beta.2/RepoReady-0.2.0-beta.2-linux-x64.deb.sha256)). Save the matching checksum next to the download and run the relevant commands in that directory.

**AppImage**

```sh
sha256sum -c RepoReady-0.2.0-beta.2-linux-x64.AppImage.sha256 &&
chmod +x RepoReady-0.2.0-beta.2-linux-x64.AppImage &&
./RepoReady-0.2.0-beta.2-linux-x64.AppImage
```

**Debian package**

```sh
sha256sum -c RepoReady-0.2.0-beta.2-linux-x64.deb.sha256 &&
sudo apt install ./RepoReady-0.2.0-beta.2-linux-x64.deb
```

After installation, launch RepoReady as your normal user. Do not disable the application's sandbox.

Both packages were tested after extraction on Ubuntu 22.04 x64 in CI. Linux Mint, full Debian package installation, FUSE mounting and desktop launchers still need verification. See the [Linux release notes](https://github.com/m1chu30/RepoReady/releases/tag/desktop-linux-v0.2.0-beta.2) for details.

### CLI and local dashboard

Download the [archive for your platform](https://github.com/m1chu30/RepoReady/releases/tag/v0.2.0). Run the matching commands in your downloads folder, substituting your own project directory.

**Windows x64 · PowerShell**

```powershell
Expand-Archive .\repoready-v0.2.0-windows-x64.zip -DestinationPath .
Set-Location .\repoready-v0.2.0-windows-x64
.\repoready.exe scan "C:\Projects\Orbit Notes"
.\repoready.exe dashboard
```

**Linux x64 or macOS arm64 · shell**

```sh
archive=repoready-v0.2.0-linux-x64
# On Apple silicon, use this instead before extracting:
# archive=repoready-v0.2.0-macos-arm64
tar -xzf "$archive.tar.gz"
cd "$archive"
./repoready scan "$HOME/Projects/Orbit Notes"
./repoready dashboard
```

The last command is optional. In the browser, enter an absolute folder path and choose **Scan**. Stop the local server with Ctrl+C.

## Why RepoReady?

A green build can still leave a new contributor with a broken README link. RepoReady groups findings by severity, shows the affected path and suggests a fix. Use the dashboard to review changes between scans or export a report for your team.

*Development preview from a synthetic project.* The score summarizes enabled checks. It cannot certify security or code quality. Desktop Beta 2 includes update notifications, history deletion controls and a redesigned workspace. The published CLI 0.2.0 predates DOC010 and the full template diff preview.

### Local scan history

Reopen earlier reports to compare scores. In Desktop Beta 2, you can delete a single scan or clear all saved reports without changing the repository.

![Orbit Notes scan history showing previous scores and controls to delete one scan or clear all history](docs/images/history.png)

[Explore the scan rules](docs/reference.md#rules)

## Usage

With the executable on your PATH, run these from your repository root.

```sh
repoready scan .
repoready scan . --fail-on warning
repoready scan . --format markdown --output report.md
repoready init . --dry-run
repoready rules
```

Interactive text scans show entry counts, four categories, a score bar and
elapsed time. Set `NO_COLOR=1` to disable color. Use `--progress` to print
counts to stderr even when redirecting stdout or exporting JSON.

Use `--fail-on error`, `warning` or `info` to exit with code 1 when a finding
of that severity or higher exists. This is useful in CI.

Reports can be exported with `--format json`, `markdown` or `html`. Add
`--output <file>` to save one; existing files are never overwritten.

Only `init` without `--dry-run` writes missing templates. Review the preview first. See the [rule list, template diff, report comparison and local API guide](docs/reference.md).

## GitHub Action

The composite action builds only the analyzer from its own revision.
It requires Bash, Node.js, CMake 3.25+ and a C++20 compiler. Use this
workflow in another repository. For a fixed revision, replace the Action tag with the full commit SHA you reviewed.

```yaml
name: Repository quality
on: [pull_request]
permissions:
  contents: read
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: m1chu30/RepoReady@action-v0.2.0
        id: quality
        with:
          path: "."
          fail-on: warning
          use-config: "true"
```

RepoReady's own CI uses `uses: ./` after checkout to test the action from
the current pull request.

The action returns `score`, `findings` and `report` (an absolute JSON path).
Use `error` (default), `warning`, `info` or `none` for the threshold.
Use `use-config: "false"` to ignore configuration from the checked-out
project. Incomplete scans always fail the action.

## Configuration

Add a `.repoready` file to the repository root to disable rules:

```text
# one or more rule IDs, separated by commas
disable = DOC006, DOC007
```

Reports list the disabled rules. Use `--no-config` to ignore the file.
Run `repoready config <path>` to inspect available rules and disabled IDs.
CI detection looks for common commands and can miss wrappers or custom tasks.

In Desktop Beta 2 and current source builds, DOC010 checks literal `npm run <name>` instructions in README setup, build and usage sections against the root package scripts. The development branch also checks explicit `pnpm run`, `yarn run` and `bun run` commands without executing them. See [syntax and limits](docs/reference.md#checking-npm-setup-instructions).

## Privacy and safety

Scanning is read-only and never executes code from the scanned repository.
Symbolic links are not followed. The `.git`, `node_modules` and `.vs`
directories are skipped. The `build`, `out` and `dist` directories are only
searched for `.env` files.
To see whether a `.env` file is tracked, RepoReady reads `.git/index` and never
runs Git. Example templates such as `.env.example` are ignored.

RepoReady is not a vulnerability scanner.

Desktop and API history can store local paths and complete reports. Turn saving off in Settings for private projects. CLI scans do not enter history. In Desktop Beta 2, Settings also lets you disable periodic GitHub release checks. These requests contain no paths or scan data. Review reports before sharing them.

## Desktop scan controls

While a scan runs, the desktop app shows elapsed time and the entry counts
reported by the CLI. The total is unknown. Use **Cancel scan** to stop only
the current analyzer. **Retry scan** reuses the attempted folder and **Rescan**
checks the displayed repository again. Cancelled, timed-out, truncated and
unreadable scans leave the previous report and saved history intact.

## Creating missing files

In the desktop app or browser dashboard, scan a repository and open **Templates**.
Click a path to inspect the unified diff and check only the files you want.
**Review changes** shows the target directory and selected paths. Only **Apply**
creates files. RepoReady then lists created and skipped files and rescans the folder
using the current history and configuration preferences.

Previews expire after five minutes. Refresh if the repository or template plan
changes. Existing files are never replaced. A write failure can leave some of
the selected files in place, so check the refreshed preview before retrying.
Use a matching CLI build with the dashboard.

Run `repoready init <path> --dry-run` to list skipped templates and see
the full unified diff for each new file without writing anything. Remove `--dry-run`
to add missing contributing, security and conduct documents, two GitHub issue
templates and a pull request template. Existing files are preserved. Review
the generated text and add private contact addresses before committing.

## Development

### Scan with the extracted CLI

Open a terminal in the extracted CLI folder containing `repoready` or
`repoready.exe`. Replace the example path with an existing project directory.
Quote the entire path if it contains spaces. Unicode names work without renaming.

Linux and macOS:

```sh
./repoready scan "/path/to/my project"
```

Windows PowerShell:

```powershell
.\repoready.exe scan "C:\My Projects\demo"
```

Relative paths such as `"../my project"` start from the terminal's current
directory. Use `.` to scan that directory itself.

### Build from source

On Windows, the presets use Visual Studio 2026 with Desktop development
with C++ and CMake 4.2 or newer.

```powershell
cmake --preset windows
cmake --build --preset windows-debug
ctest --preset windows-debug
# Optional browser dashboard
npm ci
cmake --build --preset windows-debug --target repoready_dashboard
.\build\windows\apps\cli\Debug\repoready.exe dashboard
```

On Linux and macOS, use a C++20 compiler and CMake 3.25 or newer.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
ctest --test-dir build --output-on-failure
# Optional browser dashboard
npm ci
cmake --build build --target repoready_dashboard
./build/apps/cli/repoready dashboard
```

Run `npm test` and `npm run typecheck` after installing dependencies. For Electron, build the CLI first and run `npm run desktop`. See [Windows packaging](docs/windows-installer.md), [Linux packaging](docs/linux-desktop.md) and the [report and API contract](docs/report-contract.md).

## Roadmap and contributing

Follow [open issues](https://github.com/m1chu30/RepoReady/issues) for planned work. [Report a bug](https://github.com/m1chu30/RepoReady/issues/new) with your OS, version and reproduction steps. Remove sensitive paths and report details first. Read the [contribution guide](CONTRIBUTING.md) before opening a pull request and use the [security policy](SECURITY.md) for private disclosures.

## License

[MIT](LICENSE)
