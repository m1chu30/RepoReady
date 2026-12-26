# Contributing to RepoReady

Thank you for your interest. RepoReady is in early development.

## Setup

See the [build instructions](README.md#build-from-source) for Linux,
macOS and Windows. The following commands use the Visual Studio 2026 preset.

```powershell
cmake --preset windows
cmake --build --preset windows-debug
ctest --preset windows-debug
npm ci
$env:REPOREADY_CLI = (Resolve-Path .\build\windows\apps\cli\Debug\repoready.exe).Path
npm test
npm run typecheck
```

Set `REPOREADY_CLI` to an absolute path for the real engine tests.
Review [API compatibility](docs/report-contract.md) before changing any shared types.

## Release checklist

1. Review the CI run for the release commit on all three platforms.
2. Verify the archive checksums, extract the packages and check the CLI and dashboard.
3. Confirm the CMake version and the approved commit on `main`. Choose
   **Actions → Release → Run workflow** on `main` to build the packages,
   verify their SHA-256 files and create the corresponding version tag.
   The workflow never moves an existing tag. Alternatively, push a matching
   version tag directly to build from that revision.
4. Review the draft release notes and attachments before publishing.

## Submitting changes

1. Open an issue first for larger changes.
2. Create a branch and keep each pull request focused on one change.
3. Add or update tests and make sure all of them pass.
4. Write code, comments, documentation and UI text in English.

## Project principles

- Analysis logic lives only in `engine/`.
- Scanning is read-only and never executes code from a scanned repository.
- Keep dependencies minimal.
