# RepoReady

Make every repository ready for its next contributor.

RepoReady checks documentation, build workflows and repository hygiene.
The CLI, GitHub Action and local browser dashboard use the same C++20
engine. A desktop application is planned.

## Installation

For 0.2.0 builds, extract the archive for your system and keep the
`dashboard` folder next to the executable. The CLI works standalone.
For the browser dashboard, install Node.js 24.12 or newer, run
`./repoready dashboard` (`.\repoready.exe dashboard` on Windows), and open
the printed local URL. Stop the server with Ctrl+C.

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

## Usage

```powershell
.\build\windows\apps\cli\Debug\repoready.exe scan .
.\build\windows\apps\cli\Debug\repoready.exe scan . --format json
.\build\windows\apps\cli\Debug\repoready.exe rules
.\build\windows\apps\cli\Debug\repoready.exe version
```

Interactive text scans show entry counts, four categories, a score bar and
elapsed time. Set `NO_COLOR=1` to disable color. Use `--progress` to print
counts to stderr even when redirecting stdout or exporting JSON.

Use `--fail-on error`, `warning` or `info` to exit with code 1 when a finding
of that severity or higher exists. This is useful in CI.

Reports can be exported with `--format json`, `markdown` or `html`. Add
`--output <file>` to save one; existing files are never overwritten.

## Compare two scans

From a RepoReady source checkout with Node.js 24.12 or newer, save two
JSON reports for the same project outside the scanned directory. Use the
same engine version and disabled rules for both scans.

```powershell
$cli = ".\build\windows\apps\cli\Debug\repoready.exe"
& $cli scan C:\projects\my-app --format json --output before.json
# Make changes in my-app, then scan it again.
& $cli scan C:\projects\my-app --format json --output after.json
npm run compare -- before.json after.json --fail-on-new
```

The comparison shows the score difference and groups findings by rule ID
and relative path. A new path counts as a new finding. A change to severity
or description appears under **Changed**. Reports do not identify the
repository, so check that both files belong to the same project.

By default, a successful comparison exits with 0. With `--fail-on-new`,
new findings or increases in severity return 1 even if the score stayed
the same. Invalid reports, duplicate finding keys, incomplete scans,
unreadable entries and incompatible settings return 2.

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

## Rules

| ID     | Checks for                                   |
|--------|----------------------------------------------|
| DOC001 | Missing README                               |
| DOC002 | Missing LICENSE                              |
| DOC003 | Missing CONTRIBUTING (root, .github or docs) |
| DOC004 | Missing SECURITY (root, .github or docs)     |
| DOC005 | README without an installation section       |
| DOC006 | README without a usage section               |
| DOC007 | Missing CODE_OF_CONDUCT (root, .github, docs) |
| DOC008 | README links to missing local files         |
| DOC009 | Empty markup README                         |
| DOC010 | README instructions reference missing npm scripts |
| CFG001 | Code repository without a root .gitignore   |
| CI001  | No CI configuration in a code repository     |
| CI002  | CI that does not appear to run tests         |
| CI003  | CMake project with no recognized CI build command |
| SEC001 | `.env` file, Git status unknown              |
| SEC002 | `.env` file tracked by Git                   |
| SEC003 | Local `.env` file that Git does not track    |

### Checking npm setup instructions

`DOC010` compares literal `npm run <name>` commands in setup, build and
usage sections of the root Markdown README with the root `package.json`.
It checks standalone commands, inline code and common shell fences.
For example, if the README says `npm run serve` and the script was renamed
to `dev`, the warning includes `serve` and the README line number. Update
the instructions or restore the script. No commands are executed.

The check skips workspaces, multiple manifests, directory changes, malformed
or missing manifests, incomplete scans and files over 256 KiB. It does not
interpret shell variables, chains or npm options such as `--prefix`.
Only the first occurrence of each missing name is listed, up to 32 names.
Use `disable = DOC010` in `.repoready` to turn the check off.

## Safety

Scanning is read-only and never executes code from the scanned repository.
Symbolic links are not followed. The `.git`, `node_modules` and `.vs`
directories are skipped. The `build`, `out` and `dist` directories are only
searched for `.env` files.
To see whether a `.env` file is tracked, RepoReady reads `.git/index` and never
runs Git. Example templates such as `.env.example` are ignored.

RepoReady is not a vulnerability scanner.

## Configuration

Add a `.repoready` file to the repository root to disable rules:

```text
# one or more rule IDs, separated by commas
disable = DOC006, DOC007
```

Reports list the disabled rules. Use `--no-config` to ignore the file.
Run `repoready config <path>` to inspect available rules and disabled IDs.
CI detection looks for common commands and can miss wrappers or custom tasks.

## GitHub Action

The composite action builds only the analyzer from its own revision.
It requires Bash, Node.js, CMake 3.25+ and a C++20 compiler. Use this
workflow in another repository that has access to RepoReady. While
RepoReady is private, enable Actions sharing for eligible repositories
before using the example. For a fixed revision, replace `v0.2.0` with
the full commit SHA you reviewed.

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
      - uses: m1chu30/RepoReady@v0.2.0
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

## Local API and scan history

After building the CLI, install Node.js 24.12 or newer and run these commands
from the project root:

```powershell
npm ci
npm start
```

The API listens on `127.0.0.1:4317`. By default it uses the Windows Debug
executable. Set `REPOREADY_CLI` to use another build. Run `npm run dashboard`
in a second terminal to start the browser dashboard.

Successful API scans save the repository path, timestamp and JSON report
locally. These can contain private folder and file names. CLI scans do not
enter history. The API keeps the most recent 50 reports within a 32 MiB
report budget. On Windows the database is `%LOCALAPPDATA%\RepoReady\history.sqlite`.
Other systems use `$XDG_STATE_HOME/repoready/history.sqlite` or
`~/.local/state/repoready/history.sqlite`.

Before starting the API, set `$env:REPOREADY_HISTORY = "memory"` to keep
only the current session, or `"off"` to skip storage. The default is
`"local"`. Changing modes leaves previously saved reports untouched.
To view history while the server is running:

```powershell
(Invoke-RestMethod http://127.0.0.1:4317/api/history).items
```

See the [API contract](docs/report-contract.md) for per-scan opt-out,
JSON downloads and deletion.

## License

[MIT](LICENSE)
