-- SchoolOS Kenya — Persistent OIDC identity-to-tenant membership mapping (M0/P0 gate)
-- Apply as the migration owner. The runtime role must remain non-owner without BYPASSRLS.
BEGIN;

CREATE TABLE IF NOT EXISTS platform.tenant_memberships (
  id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  oidc_issuer text NOT NULL,
  oidc_subject text NOT NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  role_code text NOT NULL CHECK (
    role_code IN (
      'PRINCIPAL',
      'SCHOOL_ADMIN',
      'BURSAR',
      'FINANCE_APPROVER',
      'TEACHER',
      'SERVICE_DESK',
      'DPO_AUDITOR',
      'QUEUE_ATTENDANT',
      'PARENT'
    )
  ),
  role_label text NOT NULL,
  school_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  assigned_class_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  linked_learner_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (oidc_issuer, oidc_subject, tenant_id),
  FOREIGN KEY (tenant_id) REFERENCES platform.tenants(id)
);

CREATE INDEX IF NOT EXISTS tenant_memberships_oidc_idx
  ON platform.tenant_memberships (oidc_issuer, oidc_subject)
  WHERE status = 'ACTIVE';

ALTER TABLE platform.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_memberships FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS membership_tenant_or_verified_subject_select ON platform.tenant_memberships;
CREATE POLICY membership_tenant_or_verified_subject_select
  ON platform.tenant_memberships
  FOR SELECT
  USING (
    tenant_id = platform.current_tenant_id()
    OR (
      NULLIF(current_setting('app.oidc_issuer', true), '') = oidc_issuer
      AND NULLIF(current_setting('app.oidc_subject', true), '') = oidc_subject
      AND status = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS membership_tenant_write_isolation ON platform.tenant_memberships;
CREATE POLICY membership_tenant_write_isolation
  ON platform.tenant_memberships
  FOR ALL
  USING (tenant_id = platform.current_tenant_id())
  WITH CHECK (tenant_id = platform.current_tenant_id());

DROP POLICY IF EXISTS tenant_directory_verified_subject_select ON platform.tenants;
CREATE POLICY tenant_directory_verified_subject_select
  ON platform.tenants
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM platform.tenant_memberships m
      WHERE m.tenant_id = platform.tenants.id
        AND m.oidc_issuer = NULLIF(current_setting('app.oidc_issuer', true), '')
        AND m.oidc_subject = NULLIF(current_setting('app.oidc_subject', true), '')
        AND m.status = 'ACTIVE'
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    GRANT SELECT, INSERT, UPDATE ON platform.tenant_memberships TO schoolos_app;
  END IF;
END;
$$;

COMMIT;
