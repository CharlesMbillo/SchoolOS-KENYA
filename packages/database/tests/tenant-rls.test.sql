-- Executable tenant-isolation smoke test.
-- Run after migrations as a database owner/superuser with a provisioned least-privilege
-- application role that can SELECT platform.tenants.
-- Example:
-- psql "$DATABASE_URL" -v app_role=schoolos_app -f packages/database/tests/tenant-rls.test.sql
-- The role must NOT own protected tables and must NOT have BYPASSRLS.

\set ON_ERROR_STOP on

BEGIN;

INSERT INTO platform.tenants (id, tenant_key, status)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'rls-test-a', 'ACTIVE'),
  ('20000000-0000-4000-8000-000000000002', 'rls-test-b', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

SET ROLE :"app_role";

DO $$
DECLARE
  visible_count integer;
BEGIN
  -- Missing tenant context must fail closed.
  PERFORM set_config('app.tenant_id', '', true);
  SELECT count(*) INTO visible_count FROM platform.tenants;
  IF visible_count <> 0 THEN
    RAISE EXCEPTION 'RLS failure: expected 0 tenants without context, saw %', visible_count;
  END IF;

  -- Tenant A must not see tenant B.
  PERFORM set_config('app.tenant_id', '10000000-0000-4000-8000-000000000001', true);
  SELECT count(*) INTO visible_count FROM platform.tenants;
  IF visible_count <> 1 THEN
    RAISE EXCEPTION 'RLS failure: tenant A expected 1 visible tenant, saw %', visible_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM platform.tenants
    WHERE id = '20000000-0000-4000-8000-000000000002'
  ) THEN
    RAISE EXCEPTION 'RLS failure: tenant A can read tenant B';
  END IF;
END;
$$;

RESET ROLE;
ROLLBACK;
