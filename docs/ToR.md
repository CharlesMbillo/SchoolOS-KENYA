# SchoolOS Kenya — Terms of Reference (ToR)

**Document ID:** `SCHOOL-TOR-001`  
**Version:** 1.1  
**Effective Date:** 2026-11-29  
**Status:** Active Baseline (Aligned with Approved Decisions D-1–D-8 & P0 Security Foundation)

---

## 1. Purpose & Institutional Mandate

SchoolOS Kenya is commissioned as an integrated **School Enterprise Resource Planning (ERP) and Operations Management Platform** for Kenyan basic and senior education institutions. Unlike conventional School Management Systems (SMS) that focus solely on fee receipts and exam mark lists, SchoolOS enforces institutional accountability across:

1. Multi-tenant data isolation and verified guardian authority;
2. Child-safe Learner Presence and Accountability Management (LPAM);
3. Non-custodial financial integrity, 5-class double-entry bookkeeping, and Daily School Financial Close (DSFC);
4. Versioned Competency-Based Education (CBE) assessment workflows;
5. Service Operations Centre (SOC), Governance/Risk/Compliance (GRC), Data Privacy Audit, and strictly advisory AI under human control.

---

## 2. Scope of Work & Phased Delivery (L0–L5)

Work is executed in gated vertical slices as defined in `docs/implementation/dependency-plan.md`:

| Phase | Modules | Core Deliverables & Exit Criteria |
|---|---|---|
| **L0 — Platform & Security Foundation** | `M0` | Approved D-1–D-8 register; fail-closed auth boundary (`server/security/auth-policy.ts`); PostgreSQL migrations `0001`–`0004` with `FORCE RLS` & non-owner `schoolos_app` role; transaction-local tenant context (`withTenantTransaction`); executable CI workflows (`p0-security.yml`, `postgres-foundation.yml`). |
| **L1 — Contracts & Identity** | `M1` | Versioned OpenAPI/event contracts; trusted OIDC identity adapter and persistent tenant-membership resolver (replacing synthetic demo auth in production). |
| **L2 — Durable Core & Academic Foundations** | `M2`, `M3`, `M5` | PostgreSQL repositories replacing the in-memory store; immutable internal learner UUIDs with separately verified external identifiers; versioned CBE grading frameworks (`packages/cbe-engine/`); national-aligned curriculum configuration. |
| **L3 — Finance, LPAM & National Adapter Boundaries** | `M4`, `M7` | Idempotent PSP webhook processing (Daraja / KCB Buni behind adapter contracts); double-entry 5-class ledger & DSFC; offline-capable LPAM registers with neutral `MISSING_REGISTER` handling; synthetic-backed KEMIS & KNEC adapter boundaries. |
| **L4 — Institutional ERP & Governed Intelligence** | `M6`, `M8` | Procurement & stores, HR & supervised transport (event checkpoints only), consent-gated communications, SmartSchool physical queues, Parent Portal, and PII-minimised Gemini Co-Driver & Data Privacy Audit. |
| **L5 — Operations Hardening & Release Acceptance** | `M9`, `M10` | End-to-end ROCS release verification, DPIA & legal sign-off, backup/restore drills (RPO/RTO), and external specification closure before live pilot onboarding. |

---

## 3. Governance, Roles & Segregation of Duties

All consequential institutional actions require explicit role authorization and independent maker-checker separation:

| Role | Primary Mandate | Restricted / Checker Boundaries |
|---|---|---|
| **Product Owner** | Owns D-1–D-8 decision baseline and external validation register | Cannot backdate or bypass external regulatory gates |
| **Principal** | Institutional head; reviews SOC changes, AI advisories, HR leave, and academic transitions | Cannot self-approve own financial/change proposals |
| **School Admin** | Enrolment, guardian verification, timetable/curriculum configuration, supervised transport | Restricted from financial approval / ledger posting |
| **Bursar** | Fee schedules, payment allocations, suspense triage, DSFC preparation, supplier entry | Cannot self-approve refunds, fee write-offs, or final DSFC sign-off |
| **Finance Approver** | Independent maker-checker approver for refunds, fee write-offs, procurement, and DSFC close | Cannot approve transactions they prepared |
| **DPO / Auditor** | Read-only cross-domain inspection of audit trails, GRC controls, and Data Privacy Audit | Read-only operational posture; cannot mutate financial/learner records |
| **Class Teacher** | Submits/locks class & subject attendance registers and enters CBE assessment marks | Scoped strictly to assigned classes; cannot approve school-wide publication |
| **Service Desk / Queue Attendant** | Triages SOC incidents and operates SmartSchool physical service queues | No access to child-sensitive academic or full financial records |
| **Parent / Guardian** | Views linked learners' balances, receipts, attendance, and results via Parent Portal | Strictly scoped to verified `linkedLearnerIds` within tenant |

---

## 4. Legal, Safeguarding & Privacy Guardrails

Design and implementation are bound by the following non-negotiable rules (pending formal legal/DPO review before pilot launch):

1. **Kenya Data Protection Act (2019) & Children Act (2022):**
   - **Data Minimisation (§30):** External AI prompts receive only aggregate tenant totals (`piiRedacted: true`). Raw child names, admission numbers, phone numbers, and guardian details are never transmitted to external LLM endpoints.
   - **Prohibited High-Risk Processing (§35 & Safeguarding):** Continuous child GPS tracking, biometric/facial recognition, automated punitive truancy inference from missing registers, and autonomous AI approvals of financial/learner-status outcomes are prohibited by architecture.
   - **Automated Processing Transparency:** Every automated engine decision (AI advisory drafts, consent gatekeeper suppressions, webhook signature quarantines, deterministic CBE banding, and RBAC/maker-checker blocks) must be inspectable in the **Data Privacy Audit** ledger without exposing prohibited learner PII.
2. **Financial Non-Custodial Integrity (CBK NPS Act & KRA eTIMS Gate):**
   - SchoolOS records software ledgers only and never holds pooled client funds.
   - Payment webhooks are idempotently deduplicated by `(providerCode, providerEventId)`; invalid signatures are quarantined with zero receipt creation and raise an automatic SOC incident.
   - DSFC never forces unmatched variances or unallocated suspense balances to zero.
   - KRA eTIMS integration remains gated (`LEG-007`) pending written tax assessment on exempt educational supplies.

---

## 5. Out-of-Scope & External Validation Constraints

The engineering team **must not**:
- Claim government endorsement, KEMIS/KNEC certification, or legal DPA compliance solely from synthetic tests or coded controls;
- Fabricate official KNEC grading cut-offs, KICD placement rules, KEMIS identifiers, or live Daraja/Buni API contracts;
- Enable `ENABLE_DEMO_AUTH=true` in any production deployment (`NODE_ENV=production`).

---

## 6. Acceptance & Sign-Off Criteria

No release milestone is considered production-ready until:
1. Automated unit, TypeScript (`tsc --noEmit`), Vite build, and disposable PostgreSQL RLS security suites pass against the release commit SHA (`docs/implementation/rocs-gates.md`);
2. Every applicable external gate in `docs/implementation/decision-register.md` transitions from `OPEN` to `VERIFIED` with cited official artifacts and named reviewer sign-off;
3. Production startup verifies a strong `SESSION_SECRET` (`>= 32` chars), a wired OIDC identity adapter, and a least-privilege PostgreSQL runtime role (`schoolos_app`, no `BYPASSRLS`).
