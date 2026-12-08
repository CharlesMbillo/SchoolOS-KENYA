import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { withTenantTransaction } from './tenant-transaction.ts';

export interface ResolvedTenantMembership {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  oidcSubject: string;
  email: string;
  fullName: string;
  role: string;
  roleLabel: string;
  schoolIds: string[];
  assignedClassIds: string[];
  linkedLearnerIds: string[];
}

export async function resolveOidcMembership(
  pool: Pool,
  issuer: string,
  subject: string,
  tenantSlug: string
): Promise<ResolvedTenantMembership | null> {
  if (!issuer || !subject || !tenantSlug) {
    return null;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.oidc_issuer', $1, true)", [issuer]);
    await client.query("SELECT set_config('app.oidc_subject', $1, true)", [subject]);
    const result = await client.query(
      `
      SELECT
        m.id AS user_id,
        m.tenant_id,
        t.tenant_key AS tenant_slug,
        t.tenant_key AS tenant_name,
        m.oidc_subject,
        m.email,
        m.full_name,
        m.role_code,
        m.role_label,
        m.school_ids,
        m.assigned_class_ids,
        m.linked_learner_ids
      FROM platform.tenant_memberships m
      JOIN platform.tenants t ON t.id = m.tenant_id
      WHERE m.oidc_issuer = $1
        AND m.oidc_subject = $2
        AND t.tenant_key = $3
        AND m.status = 'ACTIVE'
        AND t.status = 'ACTIVE'
      LIMIT 1
      `,
      [issuer, subject, tenantSlug]
    );
    await client.query('COMMIT');
    const row = result.rows[0];
    if (!row) return null;
    return {
      userId: String(row.user_id),
      tenantId: String(row.tenant_id),
      tenantSlug: String(row.tenant_slug),
      tenantName: String(row.tenant_name),
      oidcSubject: String(row.oidc_subject),
      email: String(row.email),
      fullName: String(row.full_name),
      role: String(row.role_code),
      roleLabel: String(row.role_label),
      schoolIds: Array.isArray(row.school_ids) ? row.school_ids.map(String) : [],
      assignedClassIds: Array.isArray(row.assigned_class_ids) ? row.assigned_class_ids.map(String) : [],
      linkedLearnerIds: Array.isArray(row.linked_learner_ids) ? row.linked_learner_ids.map(String) : [],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getActiveMembershipById(
  pool: Pool,
  tenantId: string,
  userId: string
): Promise<ResolvedTenantMembership | null> {
  return withTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `
      SELECT
        m.id AS user_id,
        m.tenant_id,
        t.tenant_key AS tenant_slug,
        t.tenant_key AS tenant_name,
        m.oidc_subject,
        m.email,
        m.full_name,
        m.role_code,
        m.role_label,
        m.school_ids,
        m.assigned_class_ids,
        m.linked_learner_ids
      FROM platform.tenant_memberships m
      JOIN platform.tenants t ON t.id = m.tenant_id
      WHERE m.id = $1
        AND m.status = 'ACTIVE'
        AND t.status = 'ACTIVE'
      LIMIT 1
      `,
      [userId]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      userId: String(row.user_id),
      tenantId: String(row.tenant_id),
      tenantSlug: String(row.tenant_slug),
      tenantName: String(row.tenant_name),
      oidcSubject: String(row.oidc_subject),
      email: String(row.email),
      fullName: String(row.full_name),
      role: String(row.role_code),
      roleLabel: String(row.role_label),
      schoolIds: Array.isArray(row.school_ids) ? row.school_ids.map(String) : [],
      assignedClassIds: Array.isArray(row.assigned_class_ids) ? row.assigned_class_ids.map(String) : [],
      linkedLearnerIds: Array.isArray(row.linked_learner_ids) ? row.linked_learner_ids.map(String) : [],
    };
  });
}

export async function recordOidcAuditLogin(
  pool: Pool,
  tenantId: string,
  userId: string,
  correlationId: string,
  actionCode = 'OIDC_SESSION_ISSUED'
): Promise<void> {
  const safeCorrelationUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    correlationId
  )
    ? correlationId
    : crypto.randomUUID();

  await withTenantTransaction(pool, tenantId, async (client) => {
    await client.query(
      `
      INSERT INTO platform.audit_logs (
        id,
        tenant_id,
        actor_ref,
        action_code,
        entity_type,
        entity_ref,
        correlation_id,
        metadata
      ) VALUES ($1, $2, $3, $4, 'AUTH_SESSION', $3, $5, $6::jsonb)
      `,
      [
        crypto.randomUUID(),
        tenantId,
        userId,
        actionCode,
        safeCorrelationUuid,
        JSON.stringify({ authSource: 'OIDC' }),
      ]
    );
  });
}
