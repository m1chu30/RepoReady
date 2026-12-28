# Windows desktop installer

Build on Windows x64 with x64 Node.js 26, npm, CMake 3.25+ and Visual Studio with Desktop development with C++ and the Windows SDK. Use a standard PowerShell terminal with the Visual Studio CMake generator. The first build requires network access to npm and the Electron and NSIS distribution servers.

From the repository root, run

```powershell
npm.cmd ci
npm.cmd run dist
```

The build produces a self-contained offline installer in `out/windows/RepoReady-Setup-<version>-x64.exe`, an adjacent SHA-256 file and a `win-unpacked` directory. Only distribute the installer and checksum. The unpacked application needs its entire directory. This command does not publish a release.

## Desktop version and release

Set the desktop version once in `apps/desktop/package.json`. From the root,
`npm.cmd version 0.2.0-beta.2 -w apps/desktop --no-git-tag-version` is an example
for a new version. Commit the workspace manifest and lockfile together.
Use `MAJOR.MINOR.PATCH` or `MAJOR.MINOR.PATCH-beta.N`. The desktop header,
Settings → About RepoReady, packaged app and installer use the full version.
Windows also has numeric version fields where the fourth component is the
beta number or zero. Compare semantic versions, not numeric file fields.
The engine version comes from the root CMake project. The web dashboard
retains its own package version.

1. Run `node --test apps/desktop/test/version.test.ts` and review the PR checks.
   The comparator treats beta.2 as newer than beta.1 with beta updates enabled.
   It ignores CLI and Action tags. Network update notifications are tracked in #34.
2. On the approved main commit, run **Windows installer** from Actions.
   Use the SHA in its log to check out that exact commit in a clean checkout.
   In PowerShell, derive the tag and verify it is unused before pushing it.

```powershell
$build = node -p "JSON.stringify(require('./apps/desktop/build-version.ts').desktopBuild())" | ConvertFrom-Json
if ($LASTEXITCODE -or !$build.tag) { throw 'Invalid build' }
$tag = $build.tag
git ls-remote --exit-code origin "refs/tags/$tag"
if ($LASTEXITCODE -ne 2) { throw 'Tag exists or remote check failed' }
git tag $tag HEAD
if ($LASTEXITCODE) { throw 'Cannot create tag' }
git push origin "refs/tags/$tag"
if ($LASTEXITCODE) { throw 'Cannot push tag' }
```

3. Wait for the **Windows installer** run on that desktop tag. CI rejects
   mismatched tags, checks the exact installer name, checksum and Windows
   metadata, installs it on a disposable runner and verifies both x64 binaries.
   It checks the CLI and scan report against CMake, launches the installed UI,
   checks both versions, scans, exports, restarts, checks history and uninstalls.
   Only successful runs upload the installer. To retest a run, dispatch
   **Test installed desktop** on the same ref with that run ID.
4. Download only that run's `RepoReady-Windows-x64` artifact. Extract it into
   a fresh folder and perform the checklist below. Create a draft release for
   the existing `desktop-v<version>` tag and attach only the verified EXE and
   checksum. Mark betas as pre-releases. Never force-push tags, replace assets
   or reuse a CLI, Action or desktop tag. For a correction, increment the version.

Keep the application ID, product name and user data directory stable.
The installer retains user data on uninstall. The bundled CLI uses the
static MSVC runtime and lives in `resources/bin` outside the ASAR.
Installed builds ignore the development CLI override.

## Release checklist

1. Confirm the installer and the adjacent checksum belong to this build. Check the signature before distribution. Without a configured signing certificate, builds are unsigned and Windows may warn users.
2. Copy the EXE and checksum to a clean Windows 11 x64 VM or Windows Sandbox with no Node.js, npm, Visual Studio, Git or RepoReady installation. Disconnect networking after the transfer. Never disable security protections.
3. In PowerShell, from the folder containing the two files, run

```powershell
$exe = Get-Item .\RepoReady-Setup-*-x64.exe
$expected = (Get-Content ($exe.FullName + '.sha256') -Raw).Split(' ')[0]
if ((Get-FileHash $exe.FullName -Algorithm SHA256).Hash -ne $expected) { throw 'Checksum mismatch' }
Get-AuthenticodeSignature $exe.FullName | Select-Object Status, SignerCertificate
```

4. Install for the current user. Launch from the Start menu. Check the icon, desktop label and window buttons.
5. Create a folder named `Test repo Łódź` with a single README.md. Select it in RepoReady. Confirm the missing license finding. Add a LICENSE file and scan again. Check the score history and verify that the license finding disappears.
6. Export JSON and Markdown, open both in Notepad, then restart RepoReady and reopen the first report from History. Verify the app works offline without a server.
7. Uninstall through Windows Settings. Check that shortcuts and application files are gone. User history is retained by design. Discard the VM after testing.

If installation fails, check whether the downloaded installer matches the checksum and whether the security software quarantined a file. If scanning fails, check that `resources/bin/repoready.exe` exists beside the installed app's ASAR directory and run it with `version` from PowerShell. A successful command should print the bundled engine version.
