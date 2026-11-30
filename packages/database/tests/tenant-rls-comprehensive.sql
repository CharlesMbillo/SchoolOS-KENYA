-- Tenant isolation regression suite for the current M0 relations.
-- Run as a privileged test harness with psql variables:
--   psql "$TEST_DATABASE_URL" -v app_role=schoolos_app -f packages/database/tests/tenant-rls-comprehensive.sql
-- Test database must be disposable. Seed fixture tenants as migration owner first.
\set ON_ERROR_STOP on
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
INSERT INTO platform.outbox_events(id,tenant_id,aggregate_type,aggregate_ref,event_type,event_version,correlation_id)
VALUES
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','TEST','a2000000-0000-4000-8000-000000000001','FIXTURE',1,'c1000000-0000-4000-8000-000000000001'),
 ('b1000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','TEST','b2000000-0000-4000-8000-000000000002','FIXTURE',1,'c2000000-0000-4000-8000-000000000002')
ON CONFLICT (id) DO NOTHING;
INSERT INTO finance.journal_lines(id,tenant_id,journal_ref,account_ref,line_no,debit,credit)
VALUES
 ('a3000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001',1,10,0),
 ('b3000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','b4000000-0000-4000-8000-000000000002','b5000000-0000-4000-8000-000000000002',1,10,0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO payments.payment_events(id,tenant_id,payment_ref,provider_code,provider_event_ref,event_type,payload_hash)
VALUES
 ('a6000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','a7000000-0000-4000-8000-000000000001','TEST','event-a','FIXTURE','hash-a'),
 ('b6000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','b7000000-0000-4000-8000-000000000002','TEST','event-b','FIXTURE','hash-b')
ON CONFLICT (id) DO NOTHING;
INSERT INTO attendance.attendance_events(id,tenant_id,school_ref,register_ref,learner_ref,event_code,revision,actor_ref,client_event_id)
VALUES
 ('a8000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','PRESENT',1,'ac000000-0000-4000-8000-000000000001','ad000000-0000-4000-8000-000000000001'),
 ('b8000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','b9000000-0000-4000-8000-000000000002','ba000000-0000-4000-8000-000000000002','bb000000-0000-4000-8000-000000000002','PRESENT',1,'bc000000-0000-4000-8000-000000000002','bd000000-0000-4000-8000-000000000002')
ON CONFLICT (id) DO NOTHING;
INSERT INTO platform.tenant_memberships(id,tenant_id,oidc_issuer,oidc_subject,email,full_name,role_code,role_label)
VALUES
 ('ad000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','https://idp.test','sub-a','a@school.test','Member A','PRINCIPAL','Principal'),
 ('bd000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','https://idp.test','sub-b','b@school.test','Member B','PRINCIPAL','Principal')
ON CONFLICT (id) DO NOTHING;

-- The privileged fixture role can reach the append-only trigger; verify its
-- SQLSTATE independently from runtime privilege denial.
SELECT set_config('app.tenant_id','10000000-0000-4000-8000-000000000001',true);
DO $$
BEGIN
  BEGIN
    UPDATE platform.audit_logs SET action_code='TRIGGER_TEST'
     WHERE id='a0000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Append-only trigger unexpectedly allowed UPDATE' USING ERRCODE='P0001';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;
END;
$$;
SELECT set_config('app.tenant_id','',true);

SET ROLE :"app_role";
DO $$
DECLARE n integer;
BEGIN
  PERFORM set_config('app.tenant_id','',true);
  PERFORM set_config('app.oidc_issuer','',true);
  PERFORM set_config('app.oidc_subject','',true);
  SELECT count(*) INTO n FROM platform.tenants;
  IF n <> 0 THEN RAISE EXCEPTION 'No-context tenant catalogue leak: %',n; END IF;
  SELECT count(*) INTO n FROM platform.audit_logs;
  IF n <> 0 THEN RAISE EXCEPTION 'No-context audit leak: %',n; END IF;
  SELECT count(*) INTO n FROM platform.tenant_memberships;
  IF n <> 0 THEN RAISE EXCEPTION 'No-context membership leak: %',n; END IF;

  -- Pre-tenant verified OIDC lookup may resolve only the matching subject's membership and tenant row.
  PERFORM set_config('app.oidc_issuer','https://idp.test',true);
  PERFORM set_config('app.oidc_subject','sub-a',true);
  SELECT count(*) INTO n FROM platform.tenant_memberships;
  IF n <> 1 THEN RAISE EXCEPTION 'Verified OIDC subject expected 1 membership, got %',n; END IF;
  SELECT count(*) INTO n FROM platform.tenants;
  IF n <> 1 THEN RAISE EXCEPTION 'Verified OIDC subject expected 1 tenant row, got %',n; END IF;
  PERFORM set_config('app.oidc_issuer','',true);
  PERFORM set_config('app.oidc_subject','',true);

  PERFORM set_config('app.tenant_id','10000000-0000-4000-8000-000000000001',true);
  SELECT count(*) INTO n FROM platform.tenants;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A catalogue count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM platform.audit_logs;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A audit count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM platform.outbox_events;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A outbox count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM finance.journal_lines;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A journal count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM payments.payment_events;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A payment count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM attendance.attendance_events;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A attendance count expected 1, got %',n; END IF;
  SELECT count(*) INTO n FROM platform.tenant_memberships;
  IF n <> 1 THEN RAISE EXCEPTION 'Tenant A membership count expected 1, got %',n; END IF;
  IF EXISTS (SELECT 1 FROM platform.audit_logs WHERE tenant_id='20000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Tenant A read Tenant B audit rows';
  END IF;

  BEGIN
    INSERT INTO platform.audit_logs(id,tenant_id,action_code,entity_type,correlation_id)
    VALUES ('a0000000-0000-4000-8000-000000000009','20000000-0000-4000-8000-000000000002','ATTACK','TEST','c0000000-0000-4000-8000-000000000009');
    RAISE EXCEPTION 'Cross-tenant INSERT unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Runtime role has no UPDATE grant: PostgreSQL must reject at the
  -- privilege boundary (42501), before the append-only trigger is reachable.
  BEGIN
    UPDATE platform.audit_logs SET action_code='TAMPER'
     WHERE id='a0000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Runtime UPDATE unexpectedly succeeded' USING ERRCODE='P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;

  -- Reusing a client event UUID in the same tenant is a retry, not a new revision.
  BEGIN
    INSERT INTO attendance.attendance_events
      (id,tenant_id,school_ref,register_ref,learner_ref,event_code,revision,actor_ref,client_event_id)
    VALUES
      ('a8000000-0000-4000-8000-000000000009',
       '10000000-0000-4000-8000-000000000001',
       'a9000000-0000-4000-8000-000000000001',
       'aa000000-0000-4000-8000-000000000001',
       'ab000000-0000-4000-8000-000000000001',
       'PRESENT',1,'ac000000-0000-4000-8000-000000000001',
       'ad000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Duplicate client event ID unexpectedly inserted' USING ERRCODE='P0001';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END;
$$;
RESET ROLE;
ROLLBACK;
