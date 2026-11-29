# SchoolOS Kenya — implementation dependency plan

## Verified repository baseline (2026-11-29)

The repository remains a React/Vite client with an Express/TypeScript prototype server. It has an early PostgreSQL migration package and an isolated CBE rules/types directory, but the runtime application store remains in-memory. The root package is not yet a fully configured multi-package workspace; there is no complete OpenAPI contract package or production repository layer.

The approved Product Owner decision meanings are recorded in `docs/implementation/decision-register.md`. D-1 through D-8 are internally approved; their numbering and meaning must not be reassigned. External validation remains open where recorded in that register.

## Dependency order

| Level | Modules | Exit condition |
|---|---|---|
| L0 | M0 | approved decision register, toolchain, secure auth boundary, PostgreSQL migration/test foundation, CI gates |
| L1 | M1 | shared contracts, trusted identity/tenant context, API error and event envelope contracts |
| L2 | M2, M3, M5 | durable platform persistence/security, CBE engine, registration/academic foundations |
| L3 | M4, M7 | finance/attendance domains and KEMIS/KNEC adapters against approved contracts |
| L4 | M6, M8 | API/web portal and governed AI/analytics integration |
| L5 | M9, M10 | integrations/operations hardening, end-to-end ROCS and release evidence |

Modules at the same level may be developed in parallel only after upstream interfaces are versioned and accepted. A module must not import sibling module internals; cross-module effects use platform outbox contracts.

## P0 status and limits

The P0 security branch adds a corrected decision register, demo-auth containment, production startup blocking until a trusted identity adapter is actually wired, a tenant-directory RLS migration, a transaction-local tenant context helper, migration scripts and executable test definitions.

It does **not** yet replace `server/store.ts` with PostgreSQL repositories, supply a concrete connection pool, complete the domain schema, or select an identity provider. Production is intentionally blocked until those controls exist and are verified.

## External validation policy

KEMIS, KNEC, CBE/curriculum, payment-provider, safeguarding/privacy and production acceptance gates remain open. Do not infer payload fields, signing algorithms, endpoint paths, code lists, identifier rules, file layouts or acceptance semantics from examples or marketing pages. Live connectors and official-looking exports must remain disabled until current official, versioned artifacts and approved access are available.
