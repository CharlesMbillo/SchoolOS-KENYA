import test from 'node:test';
import assert from 'node:assert/strict';
import { withTenantTransaction } from './tenant-transaction.ts';

const tenant = '10000000-0000-4000-8000-000000000001';

function fakePool(failAt?: string) {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  let released = false;
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (sql === failAt) throw new Error('simulated database failure');
      return { rows: [], rowCount: 0 };
    },
    release() { released = true; },
  };
  return {
    calls,
    get released() { return released; },
    pool: { async connect() { return client; } } as never,
  };
}

test('tenant context is set transaction-locally on the checked-out connection', async () => {
  const fake = fakePool();
  const result = await withTenantTransaction(fake.pool, tenant, async (client) => {
    await client.query('SELECT 1');
    return 'ok';
  });
  assert.equal(result, 'ok');
  assert.deepEqual(fake.calls.map((c) => c.sql), [
    'BEGIN',
    "SELECT set_config('app.tenant_id', $1, true)",
    'SELECT 1',
    'COMMIT',
  ]);
  assert.deepEqual(fake.calls[1].values, [tenant]);
  assert.equal(fake.released, true);
});

test('failed work rolls back and releases the connection', async () => {
  const fake = fakePool('SELECT broken');
  await assert.rejects(
    withTenantTransaction(fake.pool, tenant, async (client) => {
      await client.query('SELECT broken');
      return undefined;
    }),
    /simulated database failure/
  );
  assert.equal(fake.calls.at(-1)?.sql, 'ROLLBACK');
  assert.equal(fake.released, true);
});

test('invalid tenant IDs are rejected before acquiring a connection', async () => {
  let acquired = false;
  const pool = { async connect() { acquired = true; throw new Error('should not connect'); } } as never;
  await assert.rejects(withTenantTransaction(pool, 'not-a-uuid', async () => undefined), /valid, server-resolved tenant UUID/);
  assert.equal(acquired, false);
});
