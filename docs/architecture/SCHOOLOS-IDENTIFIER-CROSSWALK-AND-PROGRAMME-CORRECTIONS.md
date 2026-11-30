# SchoolOS Kenya — Identifier Crosswalk and Programme Corrections

**Status:** Working traceability baseline  
**Date:** 30 November 2026  
**Authority:** SchoolOS Terms of Reference (ToR) v1.1 (`docs/ToR.md`), Product Requirements & Architecture Specification (PRD) v1.1 (`docs/PRD.md`), implementation dependency plan (`docs/implementation/dependency-plan.md`), Product Owner-approved decision register (`docs/implementation/decision-register.md`), GitHub programme #95 and epics #20–#30.

## 1. Identifier namespaces — do not conflate

| Namespace | Identifier form | Meaning | Authority |
|---|---|---|---|
| Product/architecture decision register | ADR D-1…D-8 | Approved SchoolOS product and architecture decisions | Reconstructed ADR v1.2 based on PRS v1.0; internal Product Owner approval only; external validation retained |
| GitHub implementation blockers | GH-BLOCKER #12…#19 (historically called GitHub D-1…D-8) | Open evidence/dependency issues blocking implementation scope | GitHub issue tracker |
| GitHub delivery modules | M0…M10, issues #20…#30 | Delivery epics and implementation sequencing | GitHub programme #95 |
| Backlog work items | SCH-001…SCH-042, issues #50…#94 (with issue-number gaps) | Prioritised implementation tasks | GitHub programme #95 |
| Product capability names | SOC, SFORC/DSFC, SmartSchool queues, SGRC, SIDSE, LPAM | Domain/capability names from the PRS/product architecture | PRS v1.0; not delivery module IDs |

**Mandatory notation:** Write “ADR D-4” for the learner identity decision and “GH blocker #13” for the identity/OIDC dependency. Never write an unqualified “D-4” when both namespaces are in scope.

The source roadmap is present in `docs/ToR.md` and `docs/implementation/dependency-plan.md`. Both use the same L0–L5 phase and M0–M10 module identifiers as the original GitHub programme. The crosswalk therefore preserves those identifiers and records the dependency-sequence amendment separately; it does not invent a second module numbering system.

## 2. Product/architecture decisions (ADR namespace)

| ADR ID | Canonical decision name | Internal status | External gate / implementation constraint |
|---|---|---|---|
| ADR D-1 | CBE assessment frameworks are configurable and versioned | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — official assessment descriptors, interpretation and effective-date policy require authoritative validation; no invented rules |
| ADR D-2 | Senior-school pathways are STEM, Social Sciences, and Arts & Sports Science | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — official pathway, subject-combination, accreditation and placement rules require validation; SchoolOS must not determine official placement |
| ADR D-3 | National-aligned curriculum catalogue with controlled school-level configuration | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — catalogue content and updates require validation against current authoritative curriculum sources |
| ADR D-4 | Immutable internal learner UUID; external identifiers are separately verified records | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — applicable identifier formats, lifecycle and official KEMIS mapping require validation |
| ADR D-5 | Versioned KEMIS adapter boundary | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — official KEMIS schemas, access, transport, validation and acknowledgement rules required; simulator only until verified |
| ADR D-6 | Separate versioned KNEC adapter boundary | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — official KNEC exchange formats, access and test evidence required; no assumed CSV/API format |
| ADR D-7 | LPAM uses teacher-supervised event-based registers with offline capture and neutral discrepancy workflow | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — safeguarding, attendance policy, device controls, retention and correction requirements require review |
| ADR D-8 | Tenant isolation, least privilege, auditability, maker/checker, privacy and human approval for consequential actions | APPROVED — INTERNAL PRODUCT BASELINE | OPEN — legal/DPO review, DPIA, retention/residency, RPO/RTO and security acceptance required |

All eight decisions are internally approved. The decision register marks external validation OPEN for every decision where specified, including CBE/curriculum, pathways, learner identifiers, KEMIS, KNEC, LPAM safeguarding/device controls and D-8 governance/security. “Approved” does not mean government endorsement, regulator certification, live API access or external specification validation.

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

## 6. Dependency graph amendment

**Original approved planning baseline:** ToR v1.1 and dependency-plan v1.1 group M2/M3/M5 at L2, M4/M7 at L3, M6/M8 at L4 and M9/M10 at L5. The GitHub index #95 initially mirrored this graph.

**Agreed implementation correction:** retain all module IDs and scope, but sequence M5 before learner-linked academic, attendance and finance schema work because those modules depend on canonical school, campus, learner and enrolment relationships. This is a sequencing amendment, not a renumbering or a change to ADR meanings. Proposed corrected sequence:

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

## 7. Actual PostgreSQL migration crosswalk

The current migration package is the authoritative implementation sequence. These migration filenames are not ADR IDs or delivery module IDs.

| Migration | Implemented schema/control | Relevant module / decision | Current gap or verification note |
|---|---|---|---|
| `0001_platform_tenant_security.sql` | Creates platform/finance/payments/attendance schemas; tenants; audit logs; outbox events; journal lines; payment events; attendance events; tenant RLS helper, FORCE RLS policies and append-only triggers | M0/M2; ADR D-8; M4/M7 schema foundations | Tenant-owned rows have tenant IDs and tenant-scoped unique keys, but most domain references are still plain UUIDs; composite tenant FKs remain incomplete (SCH-006/#55). |
| `0002_outbox_delivery_state.sql` | Adds mutable outbox delivery state with composite FK to outbox event and RLS; removes mutable published state from immutable outbox event facts | M0 platform event delivery; ADR D-8 | Delivery state is mutable operational metadata, not an immutable event fact. |
| `0003_tenant_directory_rls.sql` | Enables and forces RLS on tenant directory rows | M0/M2; ADR D-8 | Tenant bootstrap/provisioning remains a separately controlled privileged path. |
| `0004_runtime_role_grants.sql` | Creates `schoolos_app` NOLOGIN/NOSUPERUSER/NOBYPASSRLS and grants least-privilege schema/table access | M0/M2; ADR D-8 | Contains `ALTER ROLE ... NOSUPERUSER`, which PostgreSQL permits only to a superuser. The non-superuser migration-owner CI attempt failed with 42501. The CI harness now uses a privileged migration connection while separately verifying the runtime login remains non-owner/NOBYPASSRLS. Do not weaken runtime privileges. |
| `0005_identity_memberships.sql` | Adds OIDC issuer/subject-to-tenant membership mapping and RLS policies, including verified-subject bootstrap lookup | M1/M2; ADR D-4 and D-8 | Persistent membership table exists; production OIDC adapter and route-level repository wiring remain outstanding. |
| `0006_attendance_client_event_id.sql` | Backfills and requires immutable client-generated attendance event UUID; unique key `(tenant_id, client_event_id)` | M4; ADR D-7/D-8; SCH-043/#96 | Database uniqueness prevents duplicate rows; repository must still return the original row on retry. |

**Migration discipline:** applied migration files are immutable. Add forward-only migrations for new schema changes. The production preflight list and setup documentation must match these exact filenames and include migration 0006. The current CI harness's superuser migration connection is a test bootstrap accommodation for migration 0004; it does not grant superuser or table ownership to the application runtime role.

## 8. Database integrity remediation — ordered gates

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

## 9. Current implementation evidence and known limits

- The repository contains a PostgreSQL migration runner, tenant transaction helper, database README, and RLS integration test. These are implementation evidence, not proof of production runtime integration.
- The tenant transaction helper uses transaction-local set_config('app.tenant_id', $1, true); request/worker call-site coverage and pool reuse tests still need verification.
- The comprehensive RLS test has been corrected on the working branch: runtime UPDATE denial is asserted as SQLSTATE 42501, and a controlled privileged assertion separately tests append-only trigger SQLSTATE 55000.
- Forward migration `0006_attendance_client_event_id.sql` adds a non-null client-generated event UUID (backfilled for existing rows) and a tenant-scoped unique index. The repository layer must still resolve duplicate retries to the original event; the SQL constraint alone only prevents duplicate insertion.
- Do not widen runtime UPDATE/DELETE grants merely to make the trigger test pass.
- Existing README migration references and actual migration filenames must be reconciled before changing migration order. Applied migrations are immutable; use a new forward migration for schema changes.
- No claim is made that CI is green, all migrations have been executed in this environment, or the production runtime uses PostgreSQL for every request.

## 10. Traceability and change-control rules

1. Every issue, PR, migration and test must cite the namespace and exact ID (for example: ADR D-4, GH blocker #12, M5/#25, SCH-006/#55).
2. Do not reuse ADR decision numbers as GitHub issue labels or module IDs.
3. If an ADR changes, update the ADR register/version and semantic links; do not renumber GitHub issues.
4. If delivery sequencing changes, update #95 and affected epics in the same change set.
5. Every migration is forward-only after application; do not edit an applied migration to retrofit schema.
6. Close work only with linked code, passing tests and evidence. Mark external requirements BLOCKED_EXTERNAL_VALIDATION until authoritative evidence is recorded.

## 11. Sources

- Source ToR and phase baseline: docs/ToR.md (amended to v1.2 for sequencing).
- Product requirements: docs/PRD.md (v1.1).
- Canonical decision register: docs/implementation/decision-register.md (D-1–D-8; all internal approved, external gates OPEN as stated).
- Dependency plan: docs/implementation/dependency-plan.md (amended sequencing; prior graph retained in Git history).
- Repository implementation baseline: docs/prompts/PROMPT-008-SCHOOLOS-IMPLEMENTATION-BASELINE.md.
- Database contract and implementation notes: packages/database/README.md.
- Tenant transaction helper: server/platform/with-tenant-transaction.ts.
- RLS test: packages/database/tests/tenant-rls-comprehensive.sql (corrected on the working branch).
- Forward migration: packages/database/migrations/0006_attendance_client_event_id.sql.
- New work items: SCH-043/#96 and SCH-044/#97.
- GitHub programme index: issue #95; module epics #20–#30; blockers #12–#19; backlog SCH-001–SCH-042.
- Canonical ADR/product decision source: docs/implementation/decision-register.md; all eight decisions are internally approved and external validation remains OPEN where stated.
