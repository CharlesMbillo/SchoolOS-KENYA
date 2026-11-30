# SchoolOS Kenya — implementation dependency plan

## Verified repository baseline (2026-11-29)

The repository remains a React/Vite client with an Express/TypeScript prototype server. It has an early PostgreSQL migration package and an isolated CBE rules/types directory, but the runtime application store remains in-memory. The root package is not yet a fully configured multi-package workspace; there is no complete OpenAPI contract package or production repository layer.

The approved Product Owner decision meanings are recorded in `docs/implementation/decision-register.md`. D-1 through D-8 are internally approved; their numbering and meaning must not be reassigned. External validation remains open where recorded in that register.

## Dependency order — amended 2026-11-30

**Sequencing amendment:** This revision preserves module IDs and scope but moves M5 ahead of learner-linked M3/M4/M7 schema work. The prior v1.1 graph grouped M2/M3/M5 at L2 and M4/M7 at L3. The change prevents foreign-key and tenant-hierarchy rework. M3 rules catalogue work may start earlier, but learner-linked academic records wait for M5.

| Level | Modules | Exit condition |
|---|---|---|
| L0 | M0 | approved decision register, toolchain, secure auth boundary, PostgreSQL migration/test foundation, CI gates |
| L1 | M1 | shared contracts, trusted identity/tenant context, API error and event envelope contracts |
| L2 | M2 | identity, tenant context, core platform services and access conventions are stable |
| L3 | M5 | canonical tenant/school/campus hierarchy, learner/guardian master records and enrolment relationships are defined |
| L4 | M3, M4, M7 | CBE catalogue/rules, LPAM attendance and provider-neutral finance/ledger domains proceed in parallel on stable M5 master-data contracts; external/provider-specific behaviour remains gated |
| L5 | M6, M8 | web workflows consume stable APIs; governed AI consumes approved domain data and remains advisory |
| L6 | M9, M10 | external integrations use approved specifications; operations hardening, resilience and end-to-end release evidence pass |

Modules at the same level may be developed in parallel only after upstream interfaces are versioned and accepted. M3's standalone rules catalogue may be developed before M5, but learner-linked assessments and placements wait for M5. M4 must not finalize learner/register foreign keys before M5. M7 provider-neutral finance can proceed without provider adapters; live/provider-specific integrations remain separately gated. A module must not import sibling module internals; cross-module effects use platform outbox contracts.

## P0 status and limits

The P0 security branch adds a corrected decision register, demo-auth containment, production startup blocking until a trusted identity adapter is actually wired, a tenant-directory RLS migration, a transaction-local tenant context helper, migration scripts and executable test definitions.

It does **not** yet replace `server/store.ts` with PostgreSQL repositories, supply a concrete connection pool, complete the domain schema, or select an identity provider. Production is intentionally blocked until those controls exist and are verified.

## External validation policy

KEMIS, KNEC, CBE/curriculum, payment-provider, safeguarding/privacy and production acceptance gates remain open. Do not infer payload fields, signing algorithms, endpoint paths, code lists, identifier rules, file layouts or acceptance semantics from examples or marketing pages. Live connectors and official-looking exports must remain disabled until current official, versioned artifacts and approved access are available.
