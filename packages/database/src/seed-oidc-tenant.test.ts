import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { seedOidcTenantMembership } from './seed-oidc-tenant.ts';

const tenantId = '11111111-1111-4111-8111-111111111111';
const baseInput = {
  tenantId,
  tenantKey: 'kawangware-academy',
  oidcIssuer: 'https://accounts.example.com/',
  oidcSubject: 'sub-principal-01',
  email: 'principal@school.ac.ke',
  fullName: 'School Principal',
  roleCode: 'PRINCIPAL' as const,
};

function mockPool(queries: Array<{ sql: string; params?: unknown[] }>, released: { value: boolean }): Pool {
  return {
    async query(sql: string, params?: unknown[]) {
      queries.push({ sql, params });
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      return {
        async query(sql: string, params?: unknown[]) {
          queries.push({ sql, params });
          if (sql.includes('INSERT INTO platform.tenants')) return { rows: [{ id: tenantId }], rowCount: 1 };
          if (sql.includes('INSERT INTO platform.tenant_memberships')) return { rows: [{ id: params?.[0] }], rowCount: 1 };
          return { rows: [], rowCount: 1 };
        },
        release() { released.value = true; },
      };
    },
  } as unknown as Pool;
}

test('seeds tenant and JSONB membership in one transaction-local tenant scope', async () => {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const released = { value: false };
  const result = await seedOidcTenantMembership(mockPool(queries, released), {
    ...baseInput,
    schoolIds: ['school-01'],
    assignedClassIds: ['class-01'],
    runtimeDbRole: 'schoolos_runtime',
  });

  assert.equal(released.value, true);
  assert.equal(result.tenantId, tenantId);
  assert.equal(result.oidcIssuer, 'https://accounts.example.com');
  assert.equal(result.runtimeRoleGranted, 'schoolos_runtime');
  assert.equal(queries[0].sql, 'BEGIN');
  assert.equal(queries[1].sql, "SELECT set_config('app.tenant_id', $1, true)");
  assert.deepEqual(queries[1].params, [tenantId]);
  assert.match(queries[2].sql, /INSERT INTO platform\.tenants/);
  assert.match(queries[3].sql, /INSERT INTO platform\.tenant_memberships/);
  assert.equal(queries[3].params?.[8], '["school-01"]');
  assert.equal(queries[4].sql, 'COMMIT');
  assert.match(queries[5].sql, /GRANT schoolos_app TO "schoolos_runtime"/);
});

test('rejects missing tenant UUID and invalid role before database access', async () => {
  const pool = {} as Pool;
  await assert.rejects(
    () => seedOidcTenantMembership(pool, { ...baseInput, tenantId: '' }),
    /SEED_TENANT_ID/
  );
  await assert.rejects(
    () => seedOidcTenantMembership(pool, { ...baseInput, roleCode: 'SUPERUSER' as never }),
    /Invalid SEED_ROLE_CODE/
  );
});

test('rejects unsafe runtime role names and non-HTTPS issuers', async () => {
  const pool = {} as Pool;
  await assert.rejects(
    () => seedOidcTenantMembership(pool, { ...baseInput, runtimeDbRole: 'bad; DROP TABLE tenants;--' }),
    /SEED_RUNTIME_DB_ROLE/
  );
  await assert.rejects(
    () => seedOidcTenantMembership(pool, { ...baseInput, oidcIssuer: 'http://idp.example.com' }),
    /HTTPS/
  );
});
