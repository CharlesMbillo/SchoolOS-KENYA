# ADR-FIN-001 — Ledger Integrity and Reconciliation First

- Status: PROPOSED — requires Product Owner and finance-owner approval
- Date: 2026-12-16
- Scope: M7 Finance; M0/M1/M2 database and security dependencies
- Primary backlog: SCH-020 / GitHub #69
- Related: SCH-007 #56, SCH-005 #54, SCH-006 #55, SCH-008 #57, SCH-011 #60, SCH-012 #61, SCH-021 #72, SCH-022 #73, SCH-023 #74

This proposed finance ADR identifier is separate from Product Owner decisions D-1–D-8 and GitHub blockers #12–#19. Confirm the canonical ADR index and numbering before formal adoption.

## 1. Verified repository baseline

Inspection of main establishes:

1. The current stack is React 19 + TypeScript + Vite 8, Express + TypeScript, and PostgreSQL access through pg. This ADR does not assume NestJS, Next.js, BullMQ, MinIO or Caddy are implemented.
2. README states the interactive domain runtime currently uses an in-memory multi-tenant store with synthetic fixtures. PostgreSQL currently provides security/identity foundation; finance domain repositories are not yet durably wired to PostgreSQL.
3. Migration 0001_platform_tenant_security.sql creates finance.journal_lines with UUID journal_ref/account_ref, tenant_id, numeric(18,2) debit/credit, one-sided line check and append-only trigger. The inspected definition has no FK to a journal header or chart-of-accounts entity.
4. Database README requires tenant-scoped unique keys, composite tenant FKs, FORCE RLS, transaction-local tenant context, exact decimal money, timestamptz and append-only journal facts.
5. Migration runner verifies SHA-256 checksums and fails if an applied migration changes. Applied migrations must remain immutable.
6. Existing finance UI workflows are not evidence of durable PostgreSQL persistence or live payment settlement.

Do not edit an applied migration. Additive schema changes require a new forward migration after enumerating actual migration filenames and deployed histories.

## 2. Decision

Implement ledger integrity and reconciliation as the first finance milestone, R-M2. Payroll, statutory remittances, bank/M-Pesa file exports and live provider adapters depend on R-M2 acceptance.

A payment export is an external execution hand-off: a user may upload the file to a bank or mobile-money portal and move funds outside SchoolOS. It must therefore be treated as an execution event, not as a harmless report.

### 2.1 Ledger

- Tenant-scoped chart of accounts and accounting periods.
- Journal header with controlled DRAFT to POSTED lifecycle.
- Mutable draft lines only while a journal is DRAFT.
- Final posted lines stored in the existing append-only finance.journal_lines relation.
- One currency per journal in the initial model; multi-currency/FX requires a separate decision.
- Posting is atomic and balanced: total debits equal total credits; every line has exactly one positive debit or credit.
- Runtime cannot directly insert, update or delete posted journal lines. A controlled database posting function validates and inserts them.
- Posted journals are immutable. Corrections use a new adjustment or reversal journal linked to the original.
- Stable source idempotency prevents duplicate accounting effects.

### 2.2 Reconciliation

- A bank/mobile-money/cash reconciliation account maps to a designated ledger control account.
- Statement imports preserve source, period, importer, file hash and opaque protected-object reference.
- Normalized statement lines preserve external references, dates, direction, amount and currency.
- Reconciliation runs create explicit match allocations and exceptions; they do not silently alter source transactions or journals.
- Unmatched, duplicate, amount mismatch, reversal and timing differences remain visible until reviewed.
- A run closes only when material lines are matched or have an approved exception disposition.

### 2.3 Separate responsibilities

1. Source domains record what is owed, received, invoiced or instructed.
2. Ledger records accounting effects.
3. Payment execution records what was handed to a provider and the confirmed outcome.
4. Reconciliation compares independent evidence with internal records.
5. Daily close attests to the reconciled state for a defined period.

No layer may infer success from another layer's status.

## 3. Database enforcement

The database, not only Express services, must enforce:

- tenant_id NOT NULL, UNIQUE (tenant_id,id), composite tenant FKs and FORCE RLS for every tenant-owned table.
- Missing tenant context fails closed using the existing platform.current_tenant_id() contract and transaction-local set_config('app.tenant_id',$1,true).
- Runtime role is non-owner and NOBYPASSRLS; migration credentials are never used by the API.
- numeric(18,2) for money; decimal-string API serialization; timestamptz for instants.
- A posting function locks the journal header FOR UPDATE, validates period/account status and draft lines, inserts final lines and changes status in one transaction.
- Direct final-line INSERT is revoked from runtime. Runtime receives EXECUTE on the reviewed posting function.
- A deferred database check verifies every posted journal is non-empty and balanced before commit.
- Draft-line changes and posting serialize on the journal header lock.
- Posted header/lines reject mutation. Reversals are new balanced journals.

Review function security mode, grants, trigger ordering and deferred constraints against PostgreSQL 18. Prefer SECURITY INVOKER. Any SECURITY DEFINER function needs fixed safe search_path, strict tenant checks and narrow EXECUTE grants.

## 4. Reconciliation invariants

- Match by provider/bank transaction reference first, then internal reference. Amount, currency and date alone are not proof of a match.
- One statement line cannot be over-allocated. Partial settlement requires explicit allocation rows whose total equals the statement-line amount.
- Imports and matching are idempotent.
- Mismatches create exceptions; they do not mutate posted journals.
- Confirmed reversals create compensating journals.
- Manual resolution requires authorized role, reason code, evidence reference and immutable audit event.
- Daily close cannot be unqualified while material exceptions remain unresolved.

## 5. Consequences

Benefits:
- Payroll and payment features inherit a proven accounting foundation.
- Financial effects are balanced, attributable, tenant-isolated and immutable.
- Provider outages and delayed statements cannot corrupt accounting records.
- Manual bank/M-Pesa uploads become auditable external execution events.
- Reconciliation can be tested with synthetic statements before provider access.

Costs:
- A journal header, chart of accounts and controlled posting lifecycle must be designed.
- Existing journal_lines needs additive forward migration work; migration 0001 remains unchanged.
- Current in-memory finance workflows must not be represented as durable ledger persistence.
- Staff, payroll and statutory-remittance sources remain separate decisions.
- FX, tax-rate maintenance and provider-specific settlement semantics are out of scope.

## 6. R-M2 delivery sequence

1. Inventory actual migration files, checksums and environment histories.
2. Approve chart of accounts, journal header, accounting periods and source-reference model.
3. Add tenant-safe forward migrations and database posting function.
4. Add append-only and deferred balance enforcement.
5. Add reconciliation accounts, statement imports/lines, runs, match allocations and exceptions.
6. Add RLS, grants, indexes and negative PostgreSQL tests for every table.
7. Implement Express + pg repositories and transaction boundaries.
8. Demonstrate persisted trial balance, statement reconciliation and exception closure using synthetic test data.
9. Only after acceptance begin payroll and disbursement work.

## 7. Downstream gates

After R-M2:
- Decide staff system of record.
- Design payroll calculations and statutory-liability subledger.
- Define payroll-to-ledger posting.
- Implement beneficiary verification and payroll fraud controls.
- Enforce three distinct actors for payroll preparation, payroll approval and disbursement authorization where school policy requires these separate duties.
- Treat bank/M-Pesa file export as externally submitted execution with file hash, once-only export, reasoned re-export approval and statement reconciliation.
- Add provider sandbox and live adapters only after separate provider, legal, security and operational approval.

## 8. Non-goals

This ADR does not approve payroll calculation, statutory rates, P9/P10 formats, staff system of record, bank/M-Pesa provider selection, live transfers, file submission, provider credentials, a new application framework or edits to applied migrations.

## 9. Acceptance criteria

- [ ] Product Owner and finance owner approve ledger-first sequence.
- [ ] Existing schema and migration history inventoried across environments.
- [ ] Entity model and posting lifecycle approved.
- [ ] Forward-only migration plan approved.
- [ ] PostgreSQL tests prove balanced atomic posting, unbalanced rejection, rollback, concurrency safety, immutability, reversals and tenant isolation.
- [ ] Reconciliation tests prove duplicate-import idempotency, unique matching, partial allocations, exceptions and controlled closure.
- [ ] No payroll, payment export or live-provider execution enabled by R-M2.

## 10. Open decisions

1. Who owns and approves tenant chart-of-accounts changes?
2. What is the accounting-period calendar and period-close authority?
3. Which source domains enter first posting scope: fees/receipts, supplier payables, bank/cash movements?
4. What is the authoritative staff system of record? Needed before payroll, not before generic ledger.
5. Who owns statutory remittance calculation, approval, payment and reconciliation?
6. What is the accounting treatment for suspense, fees, reversals and settlement timing differences?
7. What evidence retention and protected statement-storage policy is approved?
8. What is the canonical ADR index/numbering? ADR-013 is referenced in project docs but was not located in the inspected docs paths.

## 11. Existing GitHub programme crosswalk

- SCH-020 — #69: financial account and ledger foundation (primary R-M2).
- SCH-021 — #72: payment event/idempotency; provider-neutral parts follow ledger.
- SCH-022 — #73: payment allocation and exception management; align its scope with finance reconciliation.
- SCH-023 — #74: daily financial close; depends on ledger and reconciliation.
- SCH-007 — #56: append-only event architecture.
- SCH-005/#54, SCH-006/#55, SCH-008/#57: roles, composite tenant keys and tenant context.
- SCH-011/#60, SCH-012/#61: PII redaction and backup/restore.

Provider blocker #17 and privacy/retention/resilience blocker #19 remain open. This ADR closes neither.
