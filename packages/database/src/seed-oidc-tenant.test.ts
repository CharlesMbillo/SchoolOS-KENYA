import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { seedOidcTenantMembership } from './seed-oidc-tenant.ts';

test('seedOidcTenantMembership sets app.tenant_id before inserting into FORCE RLS tables', async () => {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  let released = false;

  const mockPool = {
    async query(sql: string, params?: unknown[]) {
      queries.push({ sql, params });
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      return {
        async query(sql: string, params?: unknown[]) {
          queries.push({ sql, params });
          if (sql.includes('RETURNING id')) {
            return { rows: [{ id: params?.[0] }], rowCount: 1 };
          }
          return { rows: [], rowCount: 1 };
        },
        release() {
          released = true;
        },
      };
    },
  } as unknown as Pool;

  const tenantId = '11111111-1111-4111-8111-111111111111';
  const result = await seedOidcTenantMembership(mockPool, {
    tenantId,
    tenantKey: 'kawangware-academy',
    oidcIssuer: 'https://accounts.example.com/',
    oidcSubject: 'sub-principal-01',
    email: 'principal@kawangware.ac.ke',
    fullName: 'Dr. Wanjiku',
    roleCode: 'PRINCIPAL',
    schoolIds: ['school-01'],
    runtimeDbRole: 'schoolos_runtime',
  });

  assert.equal(released, true);
  assert.equal(result.tenantId, tenantId);
  assert.equal(result.oidcIssuer, 'https://accounts.example.com');
  assert.equal(result.runtimeRoleGranted, 'schoolos_runtime');

  assert.match(queries[0].sql, /GRANT schoolos_app TO "schoolos_runtime"/);
  assert.equal(queries[1].sql, 'BEGIN');
  assert.equal(queries[2].sql, "SELECT set_config('app.tenant_id', $1, true)");
  assert.deepEqual(queries[2].params, [tenantId]);
  assert.match(queries[3].sql, /INSERT INTO platform\.tenants/);
  assert.match(queries[4].sql, /INSERT INTO platform\.tenant_memberships/);
  assert.equal(queries[4].params?.[8], '["school-01"]');
  assert.equal(queries[5].sql, 'COMMIT');
});

test('seedOidcTenantMembership rejects invalid role codes and unsafe runtime role names', async () => {
  const mockPool = {} as Pool;
  await assert.rejects(
    () =>
      seedOidcTenantMembership(mockPool, {
        tenantKey: 'test-school',
        oidcIssuer: 'https://idp.example.com',
        oidcSubject: 'sub-1',
        email: 'admin@test.ke',
        fullName: 'Admin User',
        roleCode: 'SUPERUSER' as never,
      }),
    /Invalid SEED_ROLE_CODE/
  );

  await assert.rejects(
    () =>
      seedOidcTenantMembership(mockPool, {
        tenantKey: 'test-school',
        oidcIssuer: 'https://idp.example.com',
        oidcSubject: 'sub-1',
        email: 'admin@test.ke',
        fullName: 'Admin User',
        roleCode: 'PRINCIPAL',
        runtimeDbRole: 'bad; DROP TABLE tenants;--',
      }),
    /Invalid SEED_RUNTIME_DB_ROLE/
  );
});
