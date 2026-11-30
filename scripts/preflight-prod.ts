import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { assertRuntimeSecurityConfig } from '../server/security/auth-policy.ts';
import { loadOidcConfigFromEnv, OidcIdentityAdapter } from '../server/security/oidc-adapter.ts';

export const REQUIRED_MIGRATIONS = [
  '0001_platform_tenant_security.sql',
  '0002_outbox_delivery_state.sql',
  '0003_tenant_directory_rls.sql',
  '0004_runtime_role_grants.sql',
  '0005_identity_memberships.sql',
] as const;

export function validatePreflightEnvironment(env: Record<string, string | undefined>): void {
  const productionEnv = { ...env, NODE_ENV: 'production' };
  const oidcConfig = loadOidcConfigFromEnv(productionEnv);
  assertRuntimeSecurityConfig(productionEnv, Boolean(oidcConfig));
  if (!oidcConfig) throw new Error('OIDC and DATABASE_URL environment variables must be configured.');
  if (!productionEnv.MIGRATION_DATABASE_URL?.trim()) {
    throw new Error('MIGRATION_DATABASE_URL is required for migration verification; do not grant the runtime role access to migration metadata.');
  }
  if (productionEnv.DATABASE_URL === productionEnv.MIGRATION_DATABASE_URL) {
    throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must use separate least-privilege credentials.');
  }
  const redirect = new URL(oidcConfig.redirectUri);
  if (redirect.pathname !== '/api/v1/auth/oidc/callback') {
    throw new Error('OIDC_REDIRECT_URI must end with /api/v1/auth/oidc/callback.');
  }
}

export async function runPreflight(env: Record<string, string | undefined> = process.env): Promise<void> {
  validatePreflightEnvironment(env);
  const productionEnv = { ...env, NODE_ENV: 'production' };
  const oidcConfig = loadOidcConfigFromEnv(productionEnv)!;
  process.stdout.write('[PASS] Production security policy and OIDC configuration validated.\n');

  const migrationsDir = fileURLToPath(new URL('../packages/database/migrations/', import.meta.url));
  const migrationFiles = (await readdir(migrationsDir))
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/.test(name))
    .sort();
  if (JSON.stringify(migrationFiles) !== JSON.stringify(REQUIRED_MIGRATIONS)) {
    throw new Error(`Migration files differ from the preflight contract. Found: ${migrationFiles.join(', ')}`);
  }

  const adapter = new OidcIdentityAdapter(oidcConfig);
  const discovery = await adapter.getDiscovery();
  const keys = await adapter.getJwks(true);
  process.stdout.write(`[PASS] OIDC Discovery (${discovery.issuer}) and JWKS (${keys.length} signing keys) verified.\n`);

  const runtimePool = new Pool({ connectionString: productionEnv.DATABASE_URL, max: 1, application_name: 'schoolos-prod-preflight-runtime' });
  try {
    const roleRes = await runtimePool.query<{
      role_name: string;
      is_superuser: boolean;
      can_create_db: boolean;
      can_create_role: boolean;
      bypasses_rls: boolean;
      member_of_app_role: boolean;
      can_use_app_role: boolean;
    }>(`
      SELECT current_user AS role_name,
             r.rolsuper AS is_superuser,
             r.rolcreatedb AS can_create_db,
             r.rolcreaterole AS can_create_role,
             r.rolbypassrls AS bypasses_rls,
             pg_has_role(current_user, 'schoolos_app', 'MEMBER') AS member_of_app_role,
             pg_has_role(current_user, 'schoolos_app', 'USAGE') AS can_use_app_role
        FROM pg_roles r
       WHERE r.rolname = current_user
    `);
    const role = roleRes.rows[0];
    if (!role) throw new Error('Unable to inspect runtime database role.');
    if (role.is_superuser || role.can_create_db || role.can_create_role || role.bypasses_rls || !role.member_of_app_role || !role.can_use_app_role) {
      throw new Error(`Runtime DB role "${role.role_name}" failed least-privilege/RLS checks.`);
    }
    const rlsRes = await runtimePool.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'platform' AND c.relname IN ('tenants', 'tenant_memberships')
    `);
    for (const table of ['tenants', 'tenant_memberships']) {
      const row = rlsRes.rows.find((item) => item.relname === table);
      if (!row?.relrowsecurity || !row.relforcerowsecurity) {
        throw new Error(`RLS is not enabled and forced for platform.${table}.`);
      }
    }
    process.stdout.write(`[PASS] Runtime role ${role.role_name} inherits schoolos_app without BYPASSRLS; tenant RLS is forced.\n`);
  } finally {
    await runtimePool.end();
  }

  // Migration metadata stays private to the migration credential; never grant it to runtime.
  const migrationPool = new Pool({ connectionString: productionEnv.MIGRATION_DATABASE_URL, max: 1, application_name: 'schoolos-prod-preflight-migrations' });
  try {
    const result = await migrationPool.query<{ version: string }>(
      'SELECT version FROM platform.schema_migrations ORDER BY version ASC'
    );
    const applied = new Set(result.rows.map((row) => row.version));
    const missing = REQUIRED_MIGRATIONS.filter((migration) => !applied.has(migration));
    if (missing.length) throw new Error(`Missing PostgreSQL migrations: ${missing.join(', ')}`);
    process.stdout.write(`[PASS] Applied migrations verified (${REQUIRED_MIGRATIONS.length}/5).\n`);
  } finally {
    await migrationPool.end();
  }
  process.stdout.write('Production pre-flight checks PASSED. This does not certify PostgreSQL persistence for prototype domain modules.\n');
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fileURLToPath(import.meta.url) === entry || process.argv[1]?.endsWith('/preflight-prod.ts') === true;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  runPreflight().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[FAIL] Production pre-flight failed: ${message}\n`);
    process.exitCode = 1;
  });
}
