# SchoolOS Kenya — Identifier Crosswalk and Programme Corrections

**Status:** Working traceability baseline  
**Date:** 30 November 2026  
**Authority:** SchoolOS Architecture & Product Requirements Specification (PRS) v1.0; reconstructed Product Owner-approved Architecture & Product Decision Register (ADR) v1.2; GitHub implementation tracker #95 and epics #20–#30.

## 1. Identifier namespaces — do not conflate

| Namespace | Identifier form | Meaning | Authority |
|---|---|---|---|
| Product/architecture decision register | ADR D-1…D-8 | Approved SchoolOS product and architecture decisions | Reconstructed ADR v1.2 based on PRS v1.0; internal Product Owner approval only; external validation retained |
| GitHub implementation blockers | GH-BLOCKER #12…#19 (historically called GitHub D-1…D-8) | Open evidence/dependency issues blocking implementation scope | GitHub issue tracker |
| GitHub delivery modules | M0…M10, issues #20…#30 | Delivery epics and implementation sequencing | GitHub programme #95 |
| Backlog work items | SCH-001…SCH-042, issues #50…#94 (with issue-number gaps) | Prioritised implementation tasks | GitHub programme #95 |
| Product capability names | SOC, SFORC/DSFC, SmartSchool queues, SGRC, SIDSE, LPAM | Domain/capability names from the PRS/product architecture | PRS v1.0; not delivery module IDs |

**Mandatory notation:** Write “ADR D-4” for the learner identity decision and “GH blocker #13” for the identity/OIDC dependency. Never write an unqualified “D-4” when both namespaces are in scope.

The original standalone roadmap/module-ID register was not located in the retrieved repository baseline. This document does not invent original roadmap numbers. It preserves named PRS capabilities and known GitHub M0–M10 IDs; original roadmap numeric IDs remain “not recovered”.

## 2. Product/architecture decisions (ADR namespace)

| ADR ID | Canonical decision name | Internal status | External gate / implementation constraint |
|---|---|---|---|
| ADR D-1 | CBE Assessment, Grading and Competency Reporting | Product Owner approved | Official grading descriptors, thresholds, reporting and effective dates require authoritative validation; no invented rules |
| ADR D-2 | Senior School Pathways and Learner Placement | Product Owner approved | KICD/MoE validation; SchoolOS must not determine official eligibility or placement |
| ADR D-3 | Curriculum, Subjects and School Academic Configuration | Product Owner approved | National catalogue constraints and effective-dated versions; institution configuration cannot redefine national requirements |
| ADR D-4 | Learner Identity, Registration and Master Records | Product Owner approved | Immutable internal UUID; external identifiers source-attributed and verified; duplicate/merge history controlled |
| ADR D-5 | KEMIS Integration and National Education Data Exchange | Product Owner approved; external validation pending | No live integration until official schemas, protocol, credentials and access approval are supplied |
| ADR D-6 | KNEC Assessment Data Exchange | Product Owner approved; external validation pending | No assumed file/API format; use synthetic fixtures until official specification and access approval |
| ADR D-7 | Learner Presence and Accountability Management (LPAM) | Product Owner approved | Teacher-supervised evidence, offline sync, conflict review, safeguarding and privacy; no continuous tracking by default |
| ADR D-8 | Governance, Security, Privacy and AI Accountability | Product Owner approved | Legal/privacy review and institutional policy; code alone is not certification or proof of compliance |

All eight decisions are internally approved. “Approved” does not mean government endorsement, regulator certification, live API access or external specification validation. ADR D-5 and ADR D-6 remain externally gated.

## 3. GitHub blocker crosswalk (GitHub issue namespace)

| GitHub blocker | Current issue title | Related ADR decision(s) / product scope | Correct interpretation |
|---|---|---|---|
| GH blocker #12 | Tenant/school/campus hierarchy | ADR D-4; D-8; school registration and tenancy model | Foundational data hierarchy decision; not ADR D-1 |
| GH blocker #13 | Identity/OIDC/guardian verification | ADR D-4; D-8 | Authentication and guardian verification implementation dependency |
| GH blocker #14 | Official CBE 2025 grading descriptors | ADR D-1; D-3 | External evidence gate for grading/configuration |
| GH blocker #15 | Senior Secondary pathways/accreditation | ADR D-2; D-3 | External evidence gate for pathway/subject validation |
| GH blocker #16 | KEMIS/KNEC schemas and exchange protocol | ADR D-5 and ADR D-6 | Two separate external contracts; keep KEMIS and KNEC evidence independently traceable |
| GH blocker #17 | Daraja/KCB Buni/USSD specifications | Finance/provider integration; not one of ADR D-1…D-8 | Provider-specific payment adapter gate; provider-neutral finance can proceed |
| GH blocker #18 | Offline attendance/device trust/safeguarding | ADR D-7; D-8 | LPAM/offline policy and device trust gate |
| GH blocker #19 | Privacy/retention/residency/DPIA/RPO/RTO | ADR D-8 | Governance, privacy and operational risk gate |

GitHub blocker numbering is an implementation tracker convention. It is not the ADR register.

## 4. Delivery module crosswalk (GitHub M0–M10 namespace)

| GitHub module | Epic | Scope | PRS/product capability relationship |
|---|---:|---|---|
| M0 Platform Foundation | #20 | Workspace, database, security, CI, observability foundation | Shared platform; SGRC/D-8 controls |
| M1 Shared Contracts and Platform Conventions | #21 | API/events/types/errors/versioning and module boundaries | Shared contracts for every PRS capability |
| M2 Identity, Tenancy and Core Platform Services | #22 | Tenant, identity, RBAC and core platform services | ADR D-4, D-8; cross-cutting |
| M3 CBE and Academic Rules Engine | #23 | Academic catalogue, assessment and pathway rules | ADR D-1, D-2, D-3 |
| M4 Attendance and Learner Accountability | #24 | Attendance sessions/events, exceptions, offline sync | LPAM; ADR D-7, D-8 |
| M5 Learner and School Registration | #25 | School/campus, learner/guardian master records and enrolment | ADR D-4; prerequisite for learner-linked modules |
| M6 Web Application and User Workflows | #26 | PWA and role-specific user workflows | Presentation/workflow layer for all product capabilities |
| M7 Finance, Reconciliation and Education Data Exchange | #27 | Ledger, payments, reconciliation, daily close, education exchange | SFORC/DSFC; ADR D-5/D-6 only for external exchange |
| M8 AI and Intelligence Services | #28 | Governed advisory intelligence | SIDSE; ADR D-8 |
| M9 External Integrations | #29 | Payment, KEMIS/KNEC and messaging adapters | ADR D-5/D-6 and GH blocker #17; only approved contracts |
| M10 Operations, Resilience and Release Verification | #30 | EMP-style SOC, ITSM, resilience, release controls | SOC, SGRC; ADR D-8 |

PRS product capability labels are domain capabilities that cut across delivery epics. The original roadmap's numeric IDs remain unrecovered until the source roadmap artifact is reintroduced.

## 5. Product capability names retained from PRS

- **School Operations Centre (SOC):** service operations/ITSM, incidents, problems, changes, service health and operational coordination.
- **School Financial Operations and Reconciliation Centre (SFORC) / Daily School Financial Close (DSFC):** finance controls, payment reconciliation, ledger integrity, daily close and exception visibility.
- **SmartSchool Service Operations:** queue and service-request workflows.
- **School Governance Risk & Compliance Centre (SGRC):** governance, risk, compliance, audit and control evidence.
- **School Intelligence and Decision Support Engine (SIDSE):** AI-assisted advisory intelligence with provenance and human disposition.
- **Learner Presence & Accountability Management (LPAM):** attendance, presence evidence, exceptions, safeguarding and guardian communication.

These are product/domain capability names, not delivery module IDs.

## 6. Corrected dependency graph

The previous graph placed M3 and M4 before or alongside M5, even though learner/register relationships require canonical school and learner records. Correct sequencing:

- **L0:** M0 — Platform Foundation.
- **L1:** M1 — Shared Contracts and Platform Conventions.
- **L2:** M2 — Identity, Tenancy and Core Platform Services.
- **L3:** M5 — Learner and School Registration.
- **L4:** M3 — CBE and Academic Rules Engine; M4 — Attendance and Learner Accountability; M7 — Finance, Reconciliation and Education Data Exchange may proceed in parallel after their own schema prerequisites and decisions are satisfied.
- **L5:** M6 — Web Application and User Workflows; M8 — AI and Intelligence Services, each consuming stable contracts and approved domain data.
- **L6:** M9 — External Integrations; M10 — Operations, Resilience and Release Verification.

Nuance:
- M3's standalone rules catalogue, versioning and deterministic rule engine can be developed before M5. Learner-linked academic records, placements and assessments must wait for stable M5 identity/enrolment relationships and applicable external evidence.
- M4 must not finalize learner/register foreign keys or offline attendance schema before M5 establishes canonical school, learner and enrolment/register relationships and GH blocker #18/ADR D-7 policy is satisfied.
- M7's provider-neutral ledger, journal, allocation, suspense and close controls can proceed independently of provider integrations. Daraja/KCB/USSD adapter behaviour remains blocked by GH blocker #17. KEMIS/KNEC exchange behaviour remains externally gated by ADR D-5/D-6 and GH blocker #16.
- M6 can build shared shell/design-system foundations earlier, but production workflows must consume approved APIs and domain contracts.
- M8 must remain advisory and cannot create autonomous consequential actions.

## 7. Database integrity remediation — ordered gates

1. Resolve GH blocker #12 (tenant/school/campus hierarchy) before finalizing school-scoped composite foreign keys.
2. Preserve existing foundation work. The database README and tenant transaction helper already document/implement transaction-local tenant context; verify and harden rather than recreating it.
3. SCH-005 (#54): retain implemented least-privilege role/RLS foundation; close only after migration inventory, grants, FORCE RLS, runtime identity and negative tests are reconciled. The comprehensive test must assert SQLSTATE 42501 for app-role UPDATE denied by grants. A separate privileged controlled test must demonstrate append-only trigger SQLSTATE 55000 when the trigger is reachable. Do not accept either code as equivalent.
4. SCH-006 (#55): add composite tenant FKs for every tenant-owned parent reference after hierarchy/parent tables are canonical. Audit at minimum tenant memberships, audit actor references, outbox aggregate references where relational, journal and account references, payment references, and attendance school/register/learner/actor references. A reference without a modeled parent table must be explicitly documented as non-relational, not silently treated as a relational FK.
5. Attendance idempotency: add a client-generated immutable event identifier and tenant/source-scoped uniqueness; a retry must resolve to the original event. Corrections remain new append-only events/revisions. Preserve client event time separately from server receipt time.
6. Ledger balancing: enforce balanced journal posting transactionally (deferred constraint trigger or controlled posting procedure with equivalent database-enforced invariant). A journal must not commit as posted unless total debit equals total credit using exact numeric arithmetic. Test balanced success and unbalanced rejection.
7. Update/wire all database security tests against current migration names and role grants; repair stale test scripts.
8. Run migrations and the complete security suite against the supported PostgreSQL version. Do not mark complete from SQL review alone.

### New remediation work items
- [SCH-043 / GitHub #96](https://github.com/CharlesMbillo/SchoolOS-KENYA/issues/96): tenant-scoped client event identity and retry idempotency for LPAM.
- [SCH-044 / GitHub #97](https://github.com/CharlesMbillo/SchoolOS-KENYA/issues/97): balanced journal posting with an explicit journal header/posting lifecycle.

## 8. Current implementation evidence and known limits

- The repository contains a PostgreSQL migration runner, tenant transaction helper, database README, and RLS integration test. These are implementation evidence, not proof of production runtime integration.
- The tenant transaction helper uses transaction-local set_config('app.tenant_id', $1, true); request/worker call-site coverage and pool reuse tests still need verification.
- The comprehensive RLS test has been corrected on the working branch: runtime UPDATE denial is asserted as SQLSTATE 42501, and a controlled privileged assertion separately tests append-only trigger SQLSTATE 55000.
- Forward migration `0006_attendance_client_event_id.sql` adds a non-null client-generated event UUID (backfilled for existing rows) and a tenant-scoped unique index. The repository layer must still resolve duplicate retries to the original event; the SQL constraint alone only prevents duplicate insertion.
- Do not widen runtime UPDATE/DELETE grants merely to make the trigger test pass.
- Existing README migration references and actual migration filenames must be reconciled before changing migration order. Applied migrations are immutable; use a new forward migration for schema changes.
- No claim is made that CI is green, all migrations have been executed in this environment, or the production runtime uses PostgreSQL for every request.

## 9. Traceability and change-control rules

1. Every issue, PR, migration and test must cite the namespace and exact ID (for example: ADR D-4, GH blocker #12, M5/#25, SCH-006/#55).
2. Do not reuse ADR decision numbers as GitHub issue labels or module IDs.
3. If an ADR changes, update the ADR register/version and semantic links; do not renumber GitHub issues.
4. If delivery sequencing changes, update #95 and affected epics in the same change set.
5. Every migration is forward-only after application; do not edit an applied migration to retrofit schema.
6. Close work only with linked code, passing tests and evidence. Mark external requirements BLOCKED_EXTERNAL_VALIDATION until authoritative evidence is recorded.

## 10. Sources

- Repository implementation baseline: docs/prompts/PROMPT-008-SCHOOLOS-IMPLEMENTATION-BASELINE.md.
- Database contract and implementation notes: packages/database/README.md.
- Tenant transaction helper: server/platform/with-tenant-transaction.ts.
- RLS test: packages/database/tests/tenant-rls-comprehensive.sql (corrected on the working branch).
- Forward migration: packages/database/migrations/0006_attendance_client_event_id.sql.
- New work items: SCH-043/#96 and SCH-044/#97.
- GitHub programme index: issue #95; module epics #20–#30; blockers #12–#19; backlog SCH-001–SCH-042.
- Reconstructed ADR v1.2: retained project register; original standalone register was not found in the retrieved repository baseline.
