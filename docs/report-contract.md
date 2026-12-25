# Report and API contract

Describes the behavior on `main`. Analysis logic lives only in `engine/`;
clients display results and never re-implement rules or scoring.

## Command line

`repoready scan <path> --format json` prints one JSON report to stdout.

| Exit code | Meaning                                                        |
|-----------|----------------------------------------------------------------|
| 0         | Scan completed, with or without findings                       |
| 1         | `--fail-on` was given and a finding reached that severity       |
| 2         | Invalid arguments or the scan failed (message is on stderr)    |

`--format markdown` and `html` produce reports for people; their layout is not
part of the contract. `--output <file>` writes to a new file instead of stdout.

## Report (schemaVersion 1)

| Field               | Type    | Notes                                            |
|---------------------|---------|--------------------------------------------------|
| `schemaVersion`     | number  | Always `1`                                       |
| `engineVersion`     | string  | Semantic version                                 |
| `files`             | number  | Files counted                                    |
| `directories`       | number  | Directories counted, excluding the root          |
| `skippedLinks`      | number  | Links and other special entries not followed     |
| `unreadableEntries` | number  | Entries that could not be read                   |
| `truncated`         | boolean | Entry limit reached, the report is incomplete    |
| `hasReadme`         | boolean | README found in the root                         |
| `hasLicense`        | boolean | LICENSE found in the root                        |
| `score`             | number  | 0-100; error -20, warning -10, info -5           |
| `languages`         | object  | Language name to file count                      |
| `buildSystems`      | array   | Sorted strings                                   |
| `findings`          | array   | See below                                        |
| `disabledRules`     | array   | Rule IDs disabled by `.repoready`, sorted        |

Each finding has these string fields: `ruleId`, `severity`, `description`,
`path`, `resolution`, `explanation`.

- `severity` is `error`, `warning` or `info`. Only `SEC002` uses `error`.
- `path` is relative to the repository root and uses `/`. For a missing file
  it is the suggested file name. For `DOC008` it is the missing link target.
- The pair (`ruleId`, `path`) identifies a finding. `SEC001` to `SEC003` are reported
  once per file. `SEC001` means the Git status could not be determined.
- When `truncated` is true, "missing file" findings may be wrong.

## Compatibility

- Non-breaking: new fields, new rules. Clients must ignore unknown fields.
- Breaking: removing or renaming a field, or changing its type or meaning.
  This requires a new `schemaVersion`.
- Every contract change is agreed between both developers first and updates
  this file and the tests in the same pull request.

## HTTP API

Base URL: `http://127.0.0.1:4317`. The port can be changed with `PORT` and
the CLI location with `REPOREADY_CLI`.

### GET /api/health

Returns `200` with `{"status":"ok"}`.

### POST /api/scan

Header: `Content-Type: application/json`. Body (at most 16 KiB):

```json
{ "path": "C:\\projects\\example" }
```

`path` must be an absolute local directory. A successful response is `200`
with the report above.

Errors have the form `{"error":"message"}`.

| Status | Cause                                                           |
|--------|-----------------------------------------------------------------|
| 400    | Invalid JSON, path not absolute, or network path                |
| 403    | `Host` is not `127.0.0.1` or `localhost`                        |
| 404    | Unknown route or method                                         |
| 413    | Body too large                                                  |
| 415    | Content type is not `application/json`                          |
| 422    | Scan failed (missing directory, timeout of 60 s, bad report)    |
| 500    | Unexpected server error                                         |

### Notes for clients

- The server sends no CORS headers. The dashboard uses the Vite `/api` proxy
  during development. A desktop app must call the API from the Electron main
  process, not directly from a `file://` page.
- Configuration and history endpoints do not exist yet.
