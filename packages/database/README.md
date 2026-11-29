# SchoolOS database package

M0 establishes a PostgreSQL tenant-security and immutable-event foundation.

## Migration contract

- Tenant-owned relations carry a non-null `tenant_id`, a tenant-scoped `UNIQUE (tenant_id, id)`, and composite tenant foreign keys for every tenant-owned parent reference.
- Request/worker transactions must set tenant context with `SET LOCAL app.tenant_id = '<uuid>'` before accessing tenant-owned relations. Never use session-wide `SET` with pooled connections.
- `platform.current_tenant_id()` returns NULL when context is absent; forced RLS then returns no rows and rejects writes.
- `platform.tenants` and protected tenant-owned relations have RLS enabled and forced by migrations.
- The application database role must not own protected tables and must not have `BYPASSRLS`.
- Money is `numeric(18,2)`; API serialization is decimal strings. All temporal instants are `timestamptz`.
- Audit, outbox, journal-line, payment-event and attendance-event rows are append-only. Corrections use compensating events, not mutation.

## Migration execution gate

Apply migrations with a dedicated migration owner. Provision a separate least-privilege runtime role outside the migration owner account. Run `packages/database/tests/tenant-rls.test.sql` with psql and `-v app_role=<runtime-role>`. The runtime role must have only the required grants, must not own protected tables and must not have `BYPASSRLS`.

This smoke test verifies tenant catalogue isolation only. It is not the complete L1-L4 schema lint or negative cross-tenant suite for all domain tables. No PostgreSQL instance or role credentials are embedded in this repository, so execution evidence must be attached by CI/deployment.

The current Express `SchoolOsStore` remains in-memory. These migrations are not yet wired to a migration runner or domain repositories; PostgreSQL is not yet the authoritative runtime store.

## PII boundary

Event payloads and metadata must contain allow-listed, tokenized references only. Do not write learner names, dates of birth, phone numbers, free-text notes, guardian data or raw provider payloads to audit/outbox events or logs. Store raw provider evidence in a separately governed encrypted vault and reference it by opaque ID and content hash.
