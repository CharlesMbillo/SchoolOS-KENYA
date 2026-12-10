import { createHash } from 'node:crypto';

const roleMigration = '0004_runtime_role_grants.sql';
const legacyRoleChecksum = 'a52880849a72e3da9fa7e1c950f492f3c9fd2f777d3c486a21243d640caf0bf3';
const neonRoleChecksum = '5341a96b8a0b4f2b18531f16325252f76c0b7c6b7f89b0c9d5aeab1955d0d1e1';

export function migrationChecksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export function matchesAppliedChecksum(name: string, sql: string, appliedChecksum: string): boolean {
  const currentChecksum = migrationChecksum(sql);
  return appliedChecksum === currentChecksum || (
    name === roleMigration && currentChecksum === neonRoleChecksum && appliedChecksum === legacyRoleChecksum
  );
}

export function stripMigrationTransaction(sql: string): string {
  const begin = [...sql.matchAll(/^[ \t]*BEGIN[ \t]*;[ \t]*$/gim)];
  const commit = [...sql.matchAll(/^[ \t]*COMMIT[ \t]*;[ \t]*$/gim)];
  if (begin.length !== 1 || commit.length !== 1 || begin[0].index! >= commit[0].index!) {
    throw new Error('Migration must contain exactly one ordered BEGIN/COMMIT wrapper');
  }
  return sql.replace(/^[ \t]*BEGIN[ \t]*;[ \t]*$/im, '').replace(/^[ \t]*COMMIT[ \t]*;[ \t]*$/im, '');
}
