#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v bun >/dev/null 2>&1; then
  echo "Error: Bun is not installed. Install it via: curl -fsSL https://bun.sh/install | bash" >&2
  exit 1
fi

if [ ! -d "$ROOT_DIR/node_modules" ]; then
  bun install --frozen-lockfile
fi

exec bun run src/index.ts
