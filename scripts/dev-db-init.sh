#!/usr/bin/env bash
# First-time setup of the local dev Postgres cluster. Run once inside `nix develop`.
set -euo pipefail

if [ -z "${PGDATA:-}" ]; then
  echo "PGDATA is not set — run this from inside 'nix develop'." >&2
  exit 1
fi

if [ -d "$PGDATA" ]; then
  echo "PGDATA already exists at $PGDATA — nothing to do." >&2
  exit 0
fi

mkdir -p "$PGHOST"
initdb --no-locale --encoding=UTF8 --username="$(whoami)"

"$(dirname "$0")/dev-db-start.sh"
trap '"$(dirname "$0")/dev-db-stop.sh"' EXIT

createdb strong_giraffe_dev
echo "Created database 'strong_giraffe_dev' at $DATABASE_URL"
