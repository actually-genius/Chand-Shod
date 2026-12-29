#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "Error: docker is not installed or not in PATH." >&2
    exit 1
  fi
  if ! docker compose version >/dev/null 2>&1; then
    echo "Error: docker compose plugin is required (Docker Compose v2)." >&2
    exit 1
  fi
}

ensure_env_and_data() {
  mkdir -p "$ROOT_DIR/data"
  if [ ! -f "$ROOT_DIR/.env" ]; then
    cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
    if command -v openssl >/dev/null 2>&1; then
      SECRET="$(openssl rand -hex 32)"
      if grep -q '^# AUTH_SECRET=' "$ROOT_DIR/.env"; then
        sed -i.bak "s/^# AUTH_SECRET=.*/AUTH_SECRET=${SECRET}/" "$ROOT_DIR/.env" && rm -f "$ROOT_DIR/.env.bak"
      else
        echo "AUTH_SECRET=${SECRET}" >> "$ROOT_DIR/.env"
      fi
    fi
    echo "Created .env from .env.example with a generated AUTH_SECRET."
    echo "Tip: Edit .env to set ADMIN_PASSWORD before exposing port 1718 publicly."
  fi
}

CMD="${1:-up}"
shift || true

require_docker

case "$CMD" in
  up)
    ensure_env_and_data
    docker compose up -d --build
    echo "Chand Shod? is running. Checking /api/health..."
    sleep 2
    docker compose ps
    ;;
  update)
    ensure_env_and_data
    git pull --ff-only || true
    docker compose up -d --build --force-recreate
    docker compose ps
    ;;
  down)
    docker compose down
    ;;
  logs)
    docker compose logs -f --tail=100
    ;;
  backup)
    mkdir -p "$ROOT_DIR/backups"
    OUT="/app/data/backup-tmp.json"
    STAMP="$(date +%Y%m%d-%H%M%S)"
    HOST_OUT="$ROOT_DIR/backups/chand-shod-backup-${STAMP}.json"
    docker compose exec -T chand-shod bun run cli backup export "$OUT"
    mv "$ROOT_DIR/data/backup-tmp.json" "$HOST_OUT"
    echo "Backup saved to: $HOST_OUT"
    ;;
  cli)
    docker compose exec chand-shod bun run cli "$@"
    ;;
  *)
    echo "Usage: ./scripts/docker-deploy.sh [up|update|down|logs|backup|cli <args...>]"
    exit 1
    ;;
esac
