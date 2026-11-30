import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import { REQUIRED_MIGRATIONS, validatePreflightEnvironment } from './preflight-prod.ts';

const validEnv = {
  NODE_ENV: 'production',
  ENABLE_DEMO_AUTH: 'false',
  SESSION_SECRET: 's'.repeat(48),
  DATABASE_URL: 'postgres://runtime:runtime-pass@db.example.com/schoolos?sslmode=require',
  MIGRATION_DATABASE_URL: 'postgres://migrator:migrator-pass@db.example.com/schoolos?sslmode=require',
  OIDC_ISSUER_URL: 'https://accounts.example.com/',
  OIDC_CLIENT_ID: 'schoolos-client',
  OIDC_CLIENT_SECRET: 'oidc-client-secret',
  OIDC_REDIRECT_URI: 'https://schoolos.example.com/api/v1/auth/oidc/callback',
};

test('preflight migration list matches repository migration filenames', async () => {
  const dir = new URL('../packages/database/migrations/', import.meta.url);
  const actual = (await readdir(dir)).filter((name) => /^\d+_[a-z0-9_-]+\.sql$/.test(name)).sort();
  assert.deepEqual(REQUIRED_MIGRATIONS, actual);
});

test('preflight accepts production config only with separate DB credentials and exact OIDC callback', () => {
  assert.doesNotThrow(() => validatePreflightEnvironment(validEnv));
});

test('preflight rejects demo auth, missing migration credentials, and incorrect callback paths', () => {
  assert.throws(() => validatePreflightEnvironment({ ...validEnv, ENABLE_DEMO_AUTH: 'true' }), /synthetic demo authentication/);
  assert.throws(() => validatePreflightEnvironment({ ...validEnv, MIGRATION_DATABASE_URL: '' }), /MIGRATION_DATABASE_URL/);
  assert.throws(() => validatePreflightEnvironment({ ...validEnv, OIDC_REDIRECT_URI: 'https://schoolos.example.com/callback' }), /OIDC_REDIRECT_URI/);
});
