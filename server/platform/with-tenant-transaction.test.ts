import assert from 'node:assert/strict';
import test from 'node:test';
import { withTenantTransaction, type PgQueryClient } from './with-tenant-transaction.ts';

test('tenant transaction sets tenant context locally and commits', async () => {
  const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
  const client: PgQueryClient = {
    async query(sql, values) { calls.push({ sql, values }); return undefined; },
  };
  const result = await withTenantTransaction(client, '10000000-0000-4000-8000-000000000001', async () => 'ok');
  assert.equal(result, 'ok');
  assert.equal(calls[0].sql, 'BEGIN');
  assert.equal(calls[1].sql, "SELECT set_config('app.tenant_id', $1, true)");
  assert.deepEqual(calls[1].values, ['10000000-0000-4000-8000-000000000001']);
  assert.equal(calls[2].sql, 'COMMIT');
});

test('tenant transaction rolls back failed work', async () => {
  const calls: string[] = [];
  const client: PgQueryClient = { async query(sql) { calls.push(sql); return undefined; } };
  await assert.rejects(
    withTenantTransaction(client, '10000000-0000-4000-8000-000000000001', async () => {
      throw new Error('domain write failed');
    }),
    /domain write failed/,
  );
  assert.deepEqual(calls, ['BEGIN', "SELECT set_config('app.tenant_id', $1, true)", 'ROLLBACK']);
});

test('tenant transaction rejects malformed tenant identifiers before opening transaction', async () => {
  const calls: string[] = [];
  const client: PgQueryClient = { async query(sql) { calls.push(sql); return undefined; } };
  await assert.rejects(withTenantTransaction(client, 'not-a-uuid', async () => null), /valid tenant UUID/);
  assert.deepEqual(calls, []);
});
