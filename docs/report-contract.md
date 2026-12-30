# Report and API contract

Analysis logic lives only in `engine/`;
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
Progress messages go to stderr. `repoready config <path>` returns the same
configuration object as POST /api/config.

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
- `DOC010` uses the README path and groups unmatched npm, pnpm, Yarn and Bun run commands with
  their first line numbers in `description`. It counts as one warning per README.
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

`path` must be an absolute local directory. Optional `saveHistory` is a boolean
and defaults to `true`. Send `false` to skip storage for this scan. A successful
response is `200` with the unchanged report above. Failed scans are never saved.

- `X-RepoReady-History` is `saved`, `skipped`, `off` or `unavailable`. Storage
  failures do not turn a successful scan into an error.
- When saved, `X-RepoReady-History-Id` identifies this exact snapshot.

### GET /api/history

Returns the newest entries first. A summary contains the absolute local
path, UTC completion time and values from the original report. Multiple
scans of the same path have different IDs. Scores come from the engine.

```json
{
  "enabled": true,
  "items": [
    {
      "id": 7,
      "path": "C:\\projects\\example",
      "scannedAt": "2026-12-26T00:00:00.000Z",
      "score": 90,
      "files": 42,
      "findingCount": 1,
      "truncated": false
    }
  ]
}
```

With storage disabled the list returns `{"enabled":false,"items":[]}`.
If the store could not be opened, history routes return `503`.

### POST /api/config

Send the same absolute path as for a scan. The CLI reads only the configuration
and returns `rules` (id, severity, description) and `disabledRules`. The API does
not write into repositories. Send `"useConfig":false` on scan or export requests
to temporarily ignore the repository configuration. Invalid config returns 422.

### POST /api/export

Send a path and `format` (json, html or markdown). This runs a fresh scan with
the C++ engine and streams a download without saving a history entry.
Use the history endpoint to retrieve a previous result exactly.

### Saved reports

- `GET /api/history/<id>` returns the complete original v1 report without
  rescanning the directory. It works even if the directory no longer exists.
- `GET /api/history/<id>/export` downloads that JSON as `repoready-<id>.json`.
- `DELETE /api/history/<id>` removes one snapshot. `DELETE /api/history`
  clears the list. Both return `204` with no body. Neither modifies the
  scanned repository. Ask the user before clearing history.

IDs are positive decimal integers. Unknown or expired IDs return `404`.
History is local to the API process or user profile. The server retains up to
50 snapshots and up to 32 MiB of serialized reports, evicting the oldest first.
The byte limit does not include database overhead or reusable SQLite pages.

### Errors

Errors have the form `{"error":"message"}`.

| Status | Cause                                                           |
|--------|-----------------------------------------------------------------|
| 400    | Invalid JSON, path, scan options or export format               |
| 403    | `Host` is not `127.0.0.1` or `localhost`                        |
| 404    | Unknown route or method                                         |
| 413    | Body too large                                                  |
| 415    | Content type is not `application/json`                          |
| 422    | Scan failed (missing directory, timeout of 60 s, bad report)    |
| 500    | Unexpected server error                                         |
| 503    | History could not be opened                                     |

### Notes for clients

- The server sends no CORS headers. The dashboard uses the Vite `/api` proxy
  during development. A desktop app must call the API from the Electron main
  process, not directly from a `file://` page.

### Desktop update checks

POST `/api/updates` requires the header `X-RepoReady-Check` set to `auto` or
`manual`. Returns compatible published desktop releases (version, beta flag,
notes and official release URL), or 503 if unavailable. Only the public GitHub
releases list is requested. No local paths, reports or credentials are sent.
Automatic checks run on opening the UI and every six hours unless disabled.
Manual checks have a one-minute cooldown. No installers are downloaded.
