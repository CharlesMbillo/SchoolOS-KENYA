-- SchoolOS Kenya — Student Welfare -> Boarding Management -> Exeat Management
-- STATUS: DRAFT MIGRATION (DO NOT MOVE TO packages/database/migrations/ YET)
--
-- Pre-merge blocking gates before promoting to production migrations/:
--   1. M2: Expand platform.tenant_memberships.role_code (or capability claims) for
--      DEPUTY_PRINCIPAL, BOARDING_MASTER, GATE_OFFICER, SCHOOL_NURSE.
--   2. M5 / M4: Bind school_ref, learner_ref, guardian_ref, dormitory_ref, and *_user_ref
--      to composite FOREIGN KEY (tenant_id, id) constraints once core M4/M5 tables land.
--   3. Policy & IdP gates: Guardian IdP selection (EV-IDP-GUARDIAN), Custody & Collector Policy
--      (POL-CUSTODY-001), Emergency Release Governance (POL-EMERGENCY-001), ADR-013 repo audit.
--
-- PostgreSQL 18. Apply only with migration owner; runtime role (schoolos_app) must keep NOBYPASSRLS.

BEGIN;

CREATE SCHEMA IF NOT EXISTS exeat;

-- 1. School-configurable safeguarding & approval policies
CREATE TABLE IF NOT EXISTS exeat.exeat_policies (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  school_ref uuid NOT NULL, -- Deferred FK -> (tenant_id, school_ref) once M5 schools table lands
  category text NOT NULL CHECK (
    category IN ('MEDICAL', 'WEEKEND_HOME_VISIT', 'OFFICIAL_ASSIGNMENT', 'EMERGENCY')
  ),
  policy_version integer NOT NULL CHECK (policy_version > 0),
  approval_route jsonb NOT NULL DEFAULT '[]'::jsonb,
  require_distinct_approvers boolean NOT NULL DEFAULT true,
  guardian_confirmation_required boolean NOT NULL DEFAULT false,
  collector_verification_required boolean NOT NULL DEFAULT false,
  pass_validity_minutes integer NOT NULL DEFAULT 240 CHECK (pass_validity_minutes BETWEEN 15 AND 10080),
  overdue_grace_minutes integer NOT NULL DEFAULT 30 CHECK (overdue_grace_minutes BETWEEN 0 AND 1440),
  is_active boolean NOT NULL DEFAULT true,
  created_by_ref uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, school_ref, category, policy_version),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS exeat_policies_one_active_idx
  ON exeat.exeat_policies (tenant_id, school_ref, category)
  WHERE is_active = true;

-- 2. Exeat requests (separate authorization_status and movement_status state machines)
CREATE TABLE IF NOT EXISTS exeat.exeat_requests (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  school_ref uuid NOT NULL,
  learner_ref uuid NOT NULL, -- Deferred FK -> M5 learners (tenant_id, id)
  boarding_allocation_ref uuid, -- Optional informational link only; does not mutate prototype store
  requester_user_ref uuid NOT NULL,
  policy_id uuid NOT NULL,
  policy_version integer NOT NULL CHECK (policy_version > 0),
  request_version integer NOT NULL DEFAULT 1 CHECK (request_version > 0),
  reference_code text NOT NULL,
  category text NOT NULL CHECK (
    category IN ('MEDICAL', 'WEEKEND_HOME_VISIT', 'OFFICIAL_ASSIGNMENT', 'EMERGENCY')
  ),
  -- Non-sensitive operational summary only; clinical/welfare details live in exeat_sensitive_reasons
  destination_summary text NOT NULL,
  expected_departure_at timestamptz NOT NULL,
  departure_window_end_at timestamptz NOT NULL,
  expected_return_at timestamptz NOT NULL,
  collector_verification_required boolean NOT NULL DEFAULT false,
  authorized_collector_name text,
  authorized_collector_relationship text,
  authorized_collector_id_last4 char(4),
  authorization_status text NOT NULL DEFAULT 'DRAFT' CHECK (
    authorization_status IN (
      'DRAFT',
      'SUBMITTED',
      'PENDING_APPROVAL',
      'PENDING_GUARDIAN_CONFIRMATION',
      'APPROVED',
      'EMERGENCY_AUTHORIZED',
      'REJECTED',
      'CANCELLED',
      'EXPIRED',
      'REVOKED_BEFORE_DEPARTURE'
    )
  ),
  movement_status text NOT NULL DEFAULT 'NOT_DEPARTED' CHECK (
    movement_status IN ('NOT_DEPARTED', 'CHECKED_OUT', 'RETURNED')
  ),
  is_emergency boolean NOT NULL DEFAULT false,
  emergency_reason_code text,
  emergency_officer_ref uuid,
  emergency_authorized_at timestamptz,
  emergency_review_status text NOT NULL DEFAULT 'NOT_APPLICABLE' CHECK (
    emergency_review_status IN ('NOT_APPLICABLE', 'PENDING_REVIEW', 'REVIEWED')
  ),
  emergency_reviewed_by_ref uuid,
  emergency_reviewed_at timestamptz,
  checked_out_at timestamptz,
  returned_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, reference_code),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, policy_id) REFERENCES exeat.exeat_policies(tenant_id, id),
  CHECK (expected_return_at > expected_departure_at),
  CHECK (departure_window_end_at >= expected_departure_at),
  CHECK (
    (movement_status = 'NOT_DEPARTED' AND checked_out_at IS NULL AND returned_at IS NULL)
    OR (movement_status = 'CHECKED_OUT' AND checked_out_at IS NOT NULL AND returned_at IS NULL)
    OR (movement_status = 'RETURNED' AND checked_out_at IS NOT NULL AND returned_at IS NOT NULL AND returned_at >= checked_out_at)
  ),
  CHECK (
    movement_status = 'NOT_DEPARTED'
    OR authorization_status IN ('APPROVED', 'EMERGENCY_AUTHORIZED')
  ),
  CHECK (
    is_emergency = false
    OR (
      category = 'EMERGENCY'
      AND emergency_reason_code IS NOT NULL
      AND emergency_officer_ref IS NOT NULL
      AND emergency_review_status IN ('PENDING_REVIEW', 'REVIEWED')
    )
  )
);

CREATE INDEX IF NOT EXISTS exeat_requests_status_idx
  ON exeat.exeat_requests (tenant_id, school_ref, authorization_status, movement_status, expected_return_at);
CREATE INDEX IF NOT EXISTS exeat_requests_learner_idx
  ON exeat.exeat_requests (tenant_id, learner_ref, created_at DESC);

-- 3. Restricted sensitive / clinical reason storage (isolated from gate console & outbox)
CREATE TABLE IF NOT EXISTS exeat.exeat_sensitive_reasons (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  sensitivity_class text NOT NULL DEFAULT 'CHILD_SENSITIVE' CHECK (sensitivity_class = 'CHILD_SENSITIVE'),
  reason_summary_restricted text NOT NULL,
  clinical_or_welfare_ref text,
  recorded_by_ref uuid NOT NULL,
  retention_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, exeat_request_id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)
);

-- 4. Version-bound multi-stage approval steps (self-approval blocked at DB layer)
CREATE TABLE IF NOT EXISTS exeat.exeat_approval_steps (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  request_version integer NOT NULL CHECK (request_version > 0),
  step_order integer NOT NULL CHECK (step_order > 0),
  required_role_code text NOT NULL,
  requester_user_ref uuid NOT NULL,
  approver_user_ref uuid,
  decision text NOT NULL DEFAULT 'PENDING' CHECK (
    decision IN ('PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED', 'SKIPPED')
  ),
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, exeat_request_id, request_version, step_order),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id),
  CHECK (approver_user_ref IS NULL OR approver_user_ref IS DISTINCT FROM requester_user_ref),
  CHECK (
    (decision = 'PENDING' AND approver_user_ref IS NULL AND decided_at IS NULL)
    OR (decision IN ('APPROVED', 'REJECTED') AND approver_user_ref IS NOT NULL AND decided_at IS NOT NULL)
    OR (decision IN ('SUPERSEDED', 'SKIPPED'))
  )
);

-- 5. Authenticated guardian confirmations (strictly distinct from SMS notifications)
CREATE TABLE IF NOT EXISTS exeat.exeat_guardian_acknowledgements (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  request_version integer NOT NULL CHECK (request_version > 0),
  guardian_ref uuid NOT NULL,
  custody_authority_status text NOT NULL CHECK (custody_authority_status = 'VERIFIED'),
  idp_issuer text NOT NULL,
  idp_subject text NOT NULL,
  auth_session_ref text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('CONFIRMED', 'DECLINED')),
  collector_confirmed boolean NOT NULL DEFAULT false,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, exeat_request_id, request_version, guardian_ref),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)
);

-- 6. Hashed, expiring, single-use gate passes (opaque QR token hash only — zero PII)
CREATE TABLE IF NOT EXISTS exeat.exeat_gate_passes (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  request_version integer NOT NULL CHECK (request_version > 0),
  pass_reference text NOT NULL,
  token_hash char(64) NOT NULL, -- SHA-256 hex digest of cryptographically random opaque token
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (
    status IN ('ACTIVE', 'REDEEMED', 'REVOKED', 'EXPIRED', 'SUPERSEDED')
  ),
  valid_from timestamptz NOT NULL,
  valid_until timestamptz NOT NULL,
  issued_by_ref uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz,
  redeemed_by_ref uuid,
  revoked_at timestamptz,
  revoked_by_ref uuid,
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (token_hash),
  UNIQUE (tenant_id, pass_reference),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id),
  CHECK (valid_until > valid_from),
  CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CHECK (
    status <> 'REDEEMED' OR (redeemed_at IS NOT NULL AND redeemed_by_ref IS NOT NULL)
  )
);

-- At most one active pass per exeat request at any moment
CREATE UNIQUE INDEX IF NOT EXISTS exeat_gate_passes_one_active_idx
  ON exeat.exeat_gate_passes (tenant_id, exeat_request_id)
  WHERE status = 'ACTIVE';

-- 7. Append-only movement & compensating correction ledger
CREATE TABLE IF NOT EXISTS exeat.exeat_movement_events (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  learner_ref uuid NOT NULL,
  gate_pass_id uuid,
  event_type text NOT NULL CHECK (
    event_type IN (
      'STUDENT_CHECKED_OUT',
      'STUDENT_RETURNED',
      'RETURN_CORRECTION',
      'OUTAGE_CHECKOUT_RECONCILED'
    )
  ),
  capture_mode text NOT NULL CHECK (
    capture_mode IN (
      'QR_GATE',
      'MANUAL_PASS_REF',
      'DUAL_CONTROL_CORRECTION',
      'OUTAGE_PAPER_RECONCILIATION'
    )
  ),
  idempotency_key text NOT NULL,
  recorded_by_ref uuid NOT NULL,
  secondary_authorizer_ref uuid,
  collector_verified boolean NOT NULL DEFAULT false,
  collector_verification_note text,
  supersedes_event_id uuid,
  evidence_ref text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id),
  FOREIGN KEY (tenant_id, gate_pass_id) REFERENCES exeat.exeat_gate_passes(tenant_id, id),
  FOREIGN KEY (tenant_id, supersedes_event_id) REFERENCES exeat.exeat_movement_events(tenant_id, id),
  CHECK (
    event_type NOT IN ('RETURN_CORRECTION', 'OUTAGE_CHECKOUT_RECONCILED')
    OR (
      secondary_authorizer_ref IS NOT NULL
      AND secondary_authorizer_ref IS DISTINCT FROM recorded_by_ref
    )
  ),
  CHECK (
    event_type <> 'RETURN_CORRECTION'
    OR (supersedes_event_id IS NOT NULL AND evidence_ref IS NOT NULL)
  ),
  CHECK (
    event_type <> 'STUDENT_CHECKED_OUT'
    OR gate_pass_id IS NOT NULL
  )
);

-- Enforce single checkout event per exeat request regardless of race conditions
CREATE UNIQUE INDEX IF NOT EXISTS exeat_movement_one_checkout_idx
  ON exeat.exeat_movement_events (tenant_id, exeat_request_id)
  WHERE event_type IN ('STUDENT_CHECKED_OUT', 'OUTAGE_CHECKOUT_RECONCILED');

CREATE INDEX IF NOT EXISTS exeat_movement_request_idx
  ON exeat.exeat_movement_events (tenant_id, exeat_request_id, occurred_at ASC);

-- Trigger enforcing authorization before physical checkout insertion
CREATE OR REPLACE FUNCTION exeat.validate_movement_event_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  req_record record;
  pass_record record;
BEGIN
  SELECT authorization_status, request_version, learner_ref
    INTO req_record
    FROM exeat.exeat_requests
   WHERE tenant_id = NEW.tenant_id
     AND id = NEW.exeat_request_id
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exeat request not found for tenant %', NEW.tenant_id
      USING ERRCODE = '23503';
  END IF;

  IF req_record.learner_ref <> NEW.learner_ref THEN
    RAISE EXCEPTION 'Movement learner_ref mismatch against exeat request'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.event_type IN ('STUDENT_CHECKED_OUT', 'OUTAGE_CHECKOUT_RECONCILED') THEN
    IF NEW.event_type = 'STUDENT_CHECKED_OUT' AND req_record.authorization_status NOT IN ('APPROVED', 'EMERGENCY_AUTHORIZED') THEN
      RAISE EXCEPTION 'Cannot record STUDENT_CHECKED_OUT when authorization_status is %', req_record.authorization_status
        USING ERRCODE = '55000';
    END IF;

    IF NEW.gate_pass_id IS NOT NULL THEN
      SELECT status, request_version, valid_until
        INTO pass_record
        FROM exeat.exeat_gate_passes
       WHERE tenant_id = NEW.tenant_id
         AND id = NEW.gate_pass_id;

      IF NOT FOUND OR pass_record.request_version <> req_record.request_version THEN
        RAISE EXCEPTION 'Gate pass missing or bound to stale request_version'
          USING ERRCODE = '55000';
      END IF;

      IF pass_record.status IN ('REVOKED', 'EXPIRED', 'SUPERSEDED') THEN
        RAISE EXCEPTION 'Gate pass status % cannot authorize departure', pass_record.status
          USING ERRCODE = '55000';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS exeat_movement_events_validate_insert ON exeat.exeat_movement_events;
CREATE TRIGGER exeat_movement_events_validate_insert
  BEFORE INSERT ON exeat.exeat_movement_events
  FOR EACH ROW
  EXECUTE FUNCTION exeat.validate_movement_event_insert();

-- 8. Notification requests & provider delivery evidence (NO medical details, NO PII leakage)
CREATE TABLE IF NOT EXISTS exeat.exeat_notifications (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  request_version integer NOT NULL CHECK (request_version > 0),
  recipient_guardian_ref uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('SMS', 'WHATSAPP', 'EMAIL')),
  purpose_code text NOT NULL CHECK (purpose_code IN ('TRANSPORT_SAFETY', 'BOARDING_EXEAT')),
  consent_verified boolean NOT NULL,
  delivery_status text NOT NULL DEFAULT 'QUEUED' CHECK (
    delivery_status IN ('QUEUED', 'SENT', 'DELIVERED', 'SUPPRESSED_NO_CONSENT', 'FAILED')
  ),
  provider_message_ref text,
  delivery_receipt_at timestamptz,
  failure_code text,
  -- Explicit assertion that templates strip clinical/medical and child-identifying details
  payload_sanitized boolean NOT NULL CHECK (payload_sanitized = true),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)
);

-- 9. Overdue escalation workflow (tracked until acknowledged & resolved)
CREATE TABLE IF NOT EXISTS exeat.exeat_overdue_escalations (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  exeat_request_id uuid NOT NULL,
  assigned_officer_ref uuid NOT NULL,
  escalation_level integer NOT NULL DEFAULT 1 CHECK (escalation_level > 0),
  status text NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'ACKNOWLEDGED', 'ESCALATED', 'RESOLVED')
  ),
  detected_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  acknowledged_by_ref uuid,
  resolved_at timestamptz,
  resolved_by_ref uuid,
  resolution_note text,
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS exeat_escalations_one_open_idx
  ON exeat.exeat_overdue_escalations (tenant_id, exeat_request_id)
  WHERE status <> 'RESOLVED';

-- 10. Boarding accountability projection consumed by M4 Attendance / Boarding registers
CREATE TABLE IF NOT EXISTS exeat.boarding_accountability_projections (
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  learner_ref uuid NOT NULL,
  school_ref uuid NOT NULL,
  dormitory_ref uuid,
  accountability_status text NOT NULL DEFAULT 'RESIDENT' CHECK (
    accountability_status IN ('RESIDENT', 'ON_APPROVED_EXEAT', 'CHECKED_OUT', 'EMERGENCY_OUT')
  ),
  active_exeat_request_id uuid,
  checked_out_at timestamptz,
  expected_return_at timestamptz,
  last_event_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, learner_ref),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id),
  FOREIGN KEY (tenant_id, active_exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id),
  FOREIGN KEY (tenant_id, last_event_id) REFERENCES exeat.exeat_movement_events(tenant_id, id)
);

-- Calculated overdue condition view (NEVER overwrites movement_status = 'CHECKED_OUT')
CREATE OR REPLACE VIEW exeat.v_exeat_accountability AS
SELECT
  r.id,
  r.tenant_id,
  r.school_ref,
  r.learner_ref,
  r.reference_code,
  r.category,
  r.request_version,
  r.authorization_status,
  r.movement_status,
  r.expected_departure_at,
  r.expected_return_at,
  r.checked_out_at,
  r.returned_at,
  (
    r.movement_status = 'CHECKED_OUT'
    AND r.returned_at IS NULL
    AND now() > r.expected_return_at
  ) AS is_overdue,
  r.is_emergency,
  r.emergency_review_status
FROM exeat.exeat_requests r;

-- Apply append-only trigger on movement events and FORCE RLS on all tables
DO $$
DECLARE
  rel text;
  exeat_tables text[] := ARRAY[
    'exeat.exeat_policies',
    'exeat.exeat_requests',
    'exeat.exeat_sensitive_reasons',
    'exeat.exeat_approval_steps',
    'exeat.exeat_guardian_acknowledgements',
    'exeat.exeat_gate_passes',
    'exeat.exeat_movement_events',
    'exeat.exeat_notifications',
    'exeat.exeat_overdue_escalations',
    'exeat.boarding_accountability_projections'
  ];
BEGIN
  DROP TRIGGER IF EXISTS exeat_movement_events_append_only ON exeat.exeat_movement_events;
  CREATE TRIGGER exeat_movement_events_append_only
    BEFORE UPDATE OR DELETE ON exeat.exeat_movement_events
    FOR EACH ROW EXECUTE FUNCTION platform.reject_append_only_mutation();

  FOREACH rel IN ARRAY exeat_tables LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', rel);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %s', rel);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %s USING (tenant_id = platform.current_tenant_id()) WITH CHECK (tenant_id = platform.current_tenant_id())',
      rel
    );
  END LOOP;
END;
$$;

-- Least-privilege runtime grants (UPDATE/DELETE intentionally withheld on movement_events)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    GRANT USAGE ON SCHEMA exeat TO schoolos_app;
    GRANT SELECT, INSERT, UPDATE ON
      exeat.exeat_policies,
      exeat.exeat_requests,
      exeat.exeat_sensitive_reasons,
      exeat.exeat_approval_steps,
      exeat.exeat_guardian_acknowledgements,
      exeat.exeat_gate_passes,
      exeat.exeat_notifications,
      exeat.exeat_overdue_escalations,
      exeat.boarding_accountability_projections
    TO schoolos_app;
    GRANT SELECT, INSERT ON exeat.exeat_movement_events TO schoolos_app;
    GRANT SELECT ON exeat.v_exeat_accountability TO schoolos_app;
  END IF;
END;
$$;

COMMIT;
