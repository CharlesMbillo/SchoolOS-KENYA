# SchoolOS Kenya — Product Requirements & Architecture Specification (PRD)

**Document ID:** `SCHOOL-ARCH-PRD-001`  
**Version:** 1.2 (Updated Baseline — Incorporates Kenyan ERP Gap Analysis Parity, D3 Attendance Heatmap, OIDC/PostgreSQL Foundation & Virtual Assistant Refactor)  
**Baseline Reference:** `public/assets/aistudio/SchoolOS_Kenya_Architecture_PRD_v1.0_d8208c8d.pdf`  
**Decision Authority:** Product Owner Approved Register `D-1`–`D-8` (`docs/implementation/decision-register.md`)  
**Status:** Active Prototype Implementation + M0 PostgreSQL (`0001`–`0005`) & OIDC Security Foundation

---

## 1. Executive Summary & Evolution (v1.0 → v1.2)

SchoolOS Kenya transforms fragmented school administration into a unified, tenant-isolated ERP, academic, and campus operations platform tailored for Kenyan institutions. Version **1.2** extends the **v1.0 / v1.1** architecture baseline (`SCHOOL-ARCH-PRD-001`) to deliver:

1. **Approved Decision Register Alignment (`D-1`–`D-8`)** and strict separation between internal product capabilities and `OPEN` external validation gates (KEMIS, KNEC, KICD, Daraja, KCB Buni, ODPC/DPIA, KRA eTIMS, Production Ops).
2. **P0 Security, OIDC & PostgreSQL Foundation:** Opt-in non-production demo auth (`ENABLE_DEMO_AUTH=true`), fail-closed production startup guardrails (`server/security/auth-policy.ts`), cryptographic OIDC PKCE/JWKS adapter (`server/security/oidc-adapter.ts`), `FORCE RLS` PostgreSQL migrations `0001`–`0005` (`platform.tenant_memberships`), least-privilege `schoolos_app` role, and transaction-local tenant context (`withTenantTransaction`).
3. **Kenyan School ERP Competitive Gap Closure:** Full parity across **Acadex SMS**, **Celebra School ERP**, **Zaroda School ERP**, **ShuleTech**, and **SchoolCompanion ERP**, adding **Master Timetable & Clash Detection**, **Homework & Revision LMS Notes**, **Academic Calendar & Notice Board**, **Library Management & Circulation**, **Hostel / Boarding & Exeat Passes**, **Student Discipline & Pastoral Care**, **Clubs & Societies**, **Kenya Statutory Payroll (PAYE, NSSF, SHIF 2.75%, Housing Levy 1.5%)**, **Bulk CSV Learner Admissions**, and **Multi-Department Exit & Transfer Clearance**.
4. **D3 Term Attendance Analytics & Virtual Assistant Refactor:** Calendar-style D3 absenteeism heatmap inside `PresenceAcademicsView`, fully collapsible multi-level navigation in `App.tsx`, **Data Privacy Audit** transparency widget, and refactoring **School Co-Driver** to **School Virtual Assistant** (`/api/v1/assistant/query`).

### 1.1 Competitive Gap Analysis Summary

| Capability Area | Reference ERPs Covered | SchoolOS Kenya Resolution |
|---|---|---|
| Core Finance, 5-Class GL, DSFC & M-Pesa Webhooks | Acadex, Celebra, SchoolCompanion | Already exceeded via 5-class COA (`1000`–`5000`), double-entry journals, Trial Balance, DSFC checklist, webhook quarantine & maker-checker refunds/write-offs. |
| Safeguarding, LPAM Attendance & Privacy Audit | Unique / Limited in peers | Already exceeded via neutral `MISSING_REGISTER` (`LPA-004`), D3 calendar heatmap, consent-gated SMS, zero continuous child GPS, and Data Privacy Audit. |
| Timetable Matrix & Teacher Clash Detection | Acadex, Celebra, Zaroda, SchoolCompanion | Implemented in `TimetableLmsView` (`/api/v1/academics-ops/timetable`) with server-side class & teacher double-booking prevention (`409`). |
| Homework, Revision Notes & LMS Sharing | Celebra, ShuleTech, SchoolCompanion | Implemented in `TimetableLmsView` (`/api/v1/academics-ops/homework`) synced directly to `ParentPortalView`. |
| School Calendar Events & Digital Notice Board | Acadex, Celebra, Zaroda, SchoolCompanion | Implemented in `TimetableLmsView` (`/api/v1/academics-ops/calendar-events`, `/notices`) with audience scoping. |
| Library Inventory & Book Circulation | Acadex, ShuleTech, SchoolCompanion | Implemented in `CampusLifeView` (`/api/v1/campus-life/library/*`) tracking ISBN stock, loans & returns. |
| Hostel Dormitories, Bed Allocation & Exeat | Acadex, Zaroda, SchoolCompanion | Implemented in `CampusLifeView` (`/api/v1/campus-life/boarding/*`) with capacity & duplicate-bed guards. |
| Student Discipline & Pastoral Counselling | Acadex, Zaroda, ShuleTech | Implemented in `CampusLifeView` (`/api/v1/campus-life/discipline/*`) with severity, guardian-notification flag & audit trail. |
| Co-Curricular Clubs & Societies | Celebra, SchoolCompanion | Implemented in `CampusLifeView` (`/api/v1/campus-life/clubs/*`) with patron assignments & enrollment. |
| Kenya Statutory Payroll Engine | Acadex, Celebra, Zaroda, SchoolCompanion | Implemented in `HrTransportView` (`/api/v1/hr/payroll*`) computing PAYE, NSSF, SHIF (2.75%), and AHL (1.5%) with dual-control approval. |
| Bulk CSV Admissions & Multi-Dept Exit Clearance | Zaroda, ShuleTech, Acadex, SchoolCompanion | Implemented in `PresenceAcademicsView` (`/api/v1/learners/bulk-import`, `/clearance*`) checking Finance, Library, Hostel & Stores before Issuing Leaving Cert refs. |

---

## 2. Functional Requirements by Module

### FR-01: Multi-Tenancy, Identity, OIDC & RBAC (`AccessVerificationView`, `server/store.ts`)
- **FR-01.1:** Every tenant-owned record carries `tenantId`; server routes resolve tenant scope exclusively from verified session tokens (OIDC cookie session in production or opt-in demo session in local/preview environments)—never trusting client-supplied tenant headers or body overrides.
- **FR-01.2:** Nine canonical roles enforced via server-side permission checks (`PRINCIPAL`, `SCHOOL_ADMIN`, `BURSAR`, `FINANCE_APPROVER`, `TEACHER`, `SERVICE_DESK`, `DPO_AUDITOR`, `QUEUE_ATTENDANT`, `PARENT`).
- **FR-01.3:** Guardian links maintain explicit verification state (`VERIFIED`, `PENDING_VERIFICATION`, `REVOKED`), evidence references, and consent purpose scopes.
- **FR-01.4:** Cross-tenant read attempts (e.g., `TEST-001` probing another tenant's learner UUID) return `404`/`403` and append an immutable audit event.

### FR-02: Learner Identity, LPAM, D3 Heatmap & Exit Clearance (`PresenceAcademicsView`)
- **FR-02.1 (D-4):** Each learner has an immutable internal UUID (`id`) alongside institutional admission numbers (`learnerNumber`), supporting individual enrolment and batch **Bulk CSV Admissions Import** (`/api/v1/learners/bulk-import`) with lifecycle states (`APPLICANT`, `ACTIVE`, `TRANSFERRED`, `WITHDRAWN`, `COMPLETED`).
- **FR-02.2 (D-7):** Daily morning/afternoon registers record explicit statuses (`PRESENT`, `LATE`, `AUTHORISED_ABSENCE`, `EARLY_DEPARTURE`), support an **Offline-First Roll Call Queue** (`localStorage` sync with client timestamps), and isolate unmarked sessions as `MISSING_REGISTER`—never equating missing registers with learner truancy (`LPA-004`).
- **FR-02.3 (D3 Calendar Heatmap):** Transforms `/api/v1/attendance/overview` term records into a responsive D3 SVG calendar matrix (`Weeks 1–13 × Mon–Fri`), featuring class filters, metric toggles (`Absenteeism`, `Late Arrivals`, `Disrupted Sessions`), hatched `UNREC` cells for missing registers, continuous gradient legends, and interactive day-detail inspection.
- **FR-02.4 (Subject Attendance & Exit Clearance):** Supports lesson-level subject attendance roll calls, maker-checker cohort Academic Transition batches (`PENDING_APPROVAL` → `COMPLETED`), and **Multi-Department Exit & Transfer Clearance** verifying Finance fees, Library loans, Hostel beds, and Stores before issuing a `certificateRef` and transitioning learner status.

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

### FR-05: Procurement, Stores, HR, Kenya Statutory Payroll & Supervised Transport (`ProcurementStoresView`, `HrTransportView`)
- **FR-05.1:** Inventory SKU tracking with reorder thresholds and maker-checker Purchase Requisitions (`PO`).
- **FR-05.2:** Staff directory and leave request approvals (`PENDING` → `APPROVED`/`REJECTED`) blocking self-approval.
- **FR-05.3:** Transport routes track vehicle NTSA inspection expiry and supervised boarding/arrival counts (`TripEvent`) with **zero continuous child GPS tracking**.
- **FR-05.4 (Kenya Statutory Payroll):** Computes gross pay, NSSF deductions, SHIF (`2.75%`), Affordable Housing Levy (`1.5%`), and KRA PAYE bands (net of KES `2,400` personal relief) per staff payslip into `DRAFT` payroll runs requiring independent `FINANCE_APPROVER` / `PRINCIPAL` approval (`APPROVED_PAID`).

### FR-06: Consent-Gated Communications, SmartSchool Queue & Expanded Parent Portal (`CommsQueueView`, `ParentPortalView`)
- **FR-06.1:** Message dispatch checks verified guardian consent scope per template purpose (`FEE_ADMINISTRATION`, `TRANSPORT_SAFETY`, `ACADEMIC`); unconsented sends record `SUPPRESSED_NO_CONSENT` without outbound transmission.
- **FR-06.2:** Physical service-desk queue ticketing (`WAITING` → `CALLED` → `SERVING` → `COMPLETED`) supports `ACCESSIBILITY_PRIORITY` without leaking internal staff notes to public displays.
- **FR-06.3:** Parent Portal restricts authenticated guardians strictly to their verified linked learners across Invoices, Verified Receipts, CBE Results, Attendance & Transport Notices, **Homework & Study Assignments**, **Weekly Class Timetable**, **Notice Board & Term Calendar**, **Library Loans**, **Boarding/Exeat Status**, **Clubs**, and **Pastoral Notes**.

### FR-07: SOC, GRC, Governed AI, School Virtual Assistant & Data Privacy Audit (`SocGrcView`, `GrcAuditAiView`, `VirtualAssistantDrawer`, `DataPrivacyAuditWidget`)
- **FR-07.1:** Service Catalogue, incident triage lifecycle (`OPEN` → `INVESTIGATING` → `MITIGATED` → `RESOLVED`), maker-checker operational changes, and live adversarial verification suite (`TEST-001`, `TEST-004`, `TEST-006`, `TEST-011`).
- **FR-07.2:** Append-only audit trail (`beforeHash` → `afterHash`, `correlationId`, `sensitivityClass`) and GRC Risk/Control/Regulatory Gate registers (`LEG-001`..`LEG-007`).
- **FR-07.3 (D-8):** Governed AI (`server/gemini.ts` and the collapsible **School Virtual Assistant** via `POST /api/v1/assistant/query`, `Ctrl+Space`) operates deterministically in **Database Direct Query Mode** by default (`aiEnabled: false`) and when explicitly switched to **Governed Gemini AI Mode** sends strictly PII-redacted aggregate JSON (`piiRedacted: true`), attaches uncertainty notices, and locks formal GRC outputs to `PENDING_HUMAN_REVIEW`.
- **FR-07.4 (Data Privacy Audit Widget):** Compiles live automated processing decisions across five engines (`AI_ADVISORY`, `CONSENT_GATEKEEPER`, `PAYMENT_WEBHOOK`, `DETERMINISTIC_GRADING`, `POLICY_GUARDRAIL`), runs a runtime PII leak check (`containsProhibitedChildData`), displays a 5-point Prohibited Learner Data Exclusion Matrix (`EXC-001`–`EXC-005`), and allows DPO/Principal inspection of sanitised payloads.

### FR-08: Academic Operations — Master Timetable, Homework/LMS & Notice Board (`TimetableLmsView`)
- **FR-08.1:** Weekly class-period matrix across learning areas (`Mon`–`Fri`, 6 daily periods) enforcing conflict checks against both double-booked classes and double-booked teachers (`HTTP 409 VERSION_CONFLICT`).
- **FR-08.2:** Class/subject assignment publishing (`HOMEWORK`, `REVISION_NOTES`, `PRACTICAL_PROJECT`) visible to teachers, school leadership, and linked parents.
- **FR-08.3:** Academic calendar events (`ACADEMIC`, `EXAMS`, `CO_CURRICULAR`, `PARENTS_DAY`, `TERM_DATE`) and priority/audience-scoped official Notice Board circulars.

### FR-09: Campus Life & Welfare — Library, Boarding, Discipline & Clubs (`CampusLifeView`)
- **FR-09.1 (Library):** Book catalogue by ISBN, shelf code, and copy counts; learner circulation ledger decrementing/restoring available copies cleanly on loan/return.
- **FR-09.2 (Hostel & Boarding):** Dormitory capacity tracking (`BOYS`/`GIRLS`), bed allocation with duplicate active-bed protection, and audited movement state transitions (`RESIDENT` ↔ `ON_EXEAT` → `CHECKED_OUT`).
- **FR-09.3 (Pastoral & Discipline):** Factual conduct logging (`CONDUCT`, `UNIFORM`, `ABSENTEEISM`, `BULLYING`, `ACADEMIC_HONESTY`) with restorative workflow (`OPEN` → `COUNSELLING` → `RESOLVED`), guardian notification flag, and `CHILD_SENSITIVE` audit events.
- **FR-09.4 (Co-Curricular Clubs):** Club/society registry (`STEM`, `SPORTS`, `ARTS_CULTURE`, `LEADERSHIP`) with staff patron tracking and learner enrollment.

---

## 3. Non-Functional & Security Requirements

| Requirement | Specification & Current Verification Status |
|---|---|
| **Auth Boundary & OIDC** | Demo auth requires `ENABLE_DEMO_AUTH=true` outside production; `NODE_ENV=production` fails closed without `SESSION_SECRET >= 32` chars and trusted OIDC PKCE/JWKS adapter (`16/16` tests passing via `npm test`). |
| **PostgreSQL Tenant Isolation** | Migrations `0001`–`0005` enforce `NOT NULL tenant_id`, composite tenant FKs, `FORCE ROW LEVEL SECURITY` (including `platform.tenants` and `platform.tenant_memberships`), append-only triggers (`SQLSTATE 55000`), and `withTenantTransaction` (`set_config('app.tenant_id', $1, true)`). Full repository cutover from `server/store.ts` to PostgreSQL domain tables is Phase L2. |
| **Navigation & Accessibility** | Fully collapsible sidebar navigation (`Operations` and `Administration` groups, all modules, and nested sub-menus with global Expand/Collapse All). |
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
6. **KRA eTIMS / Statutory Payroll Tax Review (`LEG-007`)** — Formal tax opinion on exempt school fee supplies and statutory remittance schedules.
7. **Production Pilot Operations** — RPO/RTO verification, backup/restore testing, and pilot authorisation.
