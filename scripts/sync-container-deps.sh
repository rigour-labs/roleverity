#!/bin/sh
set -eu

lock_hash="$(sha256sum package-lock.json | cut -d ' ' -f 1)"
stamp_file="node_modules/.package-lock.sha256"
installed_hash="$(cat "$stamp_file" 2>/dev/null || true)"

if [ "$lock_hash" != "$installed_hash" ]; then
  npm ci
  printf '%s' "$lock_hash" > "$stamp_file"
fi
