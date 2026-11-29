# Controlled implementation plan — security and persistence tranche

## Branch controls
- Branch: `feat/controlled-implementation-security-persistence`
- Base: `main` at the audited baseline commit.
- Merge target: `main`, only through reviewed pull request.
- No force-push, no direct main changes, no production deployment from this branch.
- Preserve approved D-1–D-8 and keep EV-01–EV-08 open.

## Tranche order
1. Correct the repository decision register to match the approved Product Owner register.
2. Establish a production authentication boundary. Synthetic persona/session exchange is local/demo only. Production must fail closed until a trusted identity adapter exists; do not invent an issuer, claims mapping or provider.
3. Establish PostgreSQL as the authoritative persistence target. Add a migration runner and transaction-scoped tenant context; do not claim the in-memory domain store has been replaced until each domain repository and route is migrated.
4. Strengthen tenant isolation: non-owner application role, no BYPASSRLS, forced RLS, tenant-scoped foreign keys, explicit grants and negative cross-tenant tests.
5. Add executable CI gates for typecheck, lint, unit/security tests, migration checks and build.

## Non-goals
- No change to D-1–D-8.
- No production KEMIS/KNEC/payment integration.
- No invented CBE grading thresholds, official placement logic or external export layouts.
- No claim of production readiness, government endorsement, legal clearance or external validation.
- No wholesale rewrite of UI or domain workflows.

## Acceptance evidence
Each increment identifies changed files, commands executed, results, limitations and follow-up work. A source-code change is not a passed runtime/security test. PostgreSQL RLS tests must run against a real PostgreSQL instance using a non-owner role before the database security gate can be marked passed.

## Current known boundary
The current Express application uses a synthetic in-memory store and custom HMAC session token. The current migration is a foundation, not a complete production schema or proof of RLS enforcement. Until an OIDC adapter, persistent membership lookup, PostgreSQL repositories, migration runner and real PostgreSQL tests exist, production authentication/persistence remain blocked.