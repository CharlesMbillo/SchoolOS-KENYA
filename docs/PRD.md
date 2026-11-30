# SchoolOS Kenya — Product Requirements & Architecture Specification (PRD)

**Document ID:** `SCHOOL-ARCH-PRD-001`  
**Version:** 1.1 (Updated Baseline — Supersedes v1.0 Snapshot Details Where Extended)  
**Baseline Reference:** `public/assets/aistudio/SchoolOS_Kenya_Architecture_PRD_v1.0_d8208c8d.pdf`  
**Decision Authority:** Product Owner Approved Register `D-1`–`D-8` (`docs/implementation/decision-register.md`)  
**Status:** Active Prototype Implementation + M0 PostgreSQL & Security Foundation

---

## 1. Executive Summary & Evolution from v1.0 to v1.1

SchoolOS Kenya transforms fragmented school administration into a unified, tenant-isolated ERP and operations platform tailored for Kenyan institutions. Version **1.1** updates the **v1.0** architecture baseline (`SCHOOL-ARCH-PRD-001`) to incorporate:

1. **Approved Decision Register Alignment (`D-1`–`D-8`)** and strict separation between internal product capabilities and `OPEN` external validation gates (KEMIS, KNEC, KICD, Daraja, KCB Buni, ODPC/DPIA, Production Ops).
2. **P0 Security & PostgreSQL Foundation:** Opt-in non-production demo auth (`ENABLE_DEMO_AUTH=true`), fail-closed production startup guardrails (`server/security/auth-policy.ts`), `FORCE RLS` PostgreSQL migrations `0001`–`0004`, least-privilege `schoolos_app` role, and transaction-local tenant context (`withTenantTransaction`).
3. **Complete Institutional Operations Modules:** Mark Entry Matrix, Per-Student/Per-Subject/Per-Exam/Broad Sheet reports, Subject Attendance, Academic Transition, Fee Structures, Votehead Categories, Fee Write-Offs, 5-Class Chart of Accounts (`1000`–`5000`), Live Trial Balance, Financial Statements, Fixed Assets Register, Supplier Payables, Procurement & Stores, and Scoped Parent Portal.
4. **Data Privacy Audit Transparency Widget:** Real-time runtime ledger and prohibited-data exclusion matrix inside **SOC, GRC & Audit** verifying that zero continuous GPS, biometrics, raw learner AI PII, or autonomous approvals occur.

---

## 2. Functional Requirements by Module

### FR-01: Multi-Tenancy, Identity & RBAC (`AccessVerificationView`, `server/store.ts`)
- **FR-01.1:** Every tenant-owned record carries `tenantId`; server routes resolve tenant scope exclusively from verified session tokens—never trusting client-supplied tenant headers or body overrides.
- **FR-01.2:** Nine canonical roles enforced via server-side permission checks (`PRINCIPAL`, `SCHOOL_ADMIN`, `BURSAR`, `FINANCE_APPROVER`, `TEACHER`, `SERVICE_DESK`, `DPO_AUDITOR`, `QUEUE_ATTENDANT`, `PARENT`).
- **FR-01.3:** Guardian links maintain explicit verification state (`VERIFIED`, `PENDING_VERIFICATION`, `REVOKED`), evidence references, and consent purpose scopes.
- **FR-01.4:** Cross-tenant read attempts (e.g., `TEST-001` probing another tenant's learner UUID) return `404`/`403` and append an immutable audit event.

### FR-02: Learner Identity, LPAM & Academic Transition (`PresenceAcademicsView`)
- **FR-02.1 (D-4):** Each learner has an immutable internal UUID (`id`) alongside institutional admission numbers (`learnerNumber`), with lifecycle states (`APPLICANT`, `ACTIVE`, `TRANSFERRED`, `WITHDRAWN`, `COMPLETED`).
- **FR-02.2 (D-7):** Daily morning/afternoon registers record explicit statuses (`PRESENT`, `LATE`, `AUTHORISED_ABSENCE`, `EARLY_DEPARTURE`) and isolate unmarked sessions as `MISSING_REGISTER`—never equating missing registers or absent telemetry with learner truancy.
- **FR-02.3:** Supports subject-level attendance roll call and maker-checker cohort Academic Transition batches (`PENDING_APPROVAL` -> `COMPLETED`).

### FR-03: Examination & Versioned CBE Engine (`ExaminationView`, `packages/cbe-engine/`)
- **FR-03.1 (D-1, D-3):** Assessment frameworks carry explicit `rulesVersion` metadata (`CBE-RUBRIC-2026.2`) and support Mark Entry Matrix updates by assigned teachers or academic leadership.
- **FR-03.2:** Deterministic reporting views cover **Per Student**, **Per Subject**, **Per Exam**, and **Broad Sheet** aggregations.
- **FR-03.3 (D-2):** Senior Secondary pathway validation (`STEM`, `ARTS_SPORTS`, `SOCIAL_SCIENCES`) fails closed until official KICD/MoE accreditation catalogues are configured (`validatePathwaySelection`).

### FR-04: Controlled Finance, 5-Class COA & DSFC (`FinanceDsfcView`)
- **FR-04.1:** Fee schedules decompose charges into prioritized voteheads (`VoteheadCategory`).
- **FR-04.2:** Payment intents generate idempotent references; provider webhooks verify signatures before receipt creation. Invalid signatures (`TEST-006`) quarantine in `webhook_inbox`, create zero receipts, open a linked SOC incident, and flag DSFC (`REVIEW_REQUIRED`). Duplicate `(providerCode, providerEventId)` deliveries (`TEST-004`) acknowledge idempotently without duplicate receipts.
- **FR-04.3:** Ambiguous receipts stay visible in `UNALLOCATED` suspense until Bursar allocation. Refunds and fee write-offs require independent Maker-Checker approval (`FINANCE_APPROVER` / `PRINCIPAL` != requester).
- **FR-04.4:** Double-entry ledger enforces balanced debits = credits (`TEST-011`) across a 5-class Chart of Accounts (`1000` Assets, `2000` Liabilities, `3000` Equity, `4000` Revenue, `5000` Expenses), powering Live Trial Balance, Income Statement, Balance Sheet, Supplier Payables, and Fixed Assets Register.
- **FR-04.5:** Daily School Financial Close (DSFC) evaluates a 13-point control checklist and displays open settlement variances and suspense balances honestly (no forced-zero masking).

### FR-05: Procurement, Stores, HR & Supervised Transport (`ProcurementStoresView`, `HrTransportView`)
- **FR-05.1:** Inventory SKU tracking with reorder thresholds and maker-checker Purchase Requisitions (`PO`).
- **FR-05.2:** Staff directory and leave request approvals (`PENDING` -> `APPROVED`/`REJECTED`).
- **FR-05.3:** Transport routes track vehicle NTSA inspection expiry and supervised boarding/arrival counts (`TripEvent`) with **zero continuous child GPS tracking**.

### FR-06: Consent-Gated Communications, SmartSchool Queue & Parent Portal (`CommsQueueView`, `ParentPortalView`)
- **FR-06.1:** Message dispatch checks verified guardian consent scope per template purpose (`FEE_ADMINISTRATION`, `TRANSPORT_SAFETY`, `ACADEMIC`); unconsented sends record `SUPPRESSED_NO_CONSENT` without outbound transmission.
- **FR-06.2:** Physical service-desk queue ticketing (`WAITING` -> `CALLED` -> `SERVING` -> `COMPLETED`) supports `ACCESSIBILITY_PRIORITY` without leaking internal staff notes to public displays.
- **FR-06.3:** Parent Portal restricts authenticated guardians strictly to their verified linked learners.

### FR-07: SOC, GRC, Governed AI & Data Privacy Audit (`SocGrcView`, `OverviewSocView`, `GrcAuditAiView`, `DataPrivacyAuditWidget`)
- **FR-07.1:** Service Catalogue, incident triage lifecycle (`OPEN` -> `INVESTIGATING` -> `MITIGATED` -> `RESOLVED`), maker-checker operational changes, and live adversarial verification suite (`TEST-001`, `TEST-004`, `TEST-006`, `TEST-011`).
- **FR-07.2:** Append-only audit trail (`beforeHash` -> `afterHash`, `correlationId`, `sensitivityClass`) and GRC Risk/Control/Regulatory Gate registers (`LEG-001`..`LEG-007`).
- **FR-07.3 (D-8):** Governed AI (`server/gemini.ts` & Co-Driver) sends strictly PII-redacted aggregate JSON (`piiRedacted: true`), attaches uncertainty notices, and locks outputs to `PENDING_HUMAN_REVIEW`.
- **FR-07.4 (Data Privacy Audit Widget):** Compiles live automated processing decisions across five engines (`AI_ADVISORY`, `CONSENT_GATEKEEPER`, `PAYMENT_WEBHOOK`, `DETERMINISTIC_GRADING`, `POLICY_GUARDRAIL`), runs a runtime PII leak check (`containsProhibitedChildData`), displays a 5-point Prohibited Learner Data Exclusion Matrix (`EXC-001`–`EXC-005`), and allows DPO/Principal inspection of sanitised payloads.

---

## 3. Non-Functional & Security Requirements

| Requirement | Specification & Current Verification Status |
|---|---|
| **Auth Boundary** | Demo auth requires `ENABLE_DEMO_AUTH=true` outside production; `NODE_ENV=production` fails closed without `SESSION_SECRET >= 32` chars and trusted OIDC adapter (`npm test` passing). |
| **PostgreSQL Tenant Isolation** | Migrations `0001`–`0006` establish tenant-scoped foundation tables, `FORCE ROW LEVEL SECURITY`, least-privilege `schoolos_app`, append-only triggers and attendance client-event uniqueness. Composite tenant FKs for every domain parent reference are not yet enforced; SCH-006 remains gated on the canonical school/campus hierarchy (GH blocker #12). Runtime UPDATE denial is SQLSTATE `42501` where grants prohibit it; trigger SQLSTATE `55000` is tested separately. `withTenantTransaction` uses transaction-local `set_config('app.tenant_id', $1, true)`. Durable runtime repository wiring remains outstanding. |
| **Static & Build Quality** | TypeScript strict check (`npm run lint` / `npm run typecheck`) and Vite production bundle (`npm run build`) pass cleanly. |
| **Runtime Observability** | `/healthz`, `/readyz`, structured correlation IDs (`X-Correlation-Id`), and transactional `outbox_events`. |

---

## 4. Open External Validation Gates (Release-Blocking)

Per `docs/implementation/decision-register.md`, the following external dependencies remain **OPEN** and **must not** be simulated as production-approved:
1. **KEMIS** — Official schema, identifier mapping, authentication, and test sandbox.
2. **KNEC** — Official assessment registration/result exchange formats and signing rules.
3. **KICD / MoE** — Official CBE descriptors, grading interpretation, and Senior School pathway accreditation rules.
4. **Safaricom Daraja & KCB Buni** — Merchant-signed production contracts, callback verification keys, and settlement schedules.
5. **ODPC Legal / DPIA Review** — Qualified Kenyan counsel & DPO sign-off on DPA 2019 retention, lawful basis, and child-data safeguards.
6. **KRA eTIMS (`LEG-007`)** — Formal tax opinion on exempt school fee supplies.
7. **Production Pilot Operations** — RPO/RTO verification, backup/restore testing, and pilot authorisation.
