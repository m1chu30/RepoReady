# RepoReady

Make every repository ready for its next contributor.

RepoReady is a repository quality analyzer. It is in early development:
the C++20 engine, the command-line interface and a local browser dashboard
work today. A desktop application is planned.

## Installation

RepoReady is currently built from source and tested on Windows.

Requirements:

- Visual Studio 2026 with the "Desktop development with C++" workload
- CMake 4.2 or newer

```powershell
cmake --preset windows
cmake --build --preset windows-debug
ctest --preset windows-debug
```

## Usage

```powershell
.\build\windows\apps\cli\Debug\repoready.exe scan .
.\build\windows\apps\cli\Debug\repoready.exe scan . --format json
.\build\windows\apps\cli\Debug\repoready.exe rules
.\build\windows\apps\cli\Debug\repoready.exe version
```

Use `--fail-on error`, `warning` or `info` to exit with code 1 when a finding
of that severity or higher exists. This is useful in CI.

Reports can be exported with `--format json`, `markdown` or `html`. Add
`--output <file>` to save one; existing files are never overwritten.

## Creating missing files

Run `repoready init <path> --dry-run` to preview changes. Remove `--dry-run`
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
| CFG001 | Code repository without a root .gitignore   |
| CI001  | No CI configuration in a code repository     |
| CI002  | CI that does not appear to run tests         |
| CI003  | CMake project with no recognized CI build command |
| SEC001 | `.env` file, Git status unknown              |
| SEC002 | `.env` file tracked by Git                   |
| SEC003 | Local `.env` file that Git does not track    |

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
