-- SchoolOS Kenya — Disposable PostgreSQL 18 test suite for Draft Migration 0006 (Exeat Management)
-- Run ONLY against a disposable database after migrations 0001..0005 + drafts/0006_exeat_management.sql.
\set ON_ERROR_STOP on

BEGIN;

-- Seed two isolated tenants as migration owner
INSERT INTO platform.tenants (id, tenant_key, status) VALUES
  ('10000000-0000-4000-8000-000000000001', 'exeat-test-a', 'ACTIVE'),
  ('20000000-0000-4000-8000-000000000002', 'exeat-test-b', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- Verify runtime role exists without BYPASSRLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    RAISE EXCEPTION 'Expected schoolos_app role from migration 0004';
  END IF;
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    RAISE EXCEPTION 'schoolos_app must have NOBYPASSRLS';
  END IF;
END
$$;

-- Switch to non-owner runtime role for all RLS & domain constraint assertions
SET LOCAL ROLE schoolos_app;

-- 1. Fail closed when app.tenant_id is unset
SELECT set_config('app.tenant_id', '', true);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM exeat.exeat_requests;
  IF n <> 0 THEN RAISE EXCEPTION 'Unset tenant context leaked exeat_requests rows: %', n; END IF;
  SELECT count(*) INTO n FROM exeat.exeat_movement_events;
  IF n <> 0 THEN RAISE EXCEPTION 'Unset tenant context leaked exeat_movement_events rows: %', n; END IF;
END
$$;

-- 2. Act as Tenant A and exercise policy, self-approval block, guardian confirmation, pass & checkout
SELECT set_config('app.tenant_id', '10000000-0000-4000-8000-000000000001', true);

INSERT INTO exeat.exeat_policies (
  id, tenant_id, school_ref, category, policy_version, approval_route,
  require_distinct_approvers, guardian_confirmation_required, collector_verification_required, created_by_ref
) VALUES (
  'e1000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000001',
  'WEEKEND_HOME_VISIT',
  1,
  '["TEACHER","BOARDING_MASTER","DEPUTY_PRINCIPAL"]'::jsonb,
  true,
  true,
  true,
  'u1000000-0000-4000-8000-000000000001'
);

-- Create an overdue-eligible approved request (expected_return_at in the past for calculated overdue test)
INSERT INTO exeat.exeat_requests (
  id, tenant_id, school_ref, learner_ref, requester_user_ref, policy_id, policy_version,
  request_version, reference_code, category, destination_summary,
  expected_departure_at, departure_window_end_at, expected_return_at,
  collector_verification_required, authorization_status, movement_status
) VALUES (
  'e2000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000001',
  '11000000-0000-4000-8000-000000000001',
  'u1000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000001',
  1,
  1,
  'EX-2026-000124',
  'WEEKEND_HOME_VISIT',
  'Guardian Home — Westlands',
  now() - interval '2 days',
  now() - interval '1 day',
  now() - interval '2 hours',
  true,
  'APPROVED',
  'NOT_DEPARTED'
);

-- 2a. Verify requester cannot self-approve a step (CHECK constraint)
DO $$
BEGIN
  BEGIN
    INSERT INTO exeat.exeat_approval_steps (
      id, tenant_id, exeat_request_id, request_version, step_order,
      required_role_code, requester_user_ref, approver_user_ref, decision, decided_at
    ) VALUES (
      'e3000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      'e2000000-0000-4000-8000-000000000001',
      1, 1, 'TEACHER',
      'u1000000-0000-4000-8000-000000000002',
      'u1000000-0000-4000-8000-000000000002',
      'APPROVED', now()
    );
    RAISE EXCEPTION 'Self-approval unexpectedly succeeded';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END
$$;

-- 2b. Verify cross-tenant write is rejected by RLS
DO $$
BEGIN
  BEGIN
    INSERT INTO exeat.exeat_policies (
      id, tenant_id, school_ref, category, policy_version, created_by_ref
    ) VALUES (
      'e1000000-0000-4000-8000-000000000099',
      '20000000-0000-4000-8000-000000000002',
      'b1000000-0000-4000-8000-000000000001',
      'MEDICAL', 1, 'u2000000-0000-4000-8000-000000000001'
    );
    RAISE EXCEPTION 'Cross-tenant policy INSERT unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;

-- 2c. Verify unapproved request cannot be checked out (trigger rejection)
INSERT INTO exeat.exeat_requests (
  id, tenant_id, school_ref, learner_ref, requester_user_ref, policy_id, policy_version,
  request_version, reference_code, category, destination_summary,
  expected_departure_at, departure_window_end_at, expected_return_at,
  authorization_status, movement_status
) VALUES (
  'e2000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000001',
  '11000000-0000-4000-8000-000000000002',
  'u1000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000001',
  1, 1, 'EX-2026-000125', 'WEEKEND_HOME_VISIT', 'Home',
  now(), now() + interval '4 hours', now() + interval '1 day',
  'PENDING_GUARDIAN_CONFIRMATION', 'NOT_DEPARTED'
);

INSERT INTO exeat.exeat_gate_passes (
  id, tenant_id, exeat_request_id, request_version, pass_reference,
  token_hash, status, valid_from, valid_until, issued_by_ref
) VALUES (
  'e4000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000002',
  1, 'PASS-EX-2026-000125-V1',
  repeat('b', 64), 'ACTIVE', now() - interval '5 minutes', now() + interval '4 hours',
  'u1000000-0000-4000-8000-000000000003'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO exeat.exeat_movement_events (
      id, tenant_id, exeat_request_id, learner_ref, gate_pass_id,
      event_type, capture_mode, idempotency_key, recorded_by_ref
    ) VALUES (
      'e5000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000001',
      'e2000000-0000-4000-8000-000000000002',
      '11000000-0000-4000-8000-000000000002',
      'e4000000-0000-4000-8000-000000000002',
      'STUDENT_CHECKED_OUT', 'QR_GATE', 'idem-unapproved-1',
      'u1000000-0000-4000-8000-000000000004'
    );
    RAISE EXCEPTION 'Unapproved checkout unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;
END
$$;

-- 2d. Valid checkout on approved EX-2026-000124, duplicate checkout prevention, calculated overdue, & append-only
INSERT INTO exeat.exeat_gate_passes (
  id, tenant_id, exeat_request_id, request_version, pass_reference,
  token_hash, status, valid_from, valid_until, issued_by_ref
) VALUES (
  'e4000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001',
  1, 'PASS-EX-2026-000124-V1',
  repeat('a', 64), 'ACTIVE', now() - interval '3 days', now() + interval '1 day',
  'u1000000-0000-4000-8000-000000000003'
);

INSERT INTO exeat.exeat_movement_events (
  id, tenant_id, exeat_request_id, learner_ref, gate_pass_id,
  event_type, capture_mode, idempotency_key, recorded_by_ref, collector_verified
) VALUES (
  'e5000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000001',
  '11000000-0000-4000-8000-000000000001',
  'e4000000-0000-4000-8000-000000000001',
  'STUDENT_CHECKED_OUT', 'QR_GATE', 'idem-checkout-1',
  'u1000000-0000-4000-8000-000000000004', true
);

UPDATE exeat.exeat_gate_passes
   SET status = 'REDEEMED', redeemed_at = now(), redeemed_by_ref = 'u1000000-0000-4000-8000-000000000004'
 WHERE id = 'e4000000-0000-4000-8000-000000000001';

UPDATE exeat.exeat_requests
   SET movement_status = 'CHECKED_OUT', checked_out_at = now() - interval '1 day'
 WHERE id = 'e2000000-0000-4000-8000-000000000001';

-- Verify calculated overdue preserves movement_status = 'CHECKED_OUT'
DO $$
DECLARE v_overdue boolean; v_move text;
BEGIN
  SELECT is_overdue, movement_status INTO v_overdue, v_move
    FROM exeat.v_exeat_accountability
   WHERE id = 'e2000000-0000-4000-8000-000000000001';
  IF v_overdue IS NOT TRUE OR v_move <> 'CHECKED_OUT' THEN
    RAISE EXCEPTION 'Expected calculated is_overdue=true with movement_status=CHECKED_OUT, got %, %', v_overdue, v_move;
  END IF;
END
$$;

-- Verify duplicate checkout with different idempotency_key fails unique index
DO $$
BEGIN
  BEGIN
    INSERT INTO exeat.exeat_movement_events (
      id, tenant_id, exeat_request_id, learner_ref, gate_pass_id,
      event_type, capture_mode, idempotency_key, recorded_by_ref
    ) VALUES (
      'e5000000-0000-4000-8000-000000000009',
      '10000000-0000-4000-8000-000000000001',
      'e2000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000001',
      'e4000000-0000-4000-8000-000000000001',
      'STUDENT_CHECKED_OUT', 'QR_GATE', 'idem-checkout-duplicate',
      'u1000000-0000-4000-8000-000000000004'
    );
    RAISE EXCEPTION 'Duplicate checkout unexpectedly succeeded';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END
$$;

-- Verify append-only protection on exeat_movement_events (either insufficient_privilege or SQLSTATE 55000)
DO $$
BEGIN
  BEGIN
    UPDATE exeat.exeat_movement_events SET capture_mode = 'TAMPERED'
     WHERE id = 'e5000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Mutation of append-only exeat_movement_events unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege OR SQLSTATE '55000' THEN NULL;
  END;
END
$$;

-- Verify single-actor RETURN_CORRECTION fails dual-control CHECK constraint
DO $$
BEGIN
  BEGIN
    INSERT INTO exeat.exeat_movement_events (
      id, tenant_id, exeat_request_id, learner_ref,
      event_type, capture_mode, idempotency_key,
      recorded_by_ref, secondary_authorizer_ref,
      supersedes_event_id, evidence_ref
    ) VALUES (
      'e5000000-0000-4000-8000-000000000010',
      '10000000-0000-4000-8000-000000000001',
      'e2000000-0000-4000-8000-000000000001',
      '11000000-0000-4000-8000-000000000001',
      'RETURN_CORRECTION', 'DUAL_CONTROL_CORRECTION', 'idem-single-correction',
      'u1000000-0000-4000-8000-000000000005',
      'u1000000-0000-4000-8000-000000000005',
      'e5000000-0000-4000-8000-000000000001', 'EV-CORR-1'
    );
    RAISE EXCEPTION 'Single-actor return correction unexpectedly succeeded';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END
$$;

-- 3. Switch to Tenant B and verify zero rows from Tenant A are visible
SELECT set_config('app.tenant_id', '20000000-0000-4000-8000-000000000002', true);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM exeat.exeat_requests;
  IF n <> 0 THEN RAISE EXCEPTION 'Tenant B saw Tenant A exeat_requests rows: %', n; END IF;
  SELECT count(*) INTO n FROM exeat.exeat_movement_events;
  IF n <> 0 THEN RAISE EXCEPTION 'Tenant B saw Tenant A exeat_movement_events rows: %', n; END IF;
END
$$;

RESET ROLE;
ROLLBACK;

\echo 'PASS: Exeat draft 0006 RLS, self-approval, unapproved checkout block, idempotency, dual-control correction & calculated overdue verified'
