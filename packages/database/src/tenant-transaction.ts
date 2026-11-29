import type { Pool, PoolClient } from 'pg';

export type TenantTransaction = (client: PoolClient) => Promise<unknown>;

/**
 * Executes all tenant work on one checked-out connection and one transaction.
 * set_config(..., true) is transaction-local and cannot leak across pooled requests.
 * Tenant ID must come from trusted server-side membership resolution, never request body.
 */
export async function withTenantTransaction<T>(
  pool: Pool,
  tenantId: string,
  work: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
    throw new Error('A valid, server-resolved tenant UUID is required');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
