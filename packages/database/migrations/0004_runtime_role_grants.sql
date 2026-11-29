-- Create a non-login role; provision credentials/LOGIN outside migrations.
-- Run migrations as the dedicated owner. Runtime credentials must never be migration credentials.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    CREATE ROLE schoolos_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END;
$$;

ALTER ROLE schoolos_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
-- CONNECT must be granted by the deployment provisioner for the actual database name.
GRANT USAGE ON SCHEMA platform, finance, payments, attendance TO schoolos_app;
GRANT SELECT ON platform.tenants TO schoolos_app;
GRANT SELECT, INSERT ON platform.audit_logs, platform.outbox_events,
  finance.journal_lines, payments.payment_events, attendance.attendance_events
  TO schoolos_app;
GRANT SELECT, INSERT, UPDATE ON platform.outbox_delivery TO schoolos_app;
GRANT EXECUTE ON FUNCTION platform.current_tenant_id() TO schoolos_app;

COMMIT;
