# SchoolOS PostgreSQL runtime foundation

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

Migration process:
- `MIGRATION_DATABASE_URL`: separate migration-owner connection; never use this credential for API runtime.
- Run `npm run db:migrate` to apply ordered SQL migrations.
- The runner uses a PostgreSQL advisory lock, SHA-256 migration checksums, and a transaction per migration. Applied migration files are immutable; a checksum mismatch stops execution.

Runtime role:
- Migration `0004_runtime_role_grants.sql` creates `schoolos_app` as NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE and NOBYPASSRLS.
- Deployment provisioning must create a separate login, grant CONNECT on the actual database, and grant membership in `schoolos_app`. Do not grant the migration owner to the application.
- Run `npm run db:verify` using the actual runtime login/role after provisioning.

## Tenant transaction contract

Use `withTenantTransaction(pool, tenantId, work)` for every tenant-scoped unit of work. It checks out one pool client, starts a transaction, sets `app.tenant_id` using transaction-local `set_config(..., true)`, executes work, and commits or rolls back before releasing the client.

The tenant UUID must be resolved by trusted server-side authentication and membership logic. Never take it from an untrusted request body, query parameter or header without verifying membership. Never issue session-wide `SET app.tenant_id` on pooled connections.

**RLS trust boundary:** a PostgreSQL custom GUC is settable by a database role that can execute arbitrary SQL. This design protects against accidental unscoped queries and enforces tenant filters as defense in depth; it is not a containment boundary against arbitrary SQL execution under the shared application role. Prevent SQL injection, use parameterized queries, restrict database network access, and keep the runtime role least-privileged. A stronger hostile-database-client isolation model would require separate database roles/credentials or a separately verified signed-context mechanism before production claims.

## RLS and relational integrity

- Tenant-owned relations require `tenant_id NOT NULL`, `UNIQUE (tenant_id, id)` and composite tenant-scoped foreign keys for tenant-owned parent references.
- RLS is enabled and forced on the current protected relations, including the tenant catalogue.
- Missing/empty tenant context returns NULL and therefore fails closed for row visibility.
- Application role must not own protected relations and must not have BYPASSRLS.
- Migrations are run by a dedicated owner. Runtime grants are explicit; append-only event tables are not granted UPDATE/DELETE.
- The present schema is only the M0 platform foundation. Each new module migration must add its tables, composite foreign keys, RLS policy, grants and negative tests before its repository is introduced.

## Tests

- `npm test`: authentication boundary and transaction wrapper unit tests.
- `psql "$TEST_DATABASE_URL" -v app_role=schoolos_app -f packages/database/tests/tenant-rls-comprehensive.sql`: disposable-DB integration test for missing-context isolation, cross-tenant reads/writes and append-only mutation rejection.
- The SQL test must run with a privileged fixture harness and switch to the actual non-owner runtime role for assertions. It has not been executed merely by adding the file.
- The smaller `tenant-rls.test.sql` is a tenant-directory smoke test and is also executed in CI after the comprehensive suite. The obsolete `tenant-security.sql` harness was retired because its grants/fixtures no longer matched the current membership schema; do not recreate a parallel harness without keeping it synchronized.

## Data handling

Event payloads and metadata must contain allow-listed, tokenized references only. Do not write learner names, dates of birth, phone numbers, free-text notes, guardian data or raw provider payloads to audit/outbox events or logs. Store raw provider evidence in a separately governed encrypted vault and reference it by opaque ID and content hash.

## Release gate

The migrations are a foundation, not evidence that production RLS has been verified. Application-role grants, pool transaction wrapper integration, complete domain schema, backup/restore, migration rollback/forward policy and production monitoring remain release gates.

## Attendance retry identity (migration 0006)

Migration `0006_attendance_client_event_id.sql` adds a required immutable `client_event_id` UUID to attendance events, backfills existing rows with server-generated UUIDs, and enforces `UNIQUE (tenant_id, client_event_id)`. New offline-capable clients must generate and persist the UUID before first submission and reuse it unchanged for every retry. A retry is the same event, not a new revision; a correction is a distinct event with a new client event UUID and the appropriate revision/provenance. The database uniqueness constraint prevents duplicate persistence; the application repository still needs to return the already-persisted event for an idempotent retry.

## RLS test interpretation

The comprehensive RLS test distinguishes two independent controls:
- The runtime role has no UPDATE privilege on append-only audit/event relations, so an attempted UPDATE must fail with SQLSTATE `42501` (insufficient privilege).
- A separate controlled assertion runs as the privileged migration/test owner with tenant context and verifies that the append-only trigger raises SQLSTATE `55000` when the trigger is reachable.

Do not widen runtime UPDATE/DELETE grants to force the trigger to run. The privilege boundary is the expected runtime result. The trigger remains defense in depth for roles that can reach it.
