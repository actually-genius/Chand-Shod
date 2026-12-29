#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Chand Shod? v2.0 Linux VPS Installer (Bun + systemd or PM2)"

if ! command -v bun >/dev/null 2>&1; then
  echo "Bun not found. Installing Bun..."
  curl -fsSL https://bun.sh/install | bash
  export BUN_INSTALL="$HOME/.bun"
  export PATH="$BUN_INSTALL/bin:$PATH"
fi

BUN_BIN="$(command -v bun)"
echo "Using Bun: $BUN_BIN ($($BUN_BIN -v))"

echo "Installing production dependencies..."
"$BUN_BIN" install --frozen-lockfile --production

mkdir -p "$ROOT_DIR/data"

if [ ! -f "$ROOT_DIR/.env" ]; then
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
  if command -v openssl >/dev/null 2>&1; then
    SECRET="$(openssl rand -hex 32)"
    sed -i.bak "s/^# AUTH_SECRET=.*/AUTH_SECRET=${SECRET}/" "$ROOT_DIR/.env" && rm -f "$ROOT_DIR/.env.bak"
  fi
  echo "Created $ROOT_DIR/.env. Set ADMIN_PASSWORD in .env before exposing publicly."
fi

echo ""
echo "Choose background process manager:"
echo "  1) systemd (recommended for Ubuntu/Debian/RHEL)"
echo "  2) PM2"
echo "  3) Skip service setup (run manually later)"
read -r -p "Select [1/2/3] (default 1): " CHOICE
CHOICE="${CHOICE:-1}"

if [ "$CHOICE" = "1" ]; then
  RUN_USER="${SUDO_USER:-$USER}"
  SERVICE_FILE="/etc/systemd/system/chand-shod.service"
  TMP_SERVICE="$(mktemp)"
  sed \
    -e "s|__USER__|${RUN_USER}|g" \
    -e "s|__WORKDIR__|${ROOT_DIR}|g" \
    -e "s|__BUN_BIN__|${BUN_BIN}|g" \
    "$ROOT_DIR/deploy/chand-shod.service" > "$TMP_SERVICE"

  sudo cp "$TMP_SERVICE" "$SERVICE_FILE"
  rm -f "$TMP_SERVICE"
  sudo systemctl daemon-reload
  sudo systemctl enable chand-shod.service
  sudo systemctl restart chand-shod.service
  sudo systemctl status chand-shod.service --no-pager
elif [ "$CHOICE" = "2" ]; then
  if ! command -v pm2 >/dev/null 2>&1; then
    echo "Installing PM2..."
    "$BUN_BIN" add -g pm2
  fi
  pm2 start "$ROOT_DIR/ecosystem.config.cjs"
  pm2 save
  echo "Run 'pm2 startup' to enable auto-start on system reboot."
else
  echo "Setup complete. Start manually with: bun start"
fi
