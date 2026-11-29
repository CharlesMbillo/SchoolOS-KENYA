# SchoolOS database package

M0 establishes the PostgreSQL tenant-security and immutable-event foundation.

## Migration contract

- Tenant-owned relations carry a non-null `tenant_id`, a tenant-scoped `UNIQUE (tenant_id, id)`, and composite tenant foreign keys for every tenant-owned parent reference.
- Request/worker transactions must set tenant context with `SET LOCAL app.tenant_id = '<uuid>'` before accessing tenant-owned relations. Never use session-wide `SET` with pooled connections.
- `platform.current_tenant_id()` returns NULL when context is absent; forced RLS then returns no rows and rejects writes.
- The application database role must not own protected tables and must not have `BYPASSRLS`.
- Money is `numeric(18,2)`; API serialization is decimal strings. All temporal instants are `timestamptz`.
- Audit, outbox, journal-line, payment-event and attendance-event rows are append-only. Corrections use compensating events, not mutation.

## Migration execution gate

Run migrations using a dedicated owner role, then execute the L1-L4 schema lint and negative tenant-isolation suite using the real non-owner application role. The migration is a foundation, not evidence that production RLS has been verified. The application role, pool transaction wrapper, grants, backup/restore and migration runner remain deployment gates.

## PII boundary

Event payloads and metadata must contain allow-listed, tokenized references only. Do not write learner names, dates of birth, phone numbers, free-text notes, guardian data or raw provider payloads to audit/outbox events or logs. Store raw provider evidence in a separately governed encrypted vault and reference it by opaque ID and content hash.
