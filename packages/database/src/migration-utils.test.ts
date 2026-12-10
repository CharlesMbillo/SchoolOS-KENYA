import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { matchesAppliedChecksum, migrationChecksum, stripMigrationTransaction } from './migration-utils.js';

const roleMigrationName = '0004_runtime_role_grants.sql';
const legacyRoleChecksum = 'a52880849a72e3da9fa7e1c950f492f3c9fd2f777d3c486a21243d640caf0bf3';

test('strips transaction wrappers even when preceded by comments', () => {
  const sql = '-- migration comment\nBEGIN;\nSELECT 1;\nCOMMIT;\n';
  assert.equal(stripMigrationTransaction(sql), '-- migration comment\n\nSELECT 1;\n\n');
});

test('rejects missing or duplicate transaction wrappers', () => {
  assert.throws(() => stripMigrationTransaction('SELECT 1;'), /exactly one/);
  assert.throws(() => stripMigrationTransaction('BEGIN;\nBEGIN;\nCOMMIT;'), /exactly one/);
});

test('accepts only the documented legacy checksum for the repaired role migration', async () => {
  const sql = await readFile(new URL('../migrations/0004_runtime_role_grants.sql', import.meta.url), 'utf8');
  assert.equal(matchesAppliedChecksum(roleMigrationName, sql, migrationChecksum(sql)), true);
  assert.equal(matchesAppliedChecksum(roleMigrationName, sql, legacyRoleChecksum), true);
  assert.equal(matchesAppliedChecksum(roleMigrationName, `${sql}\n-- changed`, legacyRoleChecksum), false);
  assert.equal(matchesAppliedChecksum('0005_identity_memberships.sql', sql, legacyRoleChecksum), false);
});
