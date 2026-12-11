# SchoolOS Kenya — Terms of Reference (ToR)

**Document ID:** `SCHOOL-TOR-001`  
**Version:** 1.2  
**Effective Date:** 2026-12-11  
**Status:** Active Baseline (Aligned with Approved Decisions D-1–D-8, P0 Security/OIDC Foundation, and Kenyan ERP Gap Closure)

---

## 1. Purpose & Institutional Mandate

SchoolOS Kenya is commissioned as an integrated **School Enterprise Resource Planning (ERP), Academic Operations, and Campus Welfare Platform** for Kenyan basic, junior, and senior education institutions. Beyond conventional School Management Systems (SMS) focused on basic fee receipts and exam mark lists, SchoolOS unifies full-campus operations with institutional accountability across:

1. Multi-tenant data isolation (`tenant_id` + PostgreSQL `FORCE ROW LEVEL SECURITY`) and verified guardian authority;
2. Child-safe Learner Presence and Accountability Management (LPAM), offline-first classroom roll calls, D3 term absenteeism heatmap analytics, bulk CSV admissions, and multi-department exit/transfer clearance;
3. Timetable clash detection, CBE homework & revision resource distribution, academic calendars, and digital institutional notice boards;
4. Campus life & student welfare workflows covering Library cataloguing/circulation, Hostel dormitory bed & exeat control, Pastoral/Discipline case tracking, and Co-Curricular Clubs;
5. Non-custodial financial integrity, 5-class double-entry bookkeeping, Daily School Financial Close (DSFC), and Kenya statutory payroll (PAYE, NSSF, SHIF, Affordable Housing Levy);
6. Versioned Competency-Based Education (CBE) assessment workflows, Service Operations Centre (SOC), Governance/Risk/Compliance (GRC), Data Privacy Audit, and the strictly advisory **School Virtual Assistant** under human control.

---

## 2. Competitive Gap Analysis Benchmark (Kenyan School ERPs)

To ensure SchoolOS Kenya meets or surpasses established Kenyan school systems while preserving its architectural safeguards, platform scope was benchmarked against five active platforms (**Acadex SMS**, **Celebra School ERP**, **Zaroda School ERP**, **ShuleTech**, and **SchoolCompanion ERP**):

| Domain | Reference Platform Benchmark | SchoolOS Kenya Status & Mandate |
|---|---|---|
| **Accounting, DSFC & Payables** | Fee balances, M-Pesa receipts, basic expenses *(Acadex, Celebra, SchoolCompanion)* | **Exceeds Benchmark** — 5-class Chart of Accounts (`1000`–`5000`), double-entry journals, Trial Balance, Income/Balance Sheet, DSFC 13-point close, signature-verified webhooks, and maker-checker refunds/write-offs. |
| **Safeguarding, SOC & ODPC Privacy** | Basic role logins; limited audit trails | **Exceeds Benchmark** — Consent-gated SMS, child-scoped Guardian Portal, zero continuous child GPS/biometrics, SOC incident/change controls, and live **Data Privacy Audit** exclusion matrix. |
| **Timetable, Homework & Calendar** | Master timetables, teacher clash checks, homework sharing, notice boards *(Acadex, Celebra, Zaroda, ShuleTech, SchoolCompanion)* | **Closed (v1.2)** — Added Master Timetable with server-side class/teacher clash prevention, Homework/LMS notes, Academic Calendar, and Notice Board synced to Parent Portal. |
| **Campus Life & Welfare** | Library loans, hostel/boarding allocations, student discipline logs, clubs *(Acadex, Zaroda, ShuleTech, SchoolCompanion, Celebra)* | **Closed (v1.2)** — Added Library circulation, Hostel bed & exeat control, Pastoral/Discipline workflow, and Clubs & Societies directory. |
| **Kenya Statutory Payroll** | Staff salary runs with KRA PAYE, NSSF, NHIF/SHIF & Housing Levy *(Acadex, Celebra, Zaroda, SchoolCompanion)* | **Closed (v1.2)** — Added statutory payroll generator (PAYE, NSSF, SHIF 2.75%, Housing Levy 1.5%) with SEC-005 dual-control disbursement approval. |
| **Bulk Admissions & Exit Clearance** | Bulk CSV student onboarding & clearance sign-offs *(Zaroda, ShuleTech, Acadex, SchoolCompanion)* | **Closed (v1.2)** — Added batch CSV learner import and Finance/Library/Hostel/Stores exit clearance with Leaving Certificate tracking. |

---

## 3. Scope of Work & Phased Delivery (L0–L5)

Work is executed in gated vertical slices as defined in `docs/implementation/dependency-plan.md`:

| Phase | Modules | Core Deliverables & Exit Criteria |
|---|---|---|
| **L0 — Platform & Security Foundation** | `M0` | Approved D-1–D-8 register; fail-closed auth boundary (`server/security/auth-policy.ts`); PostgreSQL migrations `0001`–`0005` with `FORCE RLS` & non-owner `schoolos_app` role; transaction-local tenant context (`withTenantTransaction`); executable CI workflows (`p0-security.yml`, `postgres-foundation.yml`). |
| **L1 — Contracts & Identity** | `M1` | Versioned OpenAPI/event contracts; cryptographic OIDC PKCE + JWKS identity adapter (`server/security/oidc-adapter.ts`) and persistent PostgreSQL `platform.tenant_memberships` resolver replacing synthetic demo auth in production. |
| **L2 — Durable Core & Academic Foundations** | `M2`, `M3`, `M5` | PostgreSQL repositories replacing the in-memory store; immutable internal learner UUIDs, bulk CSV admissions import, and multi-department exit clearance; versioned CBE grading frameworks (`packages/cbe-engine/`); Master Timetable & curriculum scheduling. |
| **L3 — Finance, LPAM & National Adapter Boundaries** | `M4`, `M7` | Idempotent PSP webhook processing (Daraja / KCB Buni behind adapter contracts); double-entry 5-class ledger & DSFC; offline-capable LPAM registers, neutral `MISSING_REGISTER` handling, D3 Academic Term Attendance Heatmap; synthetic-backed KEMIS & KNEC adapter boundaries. |
| **L4 — Institutional ERP, Campus Life & Virtual Assistant** | `M6`, `M8` | Procurement & stores, HR, Kenya Statutory Payroll, supervised transport (event checkpoints only), Library/Hostel/Discipline/Clubs, Homework & Notice Board, consent-gated communications, SmartSchool physical queues, expanded Parent Portal, Data Privacy Audit, and PII-minimised **School Virtual Assistant**. |
| **L5 — Operations Hardening & Release Acceptance** | `M9`, `M10` | End-to-end ROCS release verification, DPIA & legal sign-off, backup/restore drills (RPO/RTO), and external specification closure before live pilot onboarding. |

---

## 4. Governance, Roles & Segregation of Duties

All consequential institutional actions require explicit role authorization and independent maker-checker separation:

| Role | Primary Mandate | Restricted / Checker Boundaries |
|---|---|---|
| **Product Owner** | Owns D-1–D-8 decision baseline and external validation register | Cannot backdate or bypass external regulatory gates |
| **Principal** | Institutional head; reviews SOC changes, AI advisories, HR leave, statutory payroll approvals, pastoral escalations, and academic transitions | Cannot self-approve own financial, payroll, or change proposals |
| **School Admin** | Enrolment, bulk CSV onboarding, exit clearance orchestration, guardian verification, timetable/calendar/clubs setup, library/boarding oversight, supervised transport | Restricted from financial approval / general ledger posting |
| **Bursar** | Fee schedules, payment allocations, suspense triage, DSFC preparation, supplier entry, draft Kenya statutory payroll runs | Cannot self-approve refunds, fee write-offs, final DSFC sign-off, or own payroll disbursements |
| **Finance Approver** | Independent maker-checker approver for refunds, fee write-offs, procurement, DSFC close, and statutory payroll disbursement | Cannot approve transactions or payroll runs they prepared |
| **DPO / Auditor** | Read-only cross-domain inspection of audit trails, GRC controls, payroll ledgers, and Data Privacy Audit | Read-only operational posture; cannot mutate financial/learner records |
| **Class Teacher** | Submits/locks class & subject attendance registers, enters CBE assessment marks, publishes class homework/LMS resources, logs initial pastoral cases | Scoped strictly to assigned classes; cannot approve school-wide exam publication or hostel/finance clearances |
| **Service Desk / Queue Attendant** | Triages SOC incidents and operates SmartSchool physical service queues | No access to child-sensitive academic, pastoral, or payroll records |
| **Parent / Guardian** | Views linked learners' balances, receipts, attendance, results, homework, timetable, notices, library loans, boarding status, clubs, and queue tokens | Strictly scoped to verified `linkedLearnerIds` within tenant |

---

## 5. Legal, Safeguarding & Privacy Guardrails

Design and implementation are bound by the following non-negotiable rules (pending formal legal/DPO review before pilot launch):

1. **Kenya Data Protection Act (2019) & Children Act (2022):**
   - **Data Minimisation (§30):** External AI prompts (both GRC advisories and the **School Virtual Assistant** `/api/v1/assistant/query`) receive only aggregate tenant totals (`piiRedacted: true`). Raw child names, admission numbers, phone numbers, staff payslips, and guardian details are never transmitted to external LLM endpoints.
   - **Prohibited High-Risk Processing (§35 & Safeguarding):** Continuous child GPS tracking, biometric/facial recognition, automated punitive truancy inference from missing registers, and autonomous AI approvals of financial/disciplinary/learner-status outcomes are prohibited by architecture. Hostel exeat tracking and pastoral discipline workflows record explicit human-entered decisions and verified guardian notifications only.
   - **Automated Processing Transparency:** Every automated engine decision (AI advisory drafts, consent gatekeeper suppressions, webhook signature quarantines, deterministic CBE banding, and RBAC/maker-checker blocks) must be inspectable in the **Data Privacy Audit** ledger without exposing prohibited learner PII.
2. **Financial Non-Custodial Integrity & Statutory Payroll Governance (CBK NPS Act, KRA PAYE/eTIMS):**
   - SchoolOS records software ledgers only and never holds pooled client funds.
   - Payment webhooks are idempotently deduplicated by `(providerCode, providerEventId)`; invalid signatures are quarantined with zero receipt creation and raise an automatic SOC incident.
   - DSFC never forces unmatched variances or unallocated suspense balances to zero.
   - Statutory payroll computations (`PAYE`, `NSSF`, `SHIF 2.75%`, `Affordable Housing Levy 1.5%`) generate inspectable draft payslips and require independent maker-checker approval before marking `APPROVED_PAID`. Tax filing/eTIMS integration remains gated (`LEG-007`) pending formal regulatory/tax sign-off.

---

## 6. Out-of-Scope & External Validation Constraints

The engineering team **must not**:
- Claim government endorsement, KEMIS/KNEC certification, or legal DPA/KRA compliance solely from synthetic tests or coded controls;
- Fabricate official KNEC grading cut-offs, KICD placement rules, KEMIS identifiers, or live Daraja/Buni API contracts;
- Enable `ENABLE_DEMO_AUTH=true` in any production deployment (`NODE_ENV=production`).

---

## 7. Acceptance & Sign-Off Criteria

No release milestone is considered production-ready until:
1. Automated unit, TypeScript (`tsc --noEmit`), Vite build, and disposable PostgreSQL RLS security suites pass against the release commit SHA (`docs/implementation/rocs-gates.md`);
2. Every applicable external gate in `docs/implementation/decision-register.md` transitions from `OPEN` to `VERIFIED` with cited official artifacts and named reviewer sign-off;
3. Production startup verifies a strong `SESSION_SECRET` (`>= 32` chars), a wired OIDC identity adapter, and a least-privilege PostgreSQL runtime role (`schoolos_app`, no `BYPASSRLS`).
