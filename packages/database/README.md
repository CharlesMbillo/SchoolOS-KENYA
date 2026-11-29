# SchoolOS PostgreSQL runtime foundation

## Scope and current status

This package provides the initial PostgreSQL runtime primitives: bounded connection pooling, transaction-local tenant context, ordered/checksummed migrations, a non-login least-privilege application role, and executable isolation tests.

**This is not yet the authoritative application persistence layer.** The Express `SchoolOsStore` and business routes remain in-memory until domain repositories are implemented and migrated. Do not describe PostgreSQL persistence as complete.

## Configuration

Runtime process:
- `DATABASE_URL`: connection string for the application login, which must be granted membership in `schoolos_app`.
- `DB_POOL_MAX`: optional integer 1–50 (default 10).
- Use TLS settings in the connection URL/provider configuration in production. Never commit credentials.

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
- The smaller `tenant-rls.test.sql` is a catalogue-only smoke test; prefer the comprehensive suite for verification.

## Data handling

Event payloads and metadata must contain allow-listed, tokenized references only. Do not write learner names, dates of birth, phone numbers, free-text notes, guardian data or raw provider payloads to audit/outbox events or logs. Store raw provider evidence in a separately governed encrypted vault and reference it by opaque ID and content hash.

## Remaining blockers

1. Connect the pool and transaction wrapper to Express request lifecycle only after trusted OIDC verification and persistent tenant membership resolution are implemented.
2. Implement domain repositories and move each route off the in-memory store incrementally.
3. Add complete tenant-scoped foreign keys, grants and RLS tests for every domain table.
4. Provision an actual PostgreSQL environment and attach migration, role-verification, integration-test, backup/restore and performance evidence.
5. Add CI using a committed reproducible dependency lockfile.
