#!/usr/bin/env bash
set -euo pipefail
mkdir -p backups
output="${1:-backups/career-agent-$(date +%Y%m%d-%H%M%S).dump}"
docker compose exec -T postgres pg_dump -U northstar -d northstar -Fc > "$output"
chmod 600 "$output"
echo "Backup written to $output"
