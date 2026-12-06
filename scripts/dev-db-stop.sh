#!/usr/bin/env bash
set -euo pipefail

if [ -z "${PGDATA:-}" ]; then
  echo "PGDATA is not set — run this from inside 'nix develop'." >&2
  exit 1
fi

pg_ctl stop -m fast
