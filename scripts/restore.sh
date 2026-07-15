#!/usr/bin/env bash
set -euo pipefail
input="${1:-}"
if [[ -z "$input" || ! -f "$input" ]]; then
  echo "Usage: npm run restore -- backups/career-agent-TIMESTAMP.dump" >&2
  exit 1
fi
if [[ "${2:-}" != "--confirm-overwrite" ]]; then
  echo "Restore replaces the local database. Add --confirm-overwrite." >&2
  exit 1
fi
docker compose exec -T postgres pg_restore -U northstar -d northstar --clean --if-exists < "$input"
echo "Local database restored from $input"
