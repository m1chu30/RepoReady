"""Package and exercise the actual release files on the current runner."""
import hashlib
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
windows = sys.platform == "win32"
exe = "repoready.exe" if windows else "repoready"
system = {"win32": "windows", "linux": "linux", "darwin": "macos"}[sys.platform]
arch = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}[platform.machine().lower()]
binary = Path(sys.argv[1]).resolve(strict=True)
version = subprocess.check_output([binary, "version"], text=True).strip().split()[1]
name = f"repoready-v{version}-{system}-{arch}"
destination = root / "out" / "packages"
destination.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix="repoready ") as temp:
    stage = Path(temp).resolve() / name
    stage.mkdir()
    shutil.copy2(binary, stage / exe)
    for doc in ["README.md", "LICENSE"]:
        shutil.copy2(root / doc, stage)
    shutil.copytree(binary.parent / "dashboard", stage / "dashboard")
    archive = Path(shutil.make_archive(str(destination / name), "zip" if windows else "gztar", temp, name))
    check = Path(temp) / "unpacked"
    shutil.unpack_archive(archive, check)
    cli = check / name / exe
    subprocess.run([cli, "version"], check=True)
    subprocess.run([cli, "init", str(stage), "--dry-run"], check=True)
    subprocess.run(["node", str(root / "scripts/smoke-dashboard.mjs"), cli], check=True, timeout=60)
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
(destination / (archive.name + ".sha256")).write_text(f"{digest}  {archive.name}\n", encoding="ascii")
print(archive)
