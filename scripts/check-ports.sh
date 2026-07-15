#!/usr/bin/env sh
set -eu

for port in 1150 1151 1152 1153 1154; do
  if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    if ! docker compose ps --format json 2>/dev/null | grep -q "127.0.0.1:$port"; then
      echo "Port $port is already in use by another process. Stop it or change the 1150-series mapping before startup." >&2
      lsof -nP -iTCP:"$port" -sTCP:LISTEN >&2 || true
      exit 1
    fi
  fi
done

echo "Reserved ports 1150-1154 are available."
