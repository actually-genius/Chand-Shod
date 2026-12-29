#!/usr/bin/env bash
set -euo pipefail

# Safely backs up legacy v1.0 auth/config data and decommissions running v1.0 Node/PM2/systemd/Docker instances.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

AUTO_YES="false"
if [ "${1:-}" = "--yes" ] || [ "${1:-}" = "-y" ]; then
  AUTO_YES="true"
fi

confirm() {
  local prompt="$1"
  if [ "$AUTO_YES" = "true" ]; then
    return 0
  fi
  read -r -p "$prompt [y/N]: " ans
  [[ "$ans" =~ ^[Yy]$ ]]
}

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$ROOT_DIR/backups/v1-pre-upgrade-${STAMP}"
mkdir -p "$BACKUP_DIR" "$ROOT_DIR/data"

echo "Step 1: Backing up existing v1.0 data files into $BACKUP_DIR"
for f in auth.json config.json latest-rates.json; do
  if [ -f "$ROOT_DIR/data/$f" ]; then
    cp -p "$ROOT_DIR/data/$f" "$BACKUP_DIR/$f"
    echo "  Backed up data/$f"
  fi
done

# Extract auth.json/config.json from unmounted legacy Docker containers before removing them.
if command -v docker >/dev/null 2>&1; then
  for cname in chandshod chandshod-app; do
    if docker ps -a --format '{{.Names}}' | grep -qx "$cname"; then
      echo "Found legacy Docker container: $cname"
      docker cp "${cname}:/app/data/auth.json" "$BACKUP_DIR/${cname}-auth.json" 2>/dev/null || true
      docker cp "${cname}:/app/data/config.json" "$BACKUP_DIR/${cname}-config.json" 2>/dev/null || true
      if [ ! -f "$ROOT_DIR/data/auth.json" ] && [ -f "$BACKUP_DIR/${cname}-auth.json" ]; then
        cp -p "$BACKUP_DIR/${cname}-auth.json" "$ROOT_DIR/data/auth.json"
        echo "  Staged extracted auth.json into ./data/auth.json for v2.0 auto-migration"
      fi
      if [ ! -f "$ROOT_DIR/data/config.json" ] && [ -f "$BACKUP_DIR/${cname}-config.json" ]; then
        cp -p "$BACKUP_DIR/${cname}-config.json" "$ROOT_DIR/data/config.json"
        echo "  Staged extracted config.json into ./data/config.json for v2.0 auto-migration"
      fi
      if confirm "Stop and remove legacy Docker container '$cname'?"; then
        docker stop "$cname" || true
        docker rm "$cname" || true
        echo "  Removed legacy container $cname"
      fi
    fi
  done
fi

# Decommission legacy PM2 daemon (tgju-scraper)
if command -v pm2 >/dev/null 2>&1; then
  if pm2 list | grep -q "tgju-scraper"; then
    echo "Found legacy PM2 process: tgju-scraper"
    if confirm "Stop and delete legacy PM2 process 'tgju-scraper'?"; then
      pm2 stop tgju-scraper || true
      pm2 delete tgju-scraper || true
      pm2 save --force || true
      echo "  Removed legacy PM2 process tgju-scraper"
    fi
  fi
fi

# Decommission legacy systemd unit (tgju-scraper.service)
if command -v systemctl >/dev/null 2>&1 && [ -f /etc/systemd/system/tgju-scraper.service ]; then
  echo "Found legacy systemd unit: /etc/systemd/system/tgju-scraper.service"
  if confirm "Stop, disable, and remove legacy systemd service 'tgju-scraper.service'?"; then
    sudo systemctl stop tgju-scraper.service || true
    sudo systemctl disable tgju-scraper.service || true
    sudo rm -f /etc/systemd/system/tgju-scraper.service
    sudo systemctl daemon-reload
    echo "  Removed legacy tgju-scraper.service"
  fi
fi

# Check for stray node server.js process listening on port 1718
if command -v lsof >/dev/null 2>&1; then
  PIDS="$(lsof -ti tcp:1718 2>/dev/null || true)"
  if [ -n "$PIDS" ]; then
    echo "Detected process(es) listening on port 1718: $PIDS"
    if confirm "Send SIGTERM to process(es) listening on port 1718?"; then
      kill $PIDS || true
      sleep 1
    fi
  fi
fi

echo ""
echo "Decommission complete."
echo "Backup directory: $BACKUP_DIR"
echo "Any legacy data/auth.json and data/config.json files in ./data will be auto-imported into SQLite (data/chand-shod.db) on v2.0 first startup."
