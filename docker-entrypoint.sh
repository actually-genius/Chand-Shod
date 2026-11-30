#!/bin/sh
set -e

DATA_DIR="${DATA_DIR:-/app/data}"
mkdir -p "$DATA_DIR"

# Ensure mounted volume or host bind-mount is writable by the non-root node user
if ! su-exec node test -w "$DATA_DIR" 2>/dev/null || \
   { [ -f "$DATA_DIR/auth.json" ] && ! su-exec node test -w "$DATA_DIR/auth.json" 2>/dev/null; } || \
   { [ -f "$DATA_DIR/config.json" ] && ! su-exec node test -w "$DATA_DIR/config.json" 2>/dev/null; }; then
  chown -R node:node "$DATA_DIR"
fi

exec su-exec node "$@"
