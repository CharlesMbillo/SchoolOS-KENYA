# SchoolOS database package

## Migration contract

- Tenant-owned relations carry a non-null `tenant_id`, a tenant-scoped `UNIQUE (tenant_id, id)`, and composite tenant foreign keys for every tenant-owned parent reference.
- Request/worker transactions must set tenant context transaction-locally with `set_config('app.tenant_id', $1, true)` before accessing tenant-owned relations. Never use session-wide `SET` with pooled connections.
- `platform.current_tenant_id()` returns NULL when context is absent; forced RLS then returns no rows and rejects writes.
- The application database role must not own protected tables and must not have `BYPASSRLS`.
- Money is `numeric(18,2)`; API serialization is decimal strings. All temporal instants are `timestamptz`.
- Audit, outbox, journal-line, payment-event and attendance-event rows are append-only. Corrections use compensating events, not mutation.
- Tenant directory rows are protected by migration `0003_tenant_directory_rls.sql`; tenant creation/bootstrap requires a separately controlled privileged path.

## Migration execution

Use `scripts/migrate-postgres.sh` with a dedicated migration owner against a new or explicitly approved database. The script applies migrations in filename order. It uses `psql`; it does not imply that the Express in-memory demo store has been replaced by PostgreSQL.

Run `scripts/test-postgres-security.sh` only against a **new disposable database**. It applies the migrations and executes negative tenant-isolation and append-only assertions using a non-owner, non-superuser, NOLOGIN test role. A passing result is evidence for this schema slice only, not for every future tenant-owned table.

## Transaction boundary

`server/platform/with-tenant-transaction.ts` demonstrates the required transaction-local tenant context contract. A production Pool/PoolClient adapter, connection lifecycle, repository implementations and application route migration remain to be wired before runtime persistence can be claimed.

## PII boundary

Event payloads and metadata must contain allow-listed, tokenized references only. Do not write learner names, dates of birth, phone numbers, free-text notes, guardian data or raw provider payloads to audit/outbox events or logs. Store raw provider evidence in a separately governed encrypted vault and reference it by opaque ID and content hash.

## Release gate

The migrations are a foundation, not evidence that production RLS has been verified. Application-role grants, pool transaction wrapper integration, complete domain schema, backup/restore, migration rollback/forward policy and production monitoring remain release gates.
