import crypto from 'node:crypto';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { withTenantTransaction } from './tenant-transaction.ts';

export const ALLOWED_MEMBERSHIP_ROLES = [
  'PRINCIPAL',
  'SCHOOL_ADMIN',
  'BURSAR',
  'FINANCE_APPROVER',
  'TEACHER',
  'SERVICE_DESK',
  'DPO_AUDITOR',
  'QUEUE_ATTENDANT',
  'PARENT',
] as const;

export type AllowedMembershipRole = (typeof ALLOWED_MEMBERSHIP_ROLES)[number];

export interface SeedOidcTenantInput {
  /** Choose and preserve this UUID so rerunning the seeder is idempotent. */
  tenantId: string;
  tenantKey: string;
  oidcIssuer: string;
  oidcSubject: string;
  email: string;
  fullName: string;
  roleCode: AllowedMembershipRole;
  roleLabel?: string;
  schoolIds?: string[];
  assignedClassIds?: string[];
  linkedLearnerIds?: string[];
  /** Optional; the migration connection must be authorized to grant this role. */
  runtimeDbRole?: string;
}

export interface SeedOidcTenantResult {
  tenantId: string;
  membershipId: string;
  tenantKey: string;
  oidcIssuer: string;
  roleCode: AllowedMembershipRole;
  runtimeRoleGranted: string | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PG_IDENT_RE = /^[a-z_][a-z0-9_]*$/i;

function normalizeIssuer(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('SEED_OIDC_ISSUER (or OIDC_ISSUER_URL) is required.');
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:') {
    throw new Error('SEED_OIDC_ISSUER must use HTTPS.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function validateStringArray(name: string, values: string[] | undefined): string[] {
  if (values === undefined) return [];
  if (!Array.isArray(values) || values.some((value) => typeof value !== 'string' || !value.trim())) {
    throw new Error(`${name} must be an array of non-empty strings.`);
  }
  return values.map((value) => value.trim());
}

export async function seedOidcTenantMembership(
  pool: Pool,
  input: SeedOidcTenantInput
): Promise<SeedOidcTenantResult> {
  const tenantId = input.tenantId?.trim();
  if (!tenantId || !UUID_RE.test(tenantId)) {
    throw new Error('SEED_TENANT_ID must be a stable, valid UUID.');
  }
  const tenantKey = input.tenantKey.trim();
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(tenantKey)) {
    throw new Error('SEED_TENANT_KEY must be 2–63 lowercase letters, digits, or hyphens.');
  }
  const oidcIssuer = normalizeIssuer(input.oidcIssuer);
  const oidcSubject = input.oidcSubject.trim();
  if (!oidcSubject) throw new Error('SEED_OIDC_SUBJECT must match the provider ID-token sub claim.');
  const email = input.email.trim();
  if (!email) throw new Error('SEED_USER_EMAIL is required.');
  const fullName = input.fullName.trim();
  if (!fullName) throw new Error('SEED_USER_NAME is required.');
  if (!ALLOWED_MEMBERSHIP_ROLES.includes(input.roleCode)) {
    throw new Error(`Invalid SEED_ROLE_CODE "${input.roleCode}". Must be one of: ${ALLOWED_MEMBERSHIP_ROLES.join(', ')}`);
  }
  const runtimeDbRole = input.runtimeDbRole?.trim() || undefined;
  if (runtimeDbRole && (!PG_IDENT_RE.test(runtimeDbRole) || runtimeDbRole === 'schoolos_app')) {
    throw new Error('SEED_RUNTIME_DB_ROLE must be a safe login-role name other than schoolos_app.');
  }

  const schoolIds = validateStringArray('SEED_SCHOOL_IDS', input.schoolIds);
  const assignedClassIds = validateStringArray('SEED_ASSIGNED_CLASS_IDS', input.assignedClassIds);
  const linkedLearnerIds = validateStringArray('SEED_LINKED_LEARNER_IDS', input.linkedLearnerIds);
  const membershipId = crypto.randomUUID();
  const roleLabel = input.roleLabel?.trim() || input.roleCode;

  // Both tenant and membership writes require the exact same transaction-local RLS scope.
  const persistedMembershipId = await withTenantTransaction(pool, tenantId, async (client) => {
    const tenant = await client.query<{ id: string }>(
      `INSERT INTO platform.tenants (id, tenant_key, status)
       VALUES ($1::uuid, $2, 'ACTIVE')
       ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
       WHERE platform.tenants.tenant_key = EXCLUDED.tenant_key
       RETURNING id`,
      [tenantId, tenantKey]
    );
    if (tenant.rowCount !== 1) {
      throw new Error('Tenant UUID already exists with a different tenant key.');
    }

    const membership = await client.query<{ id: string }>(
      `INSERT INTO platform.tenant_memberships (
         id, tenant_id, oidc_issuer, oidc_subject, email, full_name,
         role_code, role_label, school_ids, assigned_class_ids,
         linked_learner_ids, status
       ) VALUES (
         $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8,
         $9::jsonb, $10::jsonb, $11::jsonb, 'ACTIVE'
       )
       ON CONFLICT (oidc_issuer, oidc_subject, tenant_id) DO UPDATE SET
         email = EXCLUDED.email,
         full_name = EXCLUDED.full_name,
         role_code = EXCLUDED.role_code,
         role_label = EXCLUDED.role_label,
         school_ids = EXCLUDED.school_ids,
         assigned_class_ids = EXCLUDED.assigned_class_ids,
         linked_learner_ids = EXCLUDED.linked_learner_ids,
         status = 'ACTIVE',
         updated_at = now()
       RETURNING id`,
      [
        membershipId,
        tenantId,
        oidcIssuer,
        oidcSubject,
        email,
        fullName,
        input.roleCode,
        roleLabel,
        JSON.stringify(schoolIds),
        JSON.stringify(assignedClassIds),
        JSON.stringify(linkedLearnerIds),
      ]
    );
    if (membership.rowCount !== 1) throw new Error('OIDC membership insert did not return an ID.');
    return membership.rows[0].id;
  });

  // Grant only after the data transaction succeeds; the migration login needs grant authority.
  if (runtimeDbRole) {
    await pool.query(`GRANT schoolos_app TO "${runtimeDbRole}"`);
  }

  return {
    tenantId,
    membershipId: String(persistedMembershipId),
    tenantKey,
    oidcIssuer,
    roleCode: input.roleCode,
    runtimeRoleGranted: runtimeDbRole ?? null,
  };
}

function parseCsvEnv(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(',').map((value) => value.trim()).filter(Boolean);
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(entry);
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  const migrationUrl = process.env.MIGRATION_DATABASE_URL;
  if (!migrationUrl) {
    throw new Error('MIGRATION_DATABASE_URL is required; never seed using the runtime database credential.');
  }
  const pool = new Pool({ connectionString: migrationUrl, max: 1, application_name: 'schoolos-oidc-seeder' });
  try {
    const result = await seedOidcTenantMembership(pool, {
      tenantId: process.env.SEED_TENANT_ID || '',
      tenantKey: process.env.SEED_TENANT_KEY || '',
      oidcIssuer: process.env.SEED_OIDC_ISSUER || process.env.OIDC_ISSUER_URL || '',
      oidcSubject: process.env.SEED_OIDC_SUBJECT || '',
      email: process.env.SEED_USER_EMAIL || '',
      fullName: process.env.SEED_USER_NAME || '',
      roleCode: (process.env.SEED_ROLE_CODE || 'PRINCIPAL') as AllowedMembershipRole,
      roleLabel: process.env.SEED_ROLE_LABEL,
      schoolIds: parseCsvEnv(process.env.SEED_SCHOOL_IDS),
      assignedClassIds: parseCsvEnv(process.env.SEED_ASSIGNED_CLASS_IDS),
      linkedLearnerIds: parseCsvEnv(process.env.SEED_LINKED_LEARNER_IDS),
      runtimeDbRole: process.env.SEED_RUNTIME_DB_ROLE,
    });
    // Avoid logging the OIDC subject or email; keep output to provisioning identifiers.
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await pool.end();
  }
}
