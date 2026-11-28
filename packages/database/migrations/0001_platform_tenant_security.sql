-- SchoolOS Kenya — M0 platform foundation
-- PostgreSQL 18. Apply with a migration owner; application roles must not own these tables.
BEGIN;

CREATE SCHEMA IF NOT EXISTS platform;
CREATE SCHEMA IF NOT EXISTS finance;
CREATE SCHEMA IF NOT EXISTS payments;
CREATE SCHEMA IF NOT EXISTS attendance;

CREATE TABLE IF NOT EXISTS platform.tenants (
  id uuid PRIMARY KEY,
  tenant_key text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Missing/empty tenant context returns NULL. RLS predicates therefore fail closed.
CREATE OR REPLACE FUNCTION platform.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION platform.reject_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only relation %.% rejects %',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

CREATE TABLE IF NOT EXISTS platform.audit_logs (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  actor_ref uuid,
  action_code text NOT NULL,
  entity_type text NOT NULL,
  entity_ref uuid,
  correlation_id uuid NOT NULL,
  before_hash text,
  after_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE TABLE IF NOT EXISTS platform.outbox_events (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  aggregate_type text NOT NULL,
  aggregate_ref uuid NOT NULL,
  event_type text NOT NULL,
  event_version integer NOT NULL CHECK (event_version > 0),
  correlation_id uuid NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE TABLE IF NOT EXISTS finance.journal_lines (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  journal_ref uuid NOT NULL,
  account_ref uuid NOT NULL,
  line_no integer NOT NULL CHECK (line_no > 0),
  debit numeric(18,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit numeric(18,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  currency char(3) NOT NULL DEFAULT 'KES',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, journal_ref, line_no),
  CHECK ((debit = 0) <> (credit = 0)),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE TABLE IF NOT EXISTS payments.payment_events (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  payment_ref uuid NOT NULL,
  provider_code text NOT NULL,
  provider_event_ref text NOT NULL,
  event_type text NOT NULL,
  amount numeric(18,2) CHECK (amount IS NULL OR amount >= 0),
  currency char(3) NOT NULL DEFAULT 'KES',
  payload_hash text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, provider_code, provider_event_ref),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE TABLE IF NOT EXISTS attendance.attendance_events (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  school_ref uuid NOT NULL,
  register_ref uuid NOT NULL,
  learner_ref uuid NOT NULL,
  event_code text NOT NULL CHECK (event_code IN
    ('PRESENT', 'LATE', 'AUTHORISED_ABSENCE', 'EARLY_DEPARTURE', 'CORRECTION')),
  revision integer NOT NULL CHECK (revision > 0),
  actor_ref uuid NOT NULL,
  evidence_ref text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, register_ref, learner_ref, revision),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

-- Composite tenant-scoped keys prevent cross-tenant references in subsequent module migrations.
-- Every tenant-owned table must declare UNIQUE (tenant_id, id) and reference it as
-- FOREIGN KEY (tenant_id, parent_id) REFERENCES parent_table (tenant_id, id).

CREATE INDEX IF NOT EXISTS outbox_unpublished_idx
  ON platform.outbox_events (tenant_id, occurred_at) WHERE published_at IS NULL;
CREATE INDEX IF NOT EXISTS audit_entity_idx
  ON platform.audit_logs (tenant_id, entity_type, entity_ref, occurred_at DESC);
CREATE INDEX IF NOT EXISTS payment_event_payment_idx
  ON payments.payment_events (tenant_id, payment_ref, occurred_at DESC);
CREATE INDEX IF NOT EXISTS attendance_register_idx
  ON attendance.attendance_events (tenant_id, register_ref, learner_ref, revision DESC);

DO $$
DECLARE
  relation_name text;
  relation_names text[] := ARRAY[
    'platform.audit_logs',
    'platform.outbox_events',
    'finance.journal_lines',
    'payments.payment_events',
    'attendance.attendance_events'
  ];
BEGIN
  FOREACH relation_name IN ARRAY relation_names LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION platform.reject_append_only_mutation()',
      replace(relation_name, '.', '_') || '_append_only',
      relation_name
    );
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', relation_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %s USING (tenant_id = platform.current_tenant_id()) WITH CHECK (tenant_id = platform.current_tenant_id())',
      relation_name
    );
  END LOOP;
END;
$$;

COMMIT;
