# ROCS completeness gates (release-blocking)

ROCS audit status: NOT RUN — database and workspace toolchain are not yet provisioned in this branch.

| Gate | Required evidence | Current status |
|---|---|---|
| R — Requirements | D-1…D-8 approved; external spec versions pinned; traceability to tests | BLOCKED |
| O — Operational architecture | API/worker entry points, transactional outbox relay, retry/dead-letter policy, health probes | NOT IMPLEMENTED |
| C — Controls | FORCE RLS, no BYPASSRLS, tenant composite FKs, append-only triggers, PII redaction, CSRF/session controls | FOUNDATION MIGRATION ADDED; NOT EXECUTED |
| S — Software verification | L1-L4 schema lints zero rows; cross-tenant 403/404; audit atomicity; boundary lint; golden files; build and integration tests | NOT RUN |

## Mandatory database assertions

Run as a migration/verification role against a disposable database, then rerun access tests as the non-owner application role:

1. Every tenant-owned relation has `tenant_id NOT NULL`, `UNIQUE (tenant_id, id)`, and composite tenant foreign keys.
2. All protected tables have `relrowsecurity = true` and `relforcerowsecurity = true`.
3. The application role has neither ownership nor `BYPASSRLS`.
4. With tenant context unset, SELECT returns zero rows and INSERT/UPDATE fails.
5. A tenant-A session cannot read or mutate tenant-B rows, including through joins and referenced IDs.
6. UPDATE and DELETE on append-only event tables fail with SQLSTATE 55000.
7. A domain write, audit insert and outbox insert commit or roll back atomically in one transaction.
8. PII canary values never appear in application logs, telemetry attributes, event payloads or AI prompts.

Do not mark any gate PASS until the CI job publishes its command output and commit SHA.
