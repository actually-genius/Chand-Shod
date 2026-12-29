param(
  [switch]$Yes
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

function Confirm-Action($Message) {
  if ($Yes) { return $true }
  $ans = Read-Host "$Message [y/N]"
  return ($ans -match "^[Yy]$")
}

$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupDir = Join-Path $RootDir "backups\v1-pre-upgrade-$Stamp"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $RootDir "data") | Out-Null

Write-Host "Step 1: Backing up existing v1.0 data files into $BackupDir"
foreach ($f in @("auth.json", "config.json", "latest-rates.json")) {
  $src = Join-Path $RootDir "data\$f"
  if (Test-Path $src) {
    Copy-Item -Path $src -Destination (Join-Path $BackupDir $f) -Force
    Write-Host "  Backed up data\$f"
  }
}

# Stop legacy Windows standalone chand-shod.exe processes
$exeProcs = Get-Process -Name "chand-shod" -ErrorAction SilentlyContinue
if ($exeProcs) {
  Write-Host "Found running legacy chand-shod.exe process(es)."
  if (Confirm-Action "Stop legacy chand-shod.exe process(es)?") {
    $exeProcs | Stop-Process -Force
    Write-Host "  Stopped legacy chand-shod.exe"
  }
}

# Stop legacy PM2 tgju-scraper if present
if (Get-Command pm2 -ErrorAction SilentlyContinue) {
  $pm2List = pm2 list 2>$null | Out-String
  if ($pm2List -match "tgju-scraper") {
    Write-Host "Found legacy PM2 process: tgju-scraper"
    if (Confirm-Action "Stop and delete legacy PM2 process 'tgju-scraper'?") {
      pm2 stop tgju-scraper
      pm2 delete tgju-scraper
      pm2 save --force
    }
  }
}

# Check port 1718 listener
$conn = Get-NetTCPConnection -LocalPort 1718 -State Listen -ErrorAction SilentlyContinue
if ($conn) {
  foreach ($c in $conn) {
    $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    Write-Host "Process listening on port 1718: $($p.ProcessName) (PID $($c.OwningProcess))"
    if (Confirm-Action "Stop PID $($c.OwningProcess)?") {
      Stop-Process -Id $c.OwningProcess -Force
    }
  }
}

# Extract and remove legacy Docker containers if present
if (Get-Command docker -ErrorAction SilentlyContinue) {
  foreach ($cname in @("chandshod", "chandshod-app")) {
    $exists = docker ps -a --format "{{.Names}}" | Where-Object { $_ -eq $cname }
    if ($exists) {
      Write-Host "Found legacy Docker container: $cname"
      docker cp "${cname}:/app/data/auth.json" (Join-Path $BackupDir "${cname}-auth.json") 2>$null
      docker cp "${cname}:/app/data/config.json" (Join-Path $BackupDir "${cname}-config.json") 2>$null
      if (-not (Test-Path (Join-Path $RootDir "data\auth.json")) -and (Test-Path (Join-Path $BackupDir "${cname}-auth.json"))) {
        Copy-Item (Join-Path $BackupDir "${cname}-auth.json") (Join-Path $RootDir "data\auth.json")
      }
      if (Confirm-Action "Stop and remove legacy Docker container '$cname'?") {
        docker stop $cname
        docker rm $cname
      }
    }
  }
}

Write-Host ""
Write-Host "Decommission complete. Backup saved to: $BackupDir"
Write-Host "Run .\scripts\start.ps1 or docker compose up -d --build to start v2.0 with automatic key migration."
