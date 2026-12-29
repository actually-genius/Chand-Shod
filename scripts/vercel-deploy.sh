#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v vercel >/dev/null 2>&1; then
  echo "Vercel CLI not found. Installing globally with bun..."
  if command -v bun >/dev/null 2>&1; then
    bun add -g vercel
  else
    npm install -g vercel
  fi
fi

echo "=========================================="
echo "Chand Shod? v2.0 Vercel Free Tier Deployer"
echo "=========================================="
echo ""
echo "Choose persistence mode for Vercel Free (Hobby) Tier:"
echo "  1) Stateful Free Tier with Upstash Redis (recommended: dynamic WebUI API keys & toggles)"
echo "  2) Zero-DB Stateless Env Mode (fastest: API keys & password managed via Vercel env vars)"
read -r -p "Select [1/2] (default 1): " MODE
MODE="${MODE:-1}"

echo "Linking project to Vercel..."
vercel link

if [ "$MODE" = "1" ]; then
  echo "Installing free Upstash Redis from Vercel Marketplace..."
  vercel install upstash || echo "Note: If Upstash is already linked or needs browser confirmation, finish in dashboard."
fi

if command -v openssl >/dev/null 2>&1; then
  GENERATED_SECRET="$(openssl rand -hex 32)"
else
  GENERATED_SECRET="$(date +%s)-chandshod-secret"
fi

echo ""
read -r -s -p "Enter ADMIN_PASSWORD for WebUI (leave empty to skip): " ADMIN_PASS
echo ""
if [ -n "$ADMIN_PASS" ]; then
  printf "%s" "$ADMIN_PASS" | vercel env add ADMIN_PASSWORD production --force || true
fi

printf "%s" "$GENERATED_SECRET" | vercel env add AUTH_SECRET production --force || true

if [ "$MODE" = "2" ]; then
  read -r -p "Enter comma-separated static API_KEYS (e.g. csk_mysecretkey123456, leave empty to auto-generate one): " STATIC_KEYS
  if [ -z "$STATIC_KEYS" ] && command -v openssl >/dev/null 2>&1; then
    STATIC_KEYS="csk_$(openssl rand -hex 24)"
    echo "Generated static API key (SAVE THIS NOW): $STATIC_KEYS"
  fi
  if [ -n "$STATIC_KEYS" ]; then
    printf "%s" "$STATIC_KEYS" | vercel env add API_KEYS production --force || true
  fi
fi

echo "Deploying Chand Shod? to Vercel Production..."
vercel deploy --prod
