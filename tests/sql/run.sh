#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
"$D/setup.sh" >/dev/null 2>&1 && echo "schema applied (01-10, 08, 09 and 10 twice)"
su postgres -c "psql -X -q -d ch_test -f '$D/scenarios.sql'"
