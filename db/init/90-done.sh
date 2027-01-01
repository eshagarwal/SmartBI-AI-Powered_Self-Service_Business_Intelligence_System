#!/bin/bash
# Marks the volume as complete; olist-entrypoint.sh looks for this file on later starts.
set -euo pipefail
touch "$PGDATA/olist_loaded"
echo "Olist data loaded"
