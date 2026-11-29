-- Tenant isolation regression suite for the current M0 relations.
-- Run as a privileged test harness with psql variables:
--   psql "$TEST_DATABASE_URL" -v app_role=schoolos_app -f packages/database/tests/tenant-rls-comprehensive.sql
-- Test database must be disposable. Seed fixture tenants as migration owner first.
\\set ON_ERROR_STOP on
BEGIN;
INSERT INTO platform.tenants(id, tenant_key, status) VALUES
 ('10000000-0000-4000-8000-000000000001','sec-a','ACTIVE'),
 ('20000000-0000-4000-8000-000000000002','sec-b','ACTIVE')
ON CONFLICT (id) DO NOTHING;
INSERT INTO platform.audit_logs(id,tenant_id,action_code,entity_type,correlation_id)
VALUES
 ('a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','TEST','FIXTURE','c0000000-0000-4000-8000-000000000001'),
 ('b0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','TEST','FIXTURE','c0000000-0000-4000-8000-000000000002')
ON CONFLICT (id) DO NOTHING;

SET ROLE :"app_role";
DO $$
DECLARE n integer;
BEGIN
  PERFORM set_config('app.tenant_id','',true);
  SELECT count(*) INTO n FROM platform.tenants;
  IF n <> 0 THEN RAISE EXCEPTION 'No-context tenant catalogue leak: %',n; END IF;
  SELECT count(*) INTO n FROM platform.audit_logs;
  IF n <> 0 THEN RAISE EXCEPTION 'No-context audit leak: %',n; END IF;

  PERFORM set_config('app.tenant_id','10000000-0000-4000-8000-000000000001',true);
  SELECT count(*) INTO n FROM platform.tenants;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A catalogue count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM platform.audit_logs;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A audit count expected 1, got %',n; END IF;
  IF EXISTS (SELECT 1 FROM platform.audit_logs WHERE tenant_id='20000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Tenant A read Tenant B audit rows';
  END IF;

  BEGIN
    INSERT INTO platform.audit_logs(id,tenant_id,action_code,entity_type,correlation_id)
    VALUES ('a0000000-0000-4000-8000-000000000009','20000000-0000-4000-8000-000000000002','ATTACK','TEST','c0000000-0000-4000-8000-000000000009');
    RAISE EXCEPTION 'Cross-tenant INSERT unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE platform.audit_logs SET action_code='TAMPER'
     WHERE id='a0000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Append-only UPDATE unexpectedly succeeded';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL;
  END;
END;
$$;
RESET ROLE;
ROLLBACK;
