-- Run only against a NEW disposable PostgreSQL database as a superuser/migration owner.
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_security_test_app') THEN
    CREATE ROLE schoolos_security_test_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA platform, finance, payments, attendance TO schoolos_security_test_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  platform.tenants, platform.tenant_memberships, platform.audit_logs, platform.outbox_events,
  platform.outbox_delivery, finance.journal_lines,
  payments.payment_events, attendance.attendance_events
TO schoolos_security_test_app;

INSERT INTO platform.tenants (id, tenant_key, status) VALUES
  ('10000000-0000-4000-8000-000000000001', 'security-test-a', 'ACTIVE'),
  ('20000000-0000-4000-8000-000000000002', 'security-test-b', 'ACTIVE');

INSERT INTO platform.audit_logs (id, tenant_id, action_code, entity_type, correlation_id, metadata) VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'TEST_A', 'TEST', 'c0000000-0000-4000-8000-000000000001', '{}'),
  ('b0000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'TEST_B', 'TEST', 'd0000000-0000-4000-8000-000000000002', '{}');

SET ROLE schoolos_security_test_app;
BEGIN;
SELECT set_config('app.tenant_id', '10000000-0000-4000-8000-000000000001', true);

DO $$
DECLARE visible_rows integer;
BEGIN
  SELECT count(*) INTO visible_rows FROM platform.audit_logs;
  IF visible_rows <> 1 THEN RAISE EXCEPTION 'Tenant A expected 1 audit row, saw %', visible_rows; END IF;
  SELECT count(*) INTO visible_rows FROM platform.tenants;
  IF visible_rows <> 1 THEN RAISE EXCEPTION 'Tenant A expected 1 tenant row, saw %', visible_rows; END IF;
  SELECT count(*) INTO visible_rows FROM platform.audit_logs WHERE tenant_id = '20000000-0000-4000-8000-000000000002';
  IF visible_rows <> 0 THEN RAISE EXCEPTION 'Cross-tenant audit row visible'; END IF;
END
$$;

DO $$
BEGIN
  BEGIN
    UPDATE platform.audit_logs SET action_code = 'MUTATED'
    WHERE id = 'a0000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Append-only UPDATE unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;
END
$$;

DO $$
BEGIN
  BEGIN
    INSERT INTO platform.audit_logs (id, tenant_id, action_code, entity_type, correlation_id)
    VALUES ('e0000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'CROSS_TENANT', 'TEST', 'f0000000-0000-4000-8000-000000000006');
    RAISE EXCEPTION 'Cross-tenant INSERT unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;
COMMIT;

BEGIN;
SELECT set_config('app.tenant_id', '', true);
DO $$
DECLARE visible_rows integer;
BEGIN
  SELECT count(*) INTO visible_rows FROM platform.audit_logs;
  IF visible_rows <> 0 THEN RAISE EXCEPTION 'Unset tenant context must return zero rows'; END IF;
  SELECT count(*) INTO visible_rows FROM platform.tenants;
  IF visible_rows <> 0 THEN RAISE EXCEPTION 'Unset tenant context must hide tenant directory rows'; END IF;
END
$$;
ROLLBACK;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'schoolos_security_test_app') THEN
    RAISE EXCEPTION 'Application test role must not BYPASSRLS';
  END IF;
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = 'schoolos_security_test_app') THEN
    RAISE EXCEPTION 'Application test role must not be superuser';
  END IF;
END
$$;

\echo 'PASS: tenant RLS, unset tenant context, cross-tenant denial, append-only UPDATE and role flags'
