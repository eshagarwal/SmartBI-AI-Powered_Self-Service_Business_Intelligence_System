#!/bin/bash
# Loads each exported file and checks its row count against the manifest.
set -euo pipefail

run_psql() { psql -v ON_ERROR_STOP=1 --no-psqlrc -qAt -U "${POSTGRES_USER:-postgres}" -d "$POSTGRES_DB" "$@"; }

while IFS=$'\t' read -r table rows columns; do
  gunzip -c "/usr/share/olist/$table.copy.gz" | run_psql -c "COPY $table ($columns) FROM STDIN"
  loaded=$(run_psql -c "SELECT count(*) FROM $table" </dev/null)
  if [ "$loaded" != "$rows" ]; then
    echo "$table: loaded $loaded rows, expected $rows" >&2
    exit 1
  fi
  echo "$table: $loaded rows"
done < /usr/share/olist/manifest.tsv
