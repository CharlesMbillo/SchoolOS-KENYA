# SchoolOS Kenya CBE — implementation dependency plan

## Verified repository baseline (2026-11-29)

The repository default branch is currently a Vite + React application with an Express/TypeScript demo server. Its root package manifest is not a pnpm/Turborepo workspace. There is no established NestJS dual-entrypoint backend, PostgreSQL migration package, Next.js PWA, OpenAPI contract package, or isolated CBE engine. Existing demo state in `server/store.ts` is in-memory and must not be treated as production persistence.

## Dependency order

| Level | Modules | Exit condition |
|---|---|---|
| L0 | M0 | workspace/toolchain, security baseline, migration runner, CI gates, ADR register |
| L1 | M1 | shared contracts, identity/tenant context, API error and event envelope contracts |
| L2 | M2, M3, M5 | platform persistence/security, CBE engine, registration/academic foundations |
| L3 | M4, M7 | finance/attendance domains and KEMIS/KNEC export adapters against approved contracts |
| L4 | M6, M8 | API/web portal and governed AI/analytics integration |
| L5 | M9, M10 | integrations/operations hardening, end-to-end ROCS and release evidence |

Modules at the same level may be developed in parallel only after their upstream interfaces are versioned and accepted. A module must not import sibling module internals; cross-module effects use platform outbox contracts.

## Blocking decision policy

D-1 through D-8 are referenced in the implementation request but their decision statements, options, owners and acceptance criteria are not present in the repository baseline or task input. They are therefore **unresolved blockers**, not decisions that can safely be inferred. Record each decision in the decision register before implementing dependent behavior.

External provider and regulator layouts are also blocked until official, versioned artifacts are supplied and reviewed. Do not infer payload fields, signing algorithms, endpoint paths, code lists, identifier rules, file layouts or acceptance semantics from examples or marketing pages.
