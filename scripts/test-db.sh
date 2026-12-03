#!/usr/bin/env bash
# Runs every migration on a throwaway database, then the security tests.
# Needs a local Postgres. Point it elsewhere with PGHOST / PGPORT / PGUSER.
# Never point this at your real Supabase project.
set -euo pipefail
cd "$(dirname "$0")/.."

DB="zagency_security_test"
PSQL=(psql -X -q -t -v ON_ERROR_STOP=1)

"${PSQL[@]}" -d postgres -c "drop database if exists ${DB}" >/dev/null
"${PSQL[@]}" -d postgres -c "create database ${DB}" >/dev/null
"${PSQL[@]}" -d "${DB}" -f supabase/tests/supabase-stub.sql >/dev/null
for f in supabase/migrations/*.sql; do
  "${PSQL[@]}" -d "${DB}" -f "$f" >/dev/null
done
"${PSQL[@]}" -d "${DB}" -f supabase/tests/security.test.sql 2>&1 | grep -E "ok |FAIL|passed|ERROR" | sed 's/^psql:[^ ]* NOTICE:  //'
"${PSQL[@]}" -d postgres -c "drop database ${DB}" >/dev/null
