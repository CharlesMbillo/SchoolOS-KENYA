# SchoolOS Kenya — approved Product Owner decision register

Status date: 2026-11-29  
Register authority: Product Owner-approved decisions D-1–D-8  
Decision status: **APPROVED — INTERNAL PRODUCT BASELINE**  
External validation: **OPEN where specified; no external approval is implied.**

This register supersedes the stale decision mapping previously committed in this repository. The D-number meanings below are fixed and must not be reassigned. GitHub implementation blocker issues #12–#19 are a separate issue-number namespace and must never be described as ADR D-1–D-8. Use the explicit prefix “GH blocker #12” (etc.) when referring to those tracker issues. Approval establishes the internal product direction only; it does not establish government endorsement, regulatory compliance, provider certification, or permission to exchange live data.

| ID | Approved decision | Implementation constraints | External validation status |
|---|---|---|---|
| D-1 | CBE assessment frameworks are configurable and versioned. | Preserve source evidence and effective dates; do not invent grading thresholds/descriptors; require controlled human approval before publication. | **OPEN** — verify current official assessment descriptors, interpretation and effective-date policy with the relevant education authorities. |
| D-2 | Senior-school pathways are STEM, Social Sciences, and Arts & Sports Science. | Separate learner preference, evidence, subject requirements, school capacity and official placement. SchoolOS must not claim national placement authority. | **OPEN** — verify current official pathway, subject combination, accreditation and placement rules. |
| D-3 | Provide a national-aligned curriculum catalogue with controlled school-level configuration. | Version catalogues and preserve source/effective-date provenance; school configuration must not silently alter national catalogue facts. | **OPEN** — verify catalogue content and updates against current authoritative curriculum sources. |
| D-4 | Use an immutable internal learner UUID; maintain external identifiers as separately verified records. | Support duplicate review, guardian/authority verification, enrolment lifecycle and controlled merge/correction history. Never treat an unverified external identifier as authoritative. | **OPEN** — verify applicable identifier formats, lifecycle and official KEMIS mapping. |
| D-5 | Provide a versioned KEMIS adapter boundary. | Implement canonical internal contracts and synthetic simulator fixtures only until official schemas, access, transport, validation and acknowledgement rules are supplied. Do not invent a live connector. | **OPEN** — official KEMIS technical specification, access and test facility required. |
| D-6 | Provide a separate versioned KNEC adapter boundary. | Use synthetic fixtures until official formats and validation rules are supplied. Do not represent generic CSV output as an official KNEC exchange format. | **OPEN** — official KNEC exchange specifications, access and test evidence required. |
| D-7 | LPAM uses teacher-supervised, event-based registers with offline capture and a neutral discrepancy workflow. | Preserve event provenance, actor, device/source, client and server times, idempotency and correction history. No continuous learner tracking by default. | **OPEN** — verify safeguarding, attendance policy, device controls, retention and correction requirements with qualified reviewers and participating schools. |
| D-8 | Enforce tenant isolation, least privilege, auditability, maker/checker, privacy and human approval for consequential actions. | Use secure identity, tenant-scoped access, immutable audit evidence, controlled retention and governed AI. AI is advisory; it cannot autonomously decide consequential learner, financial or safeguarding outcomes. | **OPEN** — legal/DPO review, DPIA determination, retention/residency decisions, operational RPO/RTO and security acceptance remain required. |

## External specification and assurance register

| Authority / provider | Status | Evidence required before production use |
|---|---|---|
| KEMIS | UNVERIFIED — OPEN | Current official schema, identifiers, transport, authentication, validation, acknowledgement, retry and correction rules; approved access/test environment. |
| KNEC (including applicable assessment programmes) | UNVERIFIED — OPEN | Current official exchange layouts, code lists, validation, signing, submission and correction rules; approved test access. |
| Curriculum / CBE authorities | UNVERIFIED — OPEN | Official curriculum catalogues, descriptors, grading interpretation, effective dates and pathway/subject rules. |
| Safaricom Daraja | UNVERIFIED — OPEN | Merchant-approved API/version documents, credentials, callback authentication, idempotency, settlement and reversal contract. |
| KCB Buni | UNVERIFIED — OPEN | Merchant integration pack, environment, authentication, callback, settlement and reversal contract. |
| Kenyan privacy and child-data controls | LEGAL REVIEW REQUIRED — OPEN | Qualified counsel/DPO review of applicable law and guidance, lawful basis, child-data safeguards, DPIA, retention and cross-border transfer. |
| Production operations | NOT ACCEPTED — OPEN | Security assessment, backups/restore, monitoring, incident response, support model, RPO/RTO and pilot authorisation. |

## Change control

1. D-1–D-8 may only be changed through a documented Product Owner decision amendment with rationale, impact analysis and version history.
2. Technical implementation must not reinterpret or renumber approved decisions.
3. External validation gates are tracked separately and may only be closed with cited, versioned evidence and named reviewer approval.
4. Synthetic data, simulator responses, internal tests and user-interface labels are not evidence of external approval.
5. A release must fail closed when a required external specification or security acceptance gate is unresolved.
