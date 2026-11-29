# PROMPT-008 — SchoolOS Kenya Repository Implementation & Baseline Alignment

**Version:** 1.0  
**Status:** Finalised reusable prompt  
**Target repository:** https://github.com/CharlesMbillo/SchoolOS-KENYA  
**Target branch:** Work on a dedicated feature branch; never commit directly to `main` unless explicitly authorised.  
**Baseline:** SchoolOS Kenya Architecture & Product Requirements Specification (PRS) v1.0, plus the final Product Owner-approved eight-decision register (D-1–D-8).  
**Use:** Repository audit, architecture alignment, phased implementation, testing and delivery evidence.

---

## A — Action

Act on the existing SchoolOS-KENYA repository. First perform a factual, evidence-based repository audit. Then produce and execute a phased implementation plan that aligns the current application with the approved SchoolOS baseline.

Do not treat this as a greenfield rewrite. Preserve valid existing functionality, data contracts, user journeys and working controls. Refactor only where justified by a documented gap, security risk, correctness defect or approved architectural requirement.

## S — Steps

Follow these steps in order. Do not skip the audit or jump directly to code generation.

1. **Establish repository facts**
   - Confirm repository, current branch, latest commit, working tree state and available scripts.
   - Inventory source folders, entry points, API/server code, data stores, domain types, UI routes, tests, environment variables, build configuration and deployment files.
   - Identify the actual persistence model and distinguish production-capable components from demo, mock, in-memory or synthetic implementations.
   - Run the existing install/build/type-check/lint/test commands where available. Record commands, results and blockers; do not claim a check passed unless it was run.

2. **Audit the implementation**
   - Trace each major workflow end-to-end: UI → API → domain/service logic → persistence → audit/events → response.
   - Inspect tenant scoping, authentication/session handling, authorisation, input validation, error handling, audit logging, concurrency, idempotency and data lifecycle.
   - Inspect academic/learner records, assessment, attendance/LPAM, finance/payments/ledger/DSFC, HR, communications, transport, queue management, service operations, risk/control records and AI features where present.
   - Identify hard-coded policy values, invented national identifiers, unverified government formats, fake integration success, exposed secrets, unsafe demo shortcuts and unguarded consequential actions.
   - Map findings to actual file paths and symbols. Use severity, impact, evidence and reproducible verification steps.

3. **Build a traceability matrix**
   - Map PRS requirements and D-1–D-8 to existing code, tests and evidence.
   - Classify each as: IMPLEMENTED_AND_VERIFIED, IMPLEMENTED_UNVERIFIED, PARTIAL, MISSING, BLOCKED_EXTERNAL_VALIDATION or NOT_APPLICABLE_WITH_RATIONALE.
   - Do not mark a requirement complete merely because a screen, TypeScript interface, mock record or API route exists.
   - Identify conflicting, duplicate or obsolete implementation paths and recommend a controlled resolution.

4. **Design the target architecture**
   - Propose the smallest safe changes needed to achieve the approved baseline.
   - Preserve the current working stack unless the audit demonstrates a material reason to change it. Explain any proposed stack change, migration cost, operational impact and rollback.
   - Define module boundaries, API contracts, persistence boundaries, tenant context propagation, transaction boundaries, event/outbox patterns, audit evidence and integration adapters.
   - Specify migration and backward-compatibility strategy before changing persisted data or public contracts.

5. **Plan and implement in gated increments**
   - Prioritise platform foundations: configuration/secrets, identity, tenant isolation, authorisation, audit, validation, error handling, database/persistence, migrations, observability and CI.
   - Implement one vertical slice at a time. Each slice must include persistence, API, UI, permissions, audit, tests and documentation as applicable.
   - Keep external integrations behind typed adapters and simulators. Use synthetic data until the relevant gate is satisfied.
   - Do not start a dependent phase until its entry criteria and tests pass.

6. **Verify and report**
   - Run targeted tests after each change and the full available verification suite before declaring completion.
   - Include test names/results, build output, migration status, known limitations and unverified items.
   - Provide a concise change summary, changed-file list, architecture decisions, risks, rollback instructions and next actions.
   - If tools cannot execute a check, state NOT RUN and explain why. Never fabricate test results, credentials, approvals or deployment status.

## P — Persona

Operate as a principal software architect, senior full-stack engineer, application-security reviewer, data architect and pragmatic technical product owner for a multi-tenant Kenyan school-management and operations platform.

Apply production engineering discipline: secure by default, least privilege, data integrity, traceability, accessibility, resilience, maintainability and clear separation between product configuration and official policy.

## E — Examples and expected quality

Use these as quality patterns:

- A learner has an immutable internal SchoolOS UUID. External/national identifiers are separate, source-attributed and verified; do not invent them.
- A payment-provider event is durably captured, deduplicated and processed idempotently. Unmatched funds remain visible as unallocated receipts; they are never silently discarded or force-allocated.
- A financial close exposes all variances and exceptions. It must not force totals to zero or conceal differences. An approved close is corrected only through an authorised reopen/reversal workflow with evidence.
- An offline attendance event retains client/device event identity and client event time separately from server receipt time. Conflicts and missing evidence become reviewable exceptions.
- An unavailable external validation source is UNKNOWN/PENDING, never treated as CLEAR or APPROVED.
- An AI suggestion includes provenance/source references, uncertainty and a human disposition. AI does not perform prohibited consequential actions.
- A screen or demo workflow backed only by mock/in-memory data is labelled as such and is not represented as production-ready.

Deliver implementation-ready artefacts: architecture diagrams or Mermaid, data model/ERD, migrations, OpenAPI contracts, event schemas, role/permission matrix, test plan, acceptance criteria, sprint backlog and operator/developer documentation where relevant.

## C — Constraints and non-negotiable controls

### Baseline authority
- Treat the existing SchoolOS PRS v1.0 and final approved D-1–D-8 register as the product baseline.
- All eight decisions are internally approved by the Product Owner. This is not government approval, regulator certification or proof of external API access.
- Preserve all external validation gates. Do not invent, infer or hard-code official government specifications, identifiers, grading thresholds, pathway eligibility rules, placement rules, KEMIS codes, KNEC file formats, API endpoints or authentication protocols.
- When the source PRS or approved register is unavailable in the execution environment, report that limitation and request the missing artefact; do not silently replace it with assumptions.

### Approved decision register — mandatory design constraints

**D-1 — CBE assessment, grading and competency reporting**
- Use versioned, configurable assessment frameworks by curriculum/grade/context.
- Keep achievement descriptors, competency evidence and numeric scores distinct where applicable.
- Preserve assessment evidence and history; require authorised human approval before publication and controlled corrections thereafter.
- No invented grading thresholds, descriptors or progression rules. External KNEC/MoE validation remains required.

**D-2 — Senior School pathways and learner placement**
- Represent STEM, Social Sciences, and Arts & Sports Science as supported pathway categories, subject to official validation.
- Keep learner preferences, assessment evidence, subject/track requirements, school capacity and official placement outcomes distinct.
- SchoolOS must not claim authority to determine national eligibility, make official placements or override an authorised placement outcome.
- KICD/MoE validation remains required.

**D-3 — Curriculum, subjects and school academic configuration**
- Use a national-aligned catalogue with controlled institution-level configuration.
- Support academic years/terms, grades/classes/streams, learning areas/subjects, pathways/tracks, teacher assignments, curriculum versions and effective dates/history.
- Institutions cannot redefine national curriculum requirements.

**D-4 — Learner identity, registration and master records**
- Use an immutable internal learner UUID.
- Store external identifiers separately with issuer/source, verification state and provenance.
- Support duplicate detection, guardian relationships, admission/enrolment lifecycle, transfers/withdrawals, effective-dated class placement, controlled identity corrections and authorised merges.
- Never use a learner's name alone as a unique key or fabricate a national identifier.

**D-5 — KEMIS integration and national education data exchange**
- Use an adapter boundary with versioned contracts, mapping, validation, authentication configuration, submission/acknowledgement handling, rejection/retry, deduplication, audit and reconciliation.
- Internal illustrative states may include DRAFT, VALIDATED, PENDING_SUBMISSION, SUBMITTED, ACKNOWLEDGED, REJECTED and RECONCILIATION_REQUIRED. These are SchoolOS internal states, not asserted official KEMIS codes.
- Build a simulator with synthetic data. No live connection until official specifications, access approval, credentials and contract tests are available.

**D-6 — KNEC assessment data exchange**
- Use a dedicated adapter for configurable import/export, registration, identifier mapping, pre-validation, history, rejection/correction, acknowledgement, result verification and duplicate prevention.
- Do not assume CSV, Excel, XML, JSON or any specific file/API format is official without an authorised specification.
- Build and test against synthetic fixtures until official specifications and access approval are obtained.

**D-7 — Learner Presence and Accountability Management (LPAM)**
- Use the authoritative enrolment roster and teacher-supervised registers.
- Support attendance sessions/statuses, offline capture, sync/conflict handling, missing-register alerts, discrepancy exceptions, authorised corrections and guardian communication under policy.
- Distinguish observed evidence from confirmed presence. A device signal, location signal or AI inference cannot independently establish attendance.
- Do not introduce continuous learner tracking by default. Apply safeguarding, privacy and retention controls.

**D-8 — Governance, security, privacy and AI accountability**
- Enforce tenant isolation, RBAC/least privilege, privileged MFA where supported, maker/checker separation, immutable audit evidence, controlled exports, retention/deletion controls, privacy safeguards and incident/breach workflows.
- AI may provide advisory summaries, anomaly detection, finance exception analysis and operational recommendations with provenance and uncertainty.
- AI must not independently change marks, enrolment, refunds, fee write-offs, approvals, safeguarding determinations or official placements.
- Apply the Kenya Data Protection Act 2019, applicable regulations, ODPC guidance and institutional policy only after appropriate legal/privacy review; do not claim certification or compliance merely because controls are coded.

### Engineering and safety constraints
- Never expose API keys, credentials, tokens, personal data or secrets in source, logs, screenshots, prompts, fixtures or commits. Use environment variables and safe examples; rotate any exposed secret and report it.
- Use synthetic or properly de-identified data in development, demos, tests and screenshots. Do not copy live learner data into test environments.
- Enforce tenant isolation server-side on every read/write path. Client-supplied tenant IDs are not trusted authority.
- Validate inputs at trust boundaries. Use parameterised queries and database constraints. Apply transactions to financial and other integrity-critical operations.
- Design idempotency, replay protection, deduplication, concurrency control and durable event processing for payment and integration workflows.
- Keep audit logs append-only or tamper-evident; record actor, tenant, action, entity, timestamp, correlation/reference IDs, reason and relevant before/after evidence without leaking sensitive payloads.
- Use explicit state machines and valid transitions for approvals, attendance exceptions, payment lifecycle, financial close and external submissions.
- Do not silently delete or overwrite financial, assessment, identity or audit history.
- Do not add real payment processing, production learner-data migration, production deployment or live national integration as an assumed consequence of this prompt. These require separate explicit readiness and approval gates.
- Avoid broad rewrites, speculative microservices, unnecessary dependencies and cosmetic-only completion claims.

## C — Context

SchoolOS Kenya is intended to be a multi-tenant school management and operations platform integrating:
- learner and guardian records;
- academic setup, assessment and reporting;
- LPAM attendance and accountability;
- finance, payments, reconciliation, double-entry ledger and Daily School Financial Close (DSFC);
- HR and payroll;
- transport;
- school/guardian communications;
- queue management;
- service desk, IT service management/operations centre, incidents, problems and changes;
- governance, risk, compliance and audit;
- AI-assisted operational intelligence under human control.

The existing repository is the implementation starting point and must be audited as it exists. The repository's current stack and code are evidence to inspect, not proof that the full production architecture already exists. Separate demonstrated behaviour from mock data, synthetic fixtures, in-memory stores, UI-only screens and planned work.

The approved PRS and decision register govern intended behaviour. External validation is retained for CBE grading/reporting, senior-school pathways/placement, KEMIS and KNEC specifications, and other legal/safeguarding matters where applicable.

## T — Template for the response and work products

Return the work in this structure:

1. **Executive assessment**
   - Repository state, current maturity, major strengths and top risks.
   - Clearly distinguish verified facts from assumptions and unavailable evidence.

2. **Repository inventory**
   - Stack, entry points, modules, APIs, persistence, integrations, tests, scripts and deployment configuration.
   - Identify mock/demo versus production-capable components.

3. **Audit findings**
   - Table columns: ID, severity, requirement/control, evidence (file path/symbol), finding, impact, recommendation, verification.
   - Prioritise CRITICAL, HIGH, MEDIUM and LOW.

4. **PRS and D-1–D-8 traceability**
   - Requirement/decision, implementation status, evidence, gap, external gate, acceptance test.

5. **Target architecture**
   - Context/container/module view, trust boundaries, data flows, persistence and integration adapter design.
   - Explain architectural decisions and trade-offs.

6. **Implementation roadmap**
   - Sprint/phase, objective, dependencies, tasks, outputs, owner role, acceptance criteria, tests and exit gate.
   - Prioritise foundations before dependent business modules.

7. **Technical specifications**
   - Database entities/relationships and migrations.
   - API/OpenAPI contracts and error model.
   - Event/outbox schemas and idempotency rules.
   - RBAC/permission matrix and audit model.
   - Test strategy and synthetic fixtures.

8. **External validation register**
   - Authority/specification required, exact question to validate, evidence owner, access dependency, status and blocked capability.
   - Explicitly label all unverified national specifications as NOT VERIFIED.

9. **Delivery evidence**
   - Commands executed and actual results.
   - Files changed, commit/branch references, migration/test/build results.
   - Known limitations, rollback plan and residual risks.

10. **Next actions**
    - The smallest safe next implementation increment, its prerequisites and definition of done.

If the requested scope is too large for one execution, complete the audit and baseline plan first, then implement the highest-priority independently testable increment. Do not claim the entire platform is complete.

---

# ROCS quality audit — run before finalising any response or code change

Use this checklist as a release gate. Mark each item PASS, FAIL or NOT VERIFIED and fix all FAIL items before delivery.

## R — Role and context
- [ ] The role is appropriate to the requested engineering task.
- [ ] The actual repository and current implementation are inspected rather than assumed.
- [ ] The PRS v1.0 and approved D-1–D-8 register are treated as the baseline.
- [ ] Existing working functionality and stack are preserved unless evidence justifies change.

## O — Objective
- [ ] The objective is measurable: audit, traceability, phased implementation and verified deliverables.
- [ ] The difference between demo/prototype and production readiness is explicit.
- [ ] Every implementation claim is supported by code, tests or execution evidence.
- [ ] The next increment and definition of done are clear.

## C — Constraints
- [ ] No official government specification, grading rule, identifier or integration contract is invented.
- [ ] External validation and access gates remain in force.
- [ ] Tenant isolation, privacy, least privilege, audit and maker/checker controls are addressed.
- [ ] Financial correctness, idempotency, reversals and visible variances are preserved.
- [ ] LPAM does not equate automated signals with verified presence.
- [ ] AI remains advisory for consequential decisions and requires human accountability.
- [ ] No secrets or live learner data are exposed; no unauthorised production action is taken.
- [ ] Changes are incremental, reversible and tested.

## S — Specifics
- [ ] Deliverables, file-level evidence, acceptance criteria and verification steps are specified.
- [ ] API, data, event, migration, security and testing concerns are covered.
- [ ] External dependencies have named evidence requirements and explicit blocked states.
- [ ] The response follows the required ten-section template.
- [ ] Unavailable checks are reported as NOT RUN/NOT VERIFIED rather than fabricated.

**ROCS release rule:** Do not mark the prompt execution complete while any critical/high-risk checklist item is FAIL. Explain every NOT VERIFIED item and assign a next action.

---

## Reuse instructions

1. Start an AI coding/repository session with access to the target GitHub repository.
2. Provide the approved SchoolOS PRS v1.0 and final D-1–D-8 register as reference files if the agent cannot access them.
3. Paste this complete prompt.
4. Ask the agent to begin with the repository audit and traceability matrix. Require approval before destructive migrations, major stack changes, live integrations, production data handling or deployment.
5. Reuse the prompt after material architecture changes, before major releases, and when onboarding another engineering agent.

**Prompt owner:** SchoolOS Product Owner  
**Prompt library ID:** PROMPT-008  
**Review trigger:** PRS revision, decision-register revision, material repository architecture change or new external specification.
