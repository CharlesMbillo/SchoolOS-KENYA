# Approved product decision register

Status date: 2026-11-29  
Authority: Product Owner decisions approved in the SchoolOS Kenya Architecture Baseline and Implementation Control Pack v1.1.

This register records approved internal product decisions. Approval is not government endorsement, statutory certification, provider approval, legal clearance, or proof that an implementation or external integration has passed validation.

| ID | Approved decision | Implementation constraints | External validation state |
|---|---|---|---|
| D-1 | Assessment frameworks are configurable and versioned. | Do not invent grading thresholds or descriptors. Preserve source, version, effective dates, publication and correction history. | OPEN — official CBE descriptors and assessment policy must be validated. |
| D-2 | Senior-school pathways are STEM, Social Sciences, and Arts & Sports Science. | Model pathways and subject combinations as versioned catalogues. School preferences/evidence must remain distinct from national placement decisions. SchoolOS has no national placement authority. | OPEN — pathway, subject-combination and placement rules require authoritative validation. |
| D-3 | Use a national-aligned curriculum catalogue with controlled school configuration. | Keep nationally sourced catalogue data distinct from school-level configurable delivery settings; version and date every change. | OPEN — curriculum catalogue/source validation remains required. |
| D-4 | Use an immutable internal learner UUID and separately verified external identifiers. | Support duplicate review, guardian verification/linkage, enrolment lifecycle and correction/merge history without reusing internal IDs. | OPEN — external identifier lifecycle and authoritative identity rules require validation. |
| D-5 | Provide a KEMIS adapter boundary; simulator only until official specifications and access are available. | Internal states and acknowledgements must never be represented as official KEMIS acceptance or status. | OPEN — official schema, access, transport, acknowledgement and correction rules. |
| D-6 | Provide a KNEC adapter boundary; use synthetic fixtures until official specifications and access are available. | Do not infer or label an assumed CSV/export layout as an official KNEC format. | OPEN — official assessment exchange formats, code lists, signing and acceptance rules. |
| D-7 | LPAM uses an authoritative roster, teacher-supervised registers, offline capture and discrepancy workflow. | No continuous learner tracking by default. Preserve event provenance, correction history, safeguarding and controlled offline data. | OPEN — safeguarding, attendance, device trust, retention and correction controls require validation. |
| D-8 | Apply tenant isolation, RBAC, least privilege, privileged MFA where supported, maker/checker, immutable audit, privacy controls and AI advisory-only use for consequential actions. | Production identity must be trusted; tenant context must be server-derived; consequential decisions require authorised human disposition. | OPEN — privacy/legal, security assurance, operational RPO/RTO and production acceptance remain gates. |

## External validation gates — remain open

- EV-01: CBE assessment frameworks, descriptors and curriculum.
- EV-02: Senior-school pathways, subject combinations and placement boundaries.
- EV-03: Learner identifiers, guardian/identity lifecycle and KEMIS.
- EV-04: KNEC exchange specifications and acceptance.
- EV-05: LPAM safeguarding, attendance and offline-device controls.
- EV-06: Data protection, child-data safeguards, DPIA, lawful basis, retention and legal review.
- EV-07: Payment-provider contracts, authentication, callbacks, settlement and accounting.
- EV-08: Production security, resilience, backup/restore, RPO/RTO and release acceptance.

No implementation task or internal approval closes an external validation gate. Gate closure requires recorded authoritative evidence, accountable reviewer, date, scope and approval.

## Change control

Changes to D-1–D-8 require an explicit Product Owner decision, a dated decision record and impact analysis. Engineering must not silently reinterpret or reopen these decisions.