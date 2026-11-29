export interface PgQueryClient {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
}

/**
 * Execute one tenant-scoped unit of work on a single PostgreSQL connection.
 * Tenant context is transaction-local so pooled connections cannot leak scope.
 * The caller owns connection acquisition/release and maps authenticated identity
 * to tenant membership before invoking this function.
 */
export async function withTenantTransaction<T>(
  client: PgQueryClient,
  tenantId: string,
  work: (transaction: PgQueryClient) => Promise<T>,
): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
    throw new Error('A valid tenant UUID is required.');
  }

  await client.query('BEGIN');
  try {
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
