-- Create a non-login role; provision credentials/LOGIN outside migrations.
-- Run migrations as the dedicated owner. Runtime credentials must never be migration credentials.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schoolos_app') THEN
    CREATE ROLE schoolos_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS;
  END IF;
END;
$$;

-- The migration identity has CREATEROLE but is deliberately not a superuser.
-- CREATE ROLE above establishes these attributes for a new role. Do not ALTER ROLE
-- here: PostgreSQL reserves changes to the SUPERUSER attribute for a superuser.
-- Fail closed if a pre-existing role does not satisfy the runtime-role boundary.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_roles
     WHERE rolname = 'schoolos_app'
       AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolcanlogin)
  ) THEN
    RAISE EXCEPTION 'schoolos_app must remain NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE and NOBYPASSRLS';
  END IF;
END;
$$;
-- CONNECT must be granted by the deployment provisioner for the actual database name.
GRANT USAGE ON SCHEMA platform, finance, payments, attendance TO schoolos_app;
GRANT SELECT ON platform.tenants TO schoolos_app;
GRANT SELECT, INSERT ON platform.audit_logs, platform.outbox_events,
  finance.journal_lines, payments.payment_events, attendance.attendance_events
  TO schoolos_app;
GRANT SELECT, INSERT, UPDATE ON platform.outbox_delivery TO schoolos_app;
GRANT EXECUTE ON FUNCTION platform.current_tenant_id() TO schoolos_app;

COMMIT;
