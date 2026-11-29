-- SchoolOS P0: protect tenant directory records with the same fail-closed tenant context.
-- Tenant bootstrap/provisioning must use a separately controlled privileged service/role.
BEGIN;

ALTER TABLE platform.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_directory_isolation ON platform.tenants;
CREATE POLICY tenant_directory_isolation ON platform.tenants
  USING (id = platform.current_tenant_id())
  WITH CHECK (id = platform.current_tenant_id());

COMMIT;
