# Run on a disposable Windows runner. This installs and uninstalls RepoReady.
param([Parameter(Mandatory)][string]$Directory)
$ErrorActionPreference = 'Stop'
$build = node -p "JSON.stringify(require('./apps/desktop/build-version.ts').desktopBuild())" | ConvertFrom-Json
if ($LASTEXITCODE -or !$build.name) { throw "Cannot determine desktop version" }

$setup = Get-Item -LiteralPath (Join-Path $Directory $build.name)
$hash = (Get-FileHash -LiteralPath $setup.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
$checksum = Get-Content -LiteralPath ($setup.FullName + '.sha256') -Raw
if ($checksum.TrimEnd([char[]]"`r`n") -cne "$hash  $($build.name)") { throw "Checksum or filename mismatch" }
if ($setup.VersionInfo.ProductVersion -cne $build.version -or $setup.VersionInfo.ProductName -cne 'RepoReady') {
  throw "Wrong installer metadata"
}
Write-Host "$($build.tag) Windows x64 SHA256 $hash"

function Assert-X64Executable([string]$File) {
  # NSIS itself may be 32-bit. Check the actual installed PE payloads.
  $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($File))
  try {
    if ($reader.ReadUInt16() -ne 0x5A4D) { throw "Invalid DOS header: $File" }
    $reader.BaseStream.Position = 0x3c
    $reader.BaseStream.Position = $reader.ReadUInt32()
    if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) {
      throw "Expected a Windows x64 binary: $File"
    }
  } finally { $reader.Dispose() }
}

$dest = Join-Path $env:RUNNER_TEMP 'Installed RepoReady'
$install = Start-Process -FilePath $setup.FullName -ArgumentList "/S /currentuser /D=$dest" -Wait -PassThru
if ($install.ExitCode) { throw "Installation failed" }
$app = Join-Path $dest 'RepoReady.exe'
$cli = Join-Path $dest 'resources/bin/repoready.exe'
Assert-X64Executable $app
Assert-X64Executable $cli
if ((Get-Item -LiteralPath $app).VersionInfo.FileVersion -cne $build.version) { throw "Wrong app file version" }
$node = (Get-Command node.exe).Source
$originalPath = $env:Path
try {
  $env:Path = "$env:SystemRoot\System32"
  $version = & $cli version
  if ($LASTEXITCODE -or "$version" -cne "RepoReady $($build.engineVersion)") { throw "Wrong bundled CLI: $version" }
  $report = & $cli scan "$PWD\engine" --format json | ConvertFrom-Json
  if ($LASTEXITCODE -or $report.schemaVersion -ne 1 -or $report.engineVersion -cne $build.engineVersion -or $report.files -lt 1) {
    throw "Invalid installed scan"
  }
} finally { $env:Path = $originalPath }
& $node scripts/check-installed.cjs $app
if ($LASTEXITCODE) { throw "Installed app smoke test failed" }
$remove = Get-Item "$dest\Uninstall*.exe"
$result = Start-Process -FilePath $remove.FullName -ArgumentList '/S /currentuser' -PassThru -Wait
if ($result.ExitCode -or (Test-Path $app)) { throw "Uninstall failed" }
Write-Host "Uninstall OK"
