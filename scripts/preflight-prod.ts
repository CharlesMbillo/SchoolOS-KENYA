import { Pool } from 'pg';
import { assertRuntimeSecurityConfig } from '../server/security/auth-policy.ts';
import { loadOidcConfigFromEnv, OidcIdentityAdapter } from '../server/security/oidc-adapter.ts';

const REQUIRED_MIGRATIONS = [
  '0001_platform_tenant_security.sql',
  '0002_outbox_delivery_state.sql',
  '0003_tenant_directory_rls.sql',
  '0004_runtime_role_grants.sql',
  '0005_identity_memberships.sql',
  '0006_attendance_client_event_id.sql',
];

async function runPreflight() {
  const env = { ...process.env, NODE_ENV: 'production', VERCEL_ENV: 'production' };
  const oidcConfig = loadOidcConfigFromEnv(env);
  assertRuntimeSecurityConfig(env, Boolean(oidcConfig));

  if (!oidcConfig) {
    throw new Error('OIDC and DATABASE_URL environment variables must be configured.');
  }

  process.stdout.write('[PASS] Runtime security policy & OIDC env config validated.\n');

  const adapter = new OidcIdentityAdapter(oidcConfig);
  const discovery = await adapter.getDiscovery();
  const keys = await adapter.getJwks(true);
  process.stdout.write(
    `[PASS] OIDC discovery (${discovery.issuer}) & JWKS verified (${keys.length} signing key(s)).\n`
  );

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1,
    application_name: 'schoolos-prod-preflight',
  });

  try {
    const roleRes = await pool.query<{
      role_name: string;
      is_superuser: boolean;
      can_create_db: boolean;
      can_create_role: boolean;
      bypasses_rls: boolean;
      member_of_app_role: boolean;
    }>(`
      SELECT current_user AS role_name,
             rolsuper AS is_superuser,
             rolcreatedb AS can_create_db,
             rolcreaterole AS can_create_role,
             rolbypassrls AS bypasses_rls,
             pg_has_role(current_user, 'schoolos_app', 'MEMBER') AS member_of_app_role
        FROM pg_roles
       WHERE rolname = current_user
    `);
    const role = roleRes.rows[0];
    if (!role) throw new Error('Unable to inspect runtime database role.');
    if (
      role.is_superuser ||
      role.can_create_db ||
      role.can_create_role ||
      role.bypasses_rls ||
      !role.member_of_app_role
    ) {
      throw new Error(`Runtime DB role "${role.role_name}" failed least-privilege/RLS check.`);
    }
    process.stdout.write(`[PASS] PostgreSQL runtime role "${role.role_name}" verified (NOBYPASSRLS + schoolos_app).\n`);

    const migRes = await pool.query<{ version: string }>(
      'SELECT version FROM platform.schema_migrations ORDER BY version ASC'
    );
    const applied = new Set(migRes.rows.map((r) => r.version));
    const missing = REQUIRED_MIGRATIONS.filter((m) => !applied.has(m));
    if (missing.length > 0) {
      throw new Error(`Missing PostgreSQL migrations: ${missing.join(', ')}`);
    }
    process.stdout.write(`[PASS] Applied migrations verified (${REQUIRED_MIGRATIONS.length}/${REQUIRED_MIGRATIONS.length}).\n`);
  } finally {
    await pool.end();
  }

  process.stdout.write('Production pre-flight checks PASSED — ready for Vercel redeploy.\n');
}

runPreflight().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[FAIL] Production pre-flight failed: ${msg}\n`);
  process.exit(1);
});
