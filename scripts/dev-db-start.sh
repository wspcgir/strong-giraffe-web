#!/usr/bin/env bash
# Starts the local dev Postgres, listening only on a project-local unix socket.
set -euo pipefail

if [ -z "${PGDATA:-}" ]; then
  echo "PGDATA is not set — run this from inside 'nix develop'." >&2
  exit 1
fi

pg_ctl start -l "$PGDATA/server.log" -o "-k $PGHOST -h ''"
