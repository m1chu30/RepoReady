# Contributing to RepoReady

Thank you for your interest. RepoReady is in early development.

## Setup

You need Windows, Visual Studio 2026 with the "Desktop development with C++"
workload, and CMake 4.2 or newer.

```powershell
cmake --preset windows
cmake --build --preset windows-debug
ctest --preset windows-debug
```

## Submitting changes

1. Open an issue first for larger changes.
2. Create a branch and keep each pull request focused on one change.
3. Add or update tests and make sure all of them pass.
4. Write code, comments, documentation and UI text in English.

## Project principles

- Analysis logic lives only in `engine/`.
- Scanning is read-only and never executes code from a scanned repository.
- Keep dependencies minimal.
