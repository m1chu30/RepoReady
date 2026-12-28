# Linux x64 desktop beta candidate

The CI target is Ubuntu 22.04 x64. Linux Mint compatibility is pending a clean
desktop test. These are review artifacts. No published release is replaced.

Build on Linux x64 with Node 26, npm, CMake 3.25+, a C++20 compiler and
standard Electron build tools. Run `npm ci` and `npm run dist:linux`.
The AppImage and Debian package in `out/linux` each have an adjacent SHA-256
file. Both contain Electron, the dashboard and the native CLI. Runtime use
does not require a separate Node.js or system RepoReady installation.

CI extracts each package, checks its architecture and engine, and runs its
desktop executable under Xvfb as an ordinary user. This does not test the
Debian install scripts, FUSE mounting or the desktop launcher.

## Before publishing

1. On a clean Linux Mint x64 VM record the exact Mint version and desktop.
   Download one package and its matching checksum into a fresh directory.
   Run `sha256sum -c *.sha256` there and stop on any mismatch.
2. For AppImage run `chmod +x ./RepoReady-*.AppImage` and launch the file as
   your normal user. If FUSE 2 is unavailable try `./RepoReady-*.AppImage --appimage-extract-and-run`.
   Use the Debian package if the system blocks sandbox initialization.
3. In a separate clean VM install with `sudo apt install ./RepoReady-*.deb`.
   Inspect dependencies with `dpkg-deb -f ./RepoReady-*.deb Depends`.
   Start RepoReady from the menu as a normal user. Never run the GUI as root
   or disable the Chromium sandbox.
4. Check Settings, cancel the picker, scan a folder named `Repo Łódź` offline,
   inspect a finding, export JSON and Markdown, rescan, restart and verify
   both history entries. Check the launcher and icon. Remove the Debian
   package with `sudo apt remove repoready-desktop` and verify history survives
   reinstall. Record outcomes before describing any distribution as supported.
5. After review and successful Mint tests, reserve a new unused
   `desktop-linux-v<version>` tag on the tested commit. Use a new pre-release
   with the verified files and checksums. Never move an existing tag.

## Draft release notes

Linux x64 desktop preview with local repository scanning, persisted history,
community template diffs and JSON/Markdown export. Choose the portable
AppImage or the Debian package. Verify SHA-256 before use. Include tested
Mint versions and any observed limitations in the reviewed release notes.
