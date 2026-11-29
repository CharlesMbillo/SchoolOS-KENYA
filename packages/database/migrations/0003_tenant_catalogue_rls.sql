-- SchoolOS Kenya — tenant catalogue row-level security
-- Apply as the migration owner. The runtime role must be a non-owner without BYPASSRLS.
BEGIN;

ALTER TABLE platform.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_catalogue_isolation ON platform.tenants;
CREATE POLICY tenant_catalogue_isolation
  ON platform.tenants
  USING (id = platform.current_tenant_id())
  WITH CHECK (id = platform.current_tenant_id());

COMMIT;
