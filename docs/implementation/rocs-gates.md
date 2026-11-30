# ROCS completeness gates (release-blocking)

ROCS status for this branch: **NOT RUN / NOT VERIFIED** until CI reports successful command output against the exact commit SHA.

| Gate | Required evidence | Current branch status |
|---|---|---|
| R — Requirements | D-1…D-8 recorded as approved internal decisions; external validation gates separately tracked; requirement-to-test traceability | Decision register corrected; full traceability/test coverage still incomplete |
| O — Operational architecture | Trusted identity adapter, durable PostgreSQL repositories, transaction-local tenant context, transactional outbox relay, retry/dead-letter policy, real health probes | Production identity and application persistence NOT IMPLEMENTED; transaction helper is a contract foundation |
| C — Controls | FORCE RLS, no BYPASSRLS, tenant-scoped relationships, append-only triggers, PII redaction, session/CSRF controls | Migrations 0001–0006 establish current tenant foundation; composite FKs for all domain references remain incomplete pending GH blocker #12/SCH-006. Runtime UPDATE denial is SQLSTATE 42501 where grants prohibit it; controlled trigger path is SQLSTATE 55000. NOT VERIFIED until disposable PostgreSQL job passes |
| S — Software verification | Auth policy tests, transaction helper tests, migration security tests, lint, build and integration tests | Tests and CI workflow added; NOT RUN until GitHub Actions evidence is available |

## P0 mandatory verification

1. Synthetic persona listing/session issuance is inaccessible unless `ENABLE_DEMO_AUTH=true` outside production.
2. Production rejects synthetic demo auth, requires a strong configured `SESSION_SECRET`, and refuses startup until a trusted identity adapter is injected.
3. Application DB test role is not owner, superuser or `BYPASSRLS`.
4. All protected relations have both row security and FORCE row security enabled.
5. With tenant context unset, SELECT returns zero rows and tenant-owned writes fail.
6. Tenant A cannot read or insert tenant B rows.
7. Runtime-role UPDATE/DELETE on append-only audit/event relations are denied by grants (SQLSTATE 42501). Separately, a controlled privileged test verifies the append-only trigger returns SQLSTATE 55000 when reached.
8. Tenant context is transaction-local and rollback occurs on failed work.
9. A domain write, audit insert and outbox insert must eventually commit or roll back atomically in the same repository transaction.
10. PII canary values never appear in logs, telemetry, audit/outbox payloads or AI prompts.

## Safe execution

Run `bash scripts/test-postgres-security.sh` only against a **new disposable PostgreSQL database** with a migration/superuser connection. It applies all versioned migrations 0001–0006 and executes the comprehensive RLS suite plus tenant-directory smoke test using synthetic fixtures. This CI harness uses a privileged migration connection because the legacy 0004 role-grant migration includes an ALTER ROLE SUPERUSER-attribute operation; the application runtime role remains non-owner and NOBYPASSRLS. Do not point it at production or any database with existing data.

Do not mark any gate PASS until CI publishes successful command output and the exact commit SHA. This P0 test suite covers only the schema slice currently present; it does not certify the entire platform or future tenant-owned tables.

## External validation

The external gates in `docs/implementation/decision-register.md` remain OPEN. Passing internal CI does not close KEMIS, KNEC, curriculum/CBE, payment, privacy/legal, safeguarding or production pilot acceptance.
