# SchoolOS Financial Ledger and Reconciliation — Entity Model

- Document ID: SCHOOLOS-FIN-ERM-001
- Version: 0.1 — proposed
- Related ADR: ADR-FIN-001 (proposed)
- Module: M7
- Primary backlog: SCH-020 / GitHub #69
- Database target: PostgreSQL 18
- Runtime: current repository is Express + TypeScript + pg; finance domain persistence is not yet wired to PostgreSQL.

## 1. Scope and conventions

This is the R-M2 provider-neutral ledger and reconciliation model. It does not define payroll, staff, statutory rates, beneficiary bank details, payment batches or provider API payloads.

Every tenant-owned relation must have:
- UUID primary key and tenant_id UUID NOT NULL.
- UNIQUE (tenant_id,id).
- Composite tenant foreign keys for every tenant-owned parent reference.
- ENABLE and FORCE ROW LEVEL SECURITY using platform.current_tenant_id().
- numeric(18,2) for money, char(3) currency, timestamptz for instants and date for accounting dates.
- Fail-closed behavior when tenant context is absent.

Existing finance.journal_lines from migration 0001_platform_tenant_security.sql has id, tenant_id, journal_ref, account_ref, line_no, debit, credit, currency and created_at. It already has a one-sided debit/credit check and append-only trigger, but no FK to a journal header or chart-of-accounts record. Preserve migration 0001; add the model and constraints in a new forward migration after inventorying actual migration filenames and all deployed histories.

## 2. Entity relationship diagram

```mermaid
erDiagram
  ACCOUNTING_PERIODS ||--o{ JOURNAL_HEADERS : contains
  LEDGER_ACCOUNTS ||--o{ JOURNAL_DRAFT_LINES : selected_for
  JOURNAL_HEADERS ||--o{ JOURNAL_DRAFT_LINES : stages
  JOURNAL_HEADERS ||--|{ JOURNAL_LINES : posts
  LEDGER_ACCOUNTS ||--o{ JOURNAL_LINES : receives
  JOURNAL_HEADERS ||--o{ JOURNAL_HEADERS : reverses
  LEDGER_ACCOUNTS ||--o{ RECONCILIATION_ACCOUNTS : maps
  RECONCILIATION_ACCOUNTS ||--o{ STATEMENT_IMPORTS : receives
  STATEMENT_IMPORTS ||--|{ STATEMENT_LINES : contains
  RECONCILIATION_RUNS ||--o{ RECONCILIATION_MATCHES : produces
  STATEMENT_LINES ||--o{ RECONCILIATION_MATCHES : allocated_by
  JOURNAL_LINES ||--o{ RECONCILIATION_MATCHES : matched_to
  RECONCILIATION_RUNS ||--o{ RECONCILIATION_EXCEPTIONS : raises
  STATEMENT_LINES ||--o{ RECONCILIATION_EXCEPTIONS : may_raise
```

All relationships are tenant-scoped composite FKs, including the journal reversal self-reference.

## 3. Entity catalogue

### 3.1 finance.accounting_periods

- id UUID PK; tenant_id UUID NOT NULL.
- period_code TEXT; starts_on DATE; ends_on DATE.
- status: OPEN, CLOSING, CLOSED.
- opened_by/closed_by UUID; opened_at/closed_at TIMESTAMPTZ; created_at TIMESTAMPTZ.
- UNIQUE (tenant_id,id), UNIQUE (tenant_id,period_code).
- starts_on <= ends_on. Reject overlapping active periods for a tenant using a reviewed exclusion/trigger strategy.
- Closed periods reject posting. Reopening requires separately authorized and audited action.

### 3.2 finance.ledger_accounts

- id UUID PK; tenant_id UUID NOT NULL.
- account_code TEXT unique per tenant; account_name TEXT.
- class_code TEXT; normal_balance DEBIT or CREDIT.
- parent_account_id UUID NULL with composite self-FK.
- is_control_account BOOLEAN; allows_posting BOOLEAN.
- status ACTIVE or INACTIVE; effective_from/effective_to DATE; created_at TIMESTAMPTZ.
- Posting requires active, effective account with allows_posting=true.
- Group accounts should normally be non-posting. The README mentions a five-class chart (1000–5000); retain this only as a product convention until the account catalogue is reviewed.

### 3.3 finance.journal_headers

- id UUID PK; tenant_id UUID NOT NULL.
- journal_number TEXT unique per tenant.
- accounting_period_id UUID with composite FK.
- posting_date DATE; currency CHAR(3), one currency per journal in v1.
- source_type TEXT; source_ref UUID; posting_purpose TEXT.
- idempotency_key UUID unique per tenant.
- content_hash TEXT for canonical approved draft content.
- status DRAFT, POSTED or REVERSED.
- reversal_of_journal_id UUID NULL with composite self-FK.
- created_by UUID; posted_by UUID NULL; created_at/posted_at TIMESTAMPTZ.
- UNIQUE (tenant_id,id), UNIQUE (tenant_id,journal_number), UNIQUE (tenant_id,idempotency_key).
- A journal cannot reverse itself. Enforce one full reversal per original unless partial reversal is separately designed.
- Posted header fields are immutable. A reversal is a new journal, never a status rewrite of the original.
- source_type/source_ref is an integration reference, not a relational FK. Each source module must enforce its own tenant ownership and stable source-event identity.

### 3.4 finance.journal_draft_lines

- id UUID PK; tenant_id UUID NOT NULL.
- journal_id UUID composite FK to journal_headers.
- account_id UUID composite FK to ledger_accounts.
- line_no INTEGER positive and unique per journal.
- debit/credit NUMERIC(18,2), non-negative; exactly one is positive.
- currency CHAR(3), must equal header currency.
- description_code TEXT, controlled and non-sensitive.
- Draft lines are mutable only while header is DRAFT. Every change locks the header row and checks status.
- Canonical hash is computed from ordered line number, account, debit, credit, currency and safe description code.

### 3.5 Existing finance.journal_lines — immutable posted facts

Retain the existing table. Map journal_ref to journal_headers.id and account_ref to ledger_accounts.id. Add composite FKs in a forward migration.

The controlled posting function copies validated draft lines into journal_lines. Runtime application role has no direct INSERT/UPDATE/DELETE on final lines; it receives EXECUTE on the reviewed posting function only. Existing append-only trigger continues to reject UPDATE/DELETE.

A deferred database check at commit must verify every journal transitioned to POSTED has at least one final line and total debits equal total credits. The posting function must validate before changing status as well. Failure rolls back the entire posting transaction.

### 3.6 finance.reconciliation_accounts

- id UUID PK; tenant_id UUID NOT NULL.
- ledger_account_id UUID composite FK to ledger_accounts.
- account_kind BANK, MOBILE_MONEY, CASH or OTHER.
- display_label TEXT; provider_code TEXT NULL; masked_reference TEXT NULL.
- currency CHAR(3); status ACTIVE or INACTIVE.
- Maps one financial account to its designated ledger control account.
- Do not store full bank account numbers or provider credentials here.

### 3.7 finance.statement_imports

- id UUID PK; tenant_id UUID NOT NULL.
- reconciliation_account_id UUID composite FK.
- source_kind BANK_FILE, PROVIDER_EXPORT or MANUAL_STATEMENT.
- source_reference TEXT NULL; object_ref UUID opaque protected-storage reference.
- content_sha256 TEXT; statement_start/statement_end DATE; currency CHAR(3).
- imported_by UUID; imported_at TIMESTAMPTZ; status RECEIVED, VALIDATED or REJECTED.
- UNIQUE (tenant_id,reconciliation_account_id,content_sha256) prevents accidental duplicate import.
- Store file in separately governed encrypted evidence storage. Keep only opaque reference, hash and minimum metadata in database. Never log raw statement contents.

### 3.8 finance.statement_lines

- id UUID PK; tenant_id UUID NOT NULL.
- statement_import_id UUID composite FK.
- line_number INTEGER unique per import.
- external_transaction_ref TEXT NULL.
- transaction_date DATE; value_date DATE NULL.
- amount NUMERIC(18,2) positive; direction DEBIT or CREDIT.
- currency CHAR(3); description_code TEXT NULL; line_fingerprint TEXT.
- Imported statement lines are immutable. Duplicate-looking lines are retained and flagged, not deleted.

### 3.9 finance.reconciliation_runs

- id UUID PK; tenant_id UUID NOT NULL.
- reconciliation_account_id UUID composite FK.
- period_start/period_end DATE; run_number INTEGER unique per tenant/account.
- status DRAFT, RUNNING, REVIEW or CLOSED.
- ruleset_version TEXT; started_by/reviewed_by/closed_by UUID.
- started_at/closed_at TIMESTAMPTZ.
- Runs are repeatable and idempotent for the same statement evidence and matching ruleset.

### 3.10 finance.reconciliation_matches

- id UUID PK; tenant_id UUID NOT NULL.
- reconciliation_run_id UUID composite FK.
- statement_line_id UUID composite FK.
- journal_line_id UUID composite FK.
- matched_amount NUMERIC(18,2) positive.
- match_method TEXT; matched_by UUID; matched_at TIMESTAMPTZ.
- Partial/multi-item settlement uses explicit allocations. Allocation totals cannot exceed statement-line amount; a fully matched line must equal it.
- Enforce aggregate allocations through a deferred check or serialized database function; a row CHECK cannot validate cross-row sums.
- Prevent duplicate allocation of the same statement-line/journal-line pair.
- If later matching is needed against unposted receipts/provider events, add a typed internal transaction reference model; do not put polymorphic IDs into journal_line_id.

### 3.11 finance.reconciliation_exceptions

- id UUID PK; tenant_id UUID NOT NULL.
- reconciliation_run_id UUID composite FK; statement_line_id UUID NULL composite FK.
- exception_code: UNMATCHED, AMOUNT_MISMATCH, DUPLICATE, REVERSAL, TIMING or OTHER.
- status: OPEN, UNDER_REVIEW, RESOLVED, ACCEPTED_WITH_REASON.
- reason_code TEXT; evidence_ref UUID NULL; assigned_to/resolved_by UUID.
- resolved_at TIMESTAMPTZ NULL.
- Preserve original exception evidence. Resolution requires authorized reason and evidence; do not erase the exception.

### 3.12 Audit and outbox

Reuse platform.audit_logs and platform.outbox_events. Record allow-listed actor, action, entity, correlation, before/after hashes and opaque references. Never put bank details, phone numbers, staff PII, raw provider payloads or unrestricted statement descriptions in event metadata.

## 4. Posting transaction and invariants

1. Resolve tenant from trusted authenticated membership.
2. Begin transaction; set tenant context transaction-locally.
3. Lock journal header FOR UPDATE.
4. Require DRAFT and an OPEN accounting period.
5. Validate tenant ownership, active/effective posting accounts and currency.
6. Validate each line has exactly one positive debit or credit.
7. Require at least two lines and total debits = total credits.
8. Compute canonical content hash and compare to approved draft snapshot where approval applies.
9. Insert final rows into existing finance.journal_lines.
10. Mark header POSTED with actor/time; append audit/outbox event.
11. Commit all effects together.

All draft-line mutations and posting serialize on the header row. Concurrent posting attempts cannot both succeed. Unique idempotency constraints prevent duplicate source-event posting.

Reconciliation imports normalized statement evidence, creates candidate allocations and exceptions, and commits coherently. Manual resolution locks the affected exception and statement line, rechecks unallocated balance, then appends decision evidence. Re-import must not duplicate matches or ledger effects.

## 5. RLS and privileges

Every model table must ENABLE + FORCE RLS with fail-closed tenant predicate. Every child uses composite tenant FKs.

Runtime role:
- is not table owner and has NOBYPASSRLS;
- has only required access to mutable workflow tables;
- cannot UPDATE/DELETE posted journal lines, statement evidence, audit events or immutable facts;
- cannot directly INSERT posted journal lines;
- can execute only reviewed posting/reconciliation functions;
- never receives migration-owner credentials.

Prefer SECURITY INVOKER. Any SECURITY DEFINER function requires separate review, fixed safe search_path, strict tenant checks and narrow EXECUTE grants.

## 6. PostgreSQL acceptance tests

1. Missing tenant context returns zero tenant rows and rejects writes.
2. Tenant A cannot read/reference Tenant B accounts, periods, journals, lines, statements, runs, matches or exceptions.
3. Cross-tenant composite FKs reject child rows.
4. Unbalanced journal cannot post or commit.
5. Zero, negative, both-sided, neither-sided and currency-mismatched lines are rejected.
6. Closed period and inactive/non-posting account reject posting.
7. Failed posting leaves no partial header, final lines, audit or outbox state.
8. Posted headers/lines and imported statement evidence reject mutation/deletion.
9. Reversal creates a new balanced journal and preserves original.
10. Concurrent posting results in exactly one successful post.
11. Duplicate source idempotency key cannot create another journal.
12. Duplicate statement import is safely identified.
13. Statement line cannot be over-allocated or matched twice.
14. Reconciliation close is blocked by material unresolved exceptions.
15. Runtime role cannot bypass RLS or directly insert final journal lines.

Run only against a disposable PostgreSQL 18 database using the migration runner and actual non-owner runtime role. Unit tests alone are insufficient.

## 7. Implementation sequence

1. Inventory real migration filenames, checksums and environment histories; do not guess the next migration number.
2. Approve chart-of-accounts and accounting-period policy.
3. Add journal headers, accounts and draft lines; add composite FKs to existing journal_lines in a forward migration.
4. Implement database posting function, deferred balance enforcement, append-only audit and idempotency.
5. Add reconciliation accounts, statement imports/lines, runs, match allocations and exceptions.
6. Add RLS, grants, indexes and negative PostgreSQL tests for every new table.
7. Implement Express + pg repositories and transaction boundaries; do not claim durable persistence while finance still uses in-memory data.
8. Demonstrate trial balance, statement reconciliation and exception closure using persisted synthetic test data.
9. Only after R-M2 acceptance begin payroll and disbursement work.

## 8. Exclusions

No staff/payroll tables, statutory rates, PAYE/NSSF/SHIF/AHL calculations, P9/P10 export, beneficiary bank details, payment batches, bank-file export, M-Pesa API or live disbursement tables are defined here. Those depend on this ledger foundation and separate decisions.
