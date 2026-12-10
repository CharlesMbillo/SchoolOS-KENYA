import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOidcMembership } from './identity-repository.ts';

test('resolves only the requested active school membership for the verified identity', async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (sql.includes('FROM platform.tenant_memberships')) {
        assert.match(sql, /t\.tenant_key = \$3/);
        assert.match(sql, /m\.status = 'ACTIVE'/);
        assert.match(sql, /t\.status = 'ACTIVE'/);
        const allowed = values?.[0] === 'https://idp.example' && values?.[1] === 'verified-subject' && values?.[2] === 'acacia-ridge';
        return { rows: allowed ? [{ user_id: 'user-1', tenant_id: 'tenant-1', tenant_slug: 'acacia-ridge', tenant_name: 'Acacia', oidc_subject: 'verified-subject', email: 'user@example.com', full_name: 'Example', role_code: 'TEACHER', role_label: 'Teacher', school_ids: [], assigned_class_ids: [], linked_learner_ids: [] }] : [] };
      }
      return { rows: [] };
    },
    release() {},
  };
  const pool = { async connect() { return client; } } as never;
  const allowed = await resolveOidcMembership(pool, 'https://idp.example', 'verified-subject', 'acacia-ridge');
  assert.equal(allowed?.tenantSlug, 'acacia-ridge');
  assert.equal(await resolveOidcMembership(pool, 'https://idp.example', 'verified-subject', 'coastline-prep'), null);
  assert.equal(await resolveOidcMembership(pool, 'https://idp.example', 'other-subject', 'acacia-ridge'), null);
  assert.equal(await resolveOidcMembership(pool, 'https://idp.example', 'verified-subject', ''), null);
  assert.ok(calls.some((call) => call.sql.includes("set_config('app.oidc_subject'")));
});
