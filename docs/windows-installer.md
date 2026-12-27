# Windows desktop installer

Build on Windows x64 with x64 Node.js 26, npm, CMake 3.25+ and Visual Studio with Desktop development with C++ and the Windows SDK. Use a standard PowerShell terminal with the Visual Studio CMake generator. The first build requires network access to npm and the Electron and NSIS distribution servers.

From the repository root, run

```powershell
npm.cmd ci
npm.cmd run dist
```

The build produces a self-contained offline installer in `out/windows/RepoReady-Setup-<version>-x64.exe`, an adjacent SHA-256 file and a `win-unpacked` directory. Only distribute the installer and checksum. The unpacked application needs its entire directory. This command does not publish a release.

The installer version comes from `apps/desktop/package.json`. Keep it in sync with the CMake engine version and dashboard. The build rejects mismatched engine versions. Keep the application ID stable across upgrades. The development CLI override is ignored by installed builds.

The Release CLI uses the static MSVC runtime. Electron Builder copies the executable and any adjacent DLLs into `resources/bin`, outside the ASAR. Use a clean build directory for release builds. The post-pack check runs an actual scan with a system-only PATH. The Windows installer workflow also installs the EXE on a temporary runner and checks the installed files and engine.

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
