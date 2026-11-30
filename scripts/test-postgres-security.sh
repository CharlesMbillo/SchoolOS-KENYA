#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to a NEW disposable PostgreSQL database}"
command -v psql >/dev/null 2>&1 || { echo "psql is required" >&2; exit 1; }

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for migration in "$root"/packages/database/migrations/*.sql; do
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration"
done
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -v app_role=schoolos_app -f "$root/packages/database/tests/tenant-rls-comprehensive.sql"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -v app_role=schoolos_app -f "$root/packages/database/tests/tenant-rls.test.sql"
