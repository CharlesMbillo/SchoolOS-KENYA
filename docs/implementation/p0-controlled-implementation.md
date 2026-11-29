# P0 controlled implementation tranche

Branch: `feat/p0-production-security-foundation`  
Base: `4c3bfb9f5109756d0b24367f439edc43bccca703`  
Scope: approved decision-register correction, demo-auth containment, production startup boundary, PostgreSQL tenant foundation and executable security tests.

## Non-negotiable decision controls

- D-1 through D-8 are approved internal Product Owner decisions. Their meanings and numbering are not changed by this branch.
- External validation gates remain OPEN. No KEMIS/KNEC live connector, official grading thresholds, government placement authority, payment provider contract or regulatory approval is asserted.
- The current React/Express application remains a prototype. This tranche does not claim the in-memory application store has been replaced by PostgreSQL.

## Authentication boundary

- Synthetic persona discovery and session issuance are available only when `ENABLE_DEMO_AUTH=true` outside production.
- Production rejects synthetic demo authentication.
- Production startup requires a strong configured `SESSION_SECRET` and a trusted identity adapter. No such adapter/provider is currently selected or wired, so production startup intentionally remains blocked.
- An environment variable claiming that an adapter exists is not accepted as proof. The startup call passes `false` until a real adapter is implemented and injected.
- Development sessions may use a process-ephemeral secret when no configured secret is present. This is not suitable for persistent sessions and is not a production fallback.

## PostgreSQL foundation

- Migration 0003 adds forced RLS to the tenant directory itself.
- The migration runner uses `psql` and applies numbered migrations in order.
- `withTenantTransaction` defines transaction-local tenant scope to prevent pooled connection context leakage.
- Domain repository wiring, a concrete pg Pool lifecycle and replacing the in-memory store are follow-on work; do not describe runtime persistence as complete.

## Executable verification

- `bun run test`: authentication policy tests.
- `bun run lint`: existing TypeScript check.
- `bun run build`: Vite production build.
- `bash scripts/test-postgres-security.sh`: applies migrations and asserts tenant RLS, no-context visibility, cross-tenant insert denial, append-only update rejection and test-role privilege flags.

The PostgreSQL script is destructive to the target schema and must only be run against a newly created disposable database.

## Exit criteria

This tranche is not complete until GitHub Actions has run successfully on the branch and the PostgreSQL test job reports PASS. A source commit alone is not test evidence. Production remains blocked pending an actual identity adapter, complete persistent repositories, role grants and security acceptance.
