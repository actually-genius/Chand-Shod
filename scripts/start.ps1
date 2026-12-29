$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  Write-Error "Bun is not installed. Install it via: powershell -c `"irm bun.sh/install.ps1 | iex`""
  exit 1
}

if (-not (Test-Path (Join-Path $RootDir "node_modules"))) {
  bun install --frozen-lockfile
}

bun run src/index.ts
