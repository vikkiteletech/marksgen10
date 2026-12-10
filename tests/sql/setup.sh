#!/usr/bin/env bash
# Builds a scratch database "ch_test" from the project's own SQL files: 01..06, then 07 and 08 (08 twice, to prove idempotency).
set -euo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PSQL="psql -v ON_ERROR_STOP=1 -q -X"
su postgres -c "psql -q -X -c 'drop database if exists ch_test'" 
su postgres -c "psql -q -X -c 'create database ch_test'"
run() { su postgres -c "$PSQL -d ch_test -f '$1'" ; }
run "$DIR/tests/sql/stubs.sql"
for f in 01_fresh_install 03_whatsapp_channel_gate 04_ai_cache_and_planner_day 05_ai_assessment_analytics 06_written_answers_and_import 07_planner_8am_next_day; do echo "apply $f"; run "$DIR/supabase/$f.sql"; done
echo "apply 08 (first run)";  run "$DIR/supabase/08_v8_1_operational_day_and_security.sql"
echo "apply 08 (second run, idempotency)"; run "$DIR/supabase/08_v8_1_operational_day_and_security.sql"
echo "apply 09 (first run)";  run "$DIR/supabase/09_v8_2_analytics.sql"
echo "apply 09 (second run, idempotency)"; run "$DIR/supabase/09_v8_2_analytics.sql"
echo "apply 10 (first run)"; run "$DIR/supabase/10_v8_3_weakness_and_leaderboard.sql"
echo "apply 10 (second run, idempotency)"; run "$DIR/supabase/10_v8_3_weakness_and_leaderboard.sql"
echo "SCHEMA OK"
