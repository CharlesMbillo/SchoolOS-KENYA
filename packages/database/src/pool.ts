import { Pool, type PoolConfig } from 'pg';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function createDatabasePool(overrides: PoolConfig = {}): Pool {
  const connectionString = required('DATABASE_URL');
  const max = Number(process.env.DB_POOL_MAX ?? 10);
  if (!Number.isInteger(max) || max < 1 || max > 50) {
    throw new Error('DB_POOL_MAX must be an integer between 1 and 50');
  }
  return new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: 'schoolos-api',
    ...overrides,
  });
}
