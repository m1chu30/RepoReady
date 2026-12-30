# RepoReady source reference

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

## Creating missing files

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
| DOC010 | README instructions reference commands without matching package scripts |
| CFG001 | Code repository without a root .gitignore   |
| CI001  | No CI configuration in a code repository     |
| CI002  | CI that does not appear to run tests         |
| CI003  | CMake project with no recognized CI build command |
| SEC001 | `.env` file, Git status unknown              |
| SEC002 | `.env` file tracked by Git                   |
| SEC003 | Local `.env` file that Git does not track    |

### Checking npm setup instructions

`DOC010` compares literal `npm run <name>`, `pnpm run <name>`,
`yarn run <name>` and `bun run <name>` commands in setup, build and
usage sections of the root Markdown README with the root `package.json`.
It checks standalone commands, inline code and common shell fences.
For example, if the README says `npm run serve` and the script was renamed
to `dev`, the warning includes `serve` and the README line number. Update
the instructions or restore the script. No commands are executed.

The check skips workspaces, multiple manifests, directory changes, malformed
or missing manifests, incomplete scans and files over 256 KiB. It does not
interpret shell variables, chains or package manager options such as `--prefix`.
Use explicit run commands, not shorthand like `yarn dev`. For pnpm, Yarn and
Bun, the check skips pnpm workspaces and names matching a declared dependency
(including the unscoped part). Bun targets containing dots are skipped as
possible files. A binary may have a different name from its package: the
warning means no matching script was found, not that execution will fail.
Only the first line per manager and missing script is listed, up to 32 commands.
Use `disable = DOC010` in `.repoready` to turn the check off.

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

See the [API contract](report-contract.md) for per-scan opt-out,
JSON downloads and deletion.
