#!/bin/bash
# Checks the settings before the official PostgreSQL entrypoint creates anything. Without this,
# a failed first start would leave a half-filled volume that the next start accepts as complete.
set -euo pipefail

fail() { echo "smartbi-olist-db: $*" >&2; exit 1; }

if [ "${1:-}" = postgres ]; then
  if [ -s "$PGDATA/PG_VERSION" ]; then
    [ -e "$PGDATA/olist_loaded" ] ||
      fail "the data volume is incomplete: an earlier first start did not finish. Delete the volume and start again."
  else
    [ -n "${SMARTBI_READER_PASSWORD:-}" ] ||
      fail "set SMARTBI_READER_PASSWORD, the password for the read-only role smartbi_reader."
    [ "${POSTGRES_USER:-postgres}" != smartbi_reader ] ||
      fail "POSTGRES_USER must not be smartbi_reader: that role is read-only."
  fi
fi

exec docker-entrypoint.sh "$@"
