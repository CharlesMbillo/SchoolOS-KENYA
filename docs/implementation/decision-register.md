# Architecture decision register — open gates

Status date: 2026-11-29

The implementation request names D-1 through D-8 but does not include their decision text. The following entries deliberately remain open; assigning guessed decisions would create false assurance.

| ID | Status | Required decision evidence | Blocks |
|---|---|---|---|
| D-1 | OPEN — BLOCKING | Canonical tenant/school/campus hierarchy and tenancy boundary | M0/M1/M2 |
| D-2 | OPEN — BLOCKING | Identity provider, OIDC claims, guardian identity/link verification and session lifecycle | M1/M2/M6 |
| D-3 | OPEN — BLOCKING | CBE 2025 official grading-band descriptors, score interpretation and effective-date policy | M3/M5 |
| D-4 | OPEN — BLOCKING | Senior Secondary pathway/subject combination rules and authoritative accreditation catalogue, including double/triple pathway meaning | M3/M5 |
| D-5 | OPEN — BLOCKING | Official KEMIS/KNEC schemas, transport, signing, acknowledgement, retry and correction rules | M7 |
| D-6 | OPEN — BLOCKING | Safaricom Daraja, KCB Buni and any USSD aggregator approved API versions, auth/signature, callback and settlement specifications | payment adapters |
| D-7 | OPEN — BLOCKING | Offline attendance conflict policy, device trust, retention, safeguarding and correction workflow under ADR-013 | M4/M6 |
| D-8 | OPEN — BLOCKING | Data residency, retention schedule, lawful basis/consent matrix, DPIA and operational RPO/RTO/security acceptance | M0/M2/M8/M10 |

## External specification verification register

| Provider / authority | Current state | Required evidence before production |
|---|---|---|
| Safaricom Daraja | UNVERIFIED | Official product/API version docs, app credentials process, callback validation, idempotency and reversal semantics |
| KCB Buni | UNVERIFIED | Official merchant integration pack, endpoint/environment details, authentication/signature, callback and settlement contract |
| KEMIS | UNVERIFIED | Current official export schema, identifier lifecycle, transport, validation/acknowledgement and correction process |
| KNEC (KPSEA/KJSEA/CBA) | UNVERIFIED | Current official assessment/export layouts, code lists, signing and submission acceptance rules |
| USSD aggregator | UNVERIFIED / provider not selected | Named provider, official API/authentication/callback/charging specification |
| Kenya regulatory controls | LEGAL REVIEW REQUIRED | Counsel/DPO review of current Data Protection Act 2019 obligations, ODPC guidance, child-data DPIA, retention and cross-border transfer controls |

No production export, payment adapter or regulatory certification claim is made by this register.
