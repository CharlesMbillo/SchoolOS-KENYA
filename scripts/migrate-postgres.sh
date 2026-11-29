#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to an explicitly approved target database}"
command -v psql >/dev/null 2>&1 || { echo "psql is required" >&2; exit 1; }

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c \
  "CREATE TABLE IF NOT EXISTS public.schoolos_schema_migrations (migration_name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"

for migration in "$root"/packages/database/migrations/*.sql; do
  name="$(basename "$migration")"
  applied="$(psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atc \
    "SELECT 1 FROM public.schoolos_schema_migrations WHERE migration_name = '$name'")"
  if [[ "$applied" == "1" ]]; then
    echo "Skipping already applied $name"
    continue
  fi
  echo "Applying $name"
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration"
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c \
    "INSERT INTO public.schoolos_schema_migrations (migration_name) VALUES ('$name')"
done
