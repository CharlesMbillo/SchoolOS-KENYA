import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const root = fileURLToPath(new URL('../migrations/', import.meta.url));
const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString) throw new Error('MIGRATION_DATABASE_URL is required; never use the runtime role for migrations');

const pool = new Pool({ connectionString, max: 1, application_name: 'schoolos-migrator' });
const lockKey = '7363686f6f6c6f73'; // stable advisory-lock namespace
try {
  const client = await pool.connect();
  try {
    await client.query('CREATE SCHEMA IF NOT EXISTS platform');
    await client.query('SELECT pg_advisory_lock($1::bigint)', [BigInt('0x' + lockKey).toString()]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS platform.schema_migrations (
        version text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const names = (await readdir(root)).filter((name) => /^\\d+_[a-z0-9_-]+\\.sql$/.test(name)).sort();
    for (const name of names) {
      const sql = await readFile(join(root, name), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query('SELECT checksum FROM platform.schema_migrations WHERE version = $1', [name]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) throw new Error(`Applied migration checksum changed: ${name}`);
        continue;
      }
      // Migration files are authored with explicit BEGIN/COMMIT. Strip those wrappers
      // so the runner can atomically apply SQL and record its checksum together.
      const transactionalSql = sql.replace(/^\\s*BEGIN\\s*;\\s*/i, '').replace(/\\s*COMMIT\\s*;\\s*$/i, '');
      await client.query('BEGIN');
      try {
        await client.query(transactionalSql);
        await client.query('INSERT INTO platform.schema_migrations(version, checksum) VALUES ($1, $2)', [name, checksum]);
        await client.query('COMMIT');
        process.stdout.write(`applied ${name}\\n`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    try { await client.query('SELECT pg_advisory_unlock($1::bigint)', [BigInt('0x' + lockKey).toString()]); } finally { client.release(); }
  }
} finally {
  await pool.end();
}
