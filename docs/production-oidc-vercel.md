# Production OIDC and database setup (Vercel)

This setup enables **OIDC authentication and PostgreSQL-backed identity/membership lookup**. It does **not** make the rest of the SchoolOS domain modules durable: `server/store.ts` still provides an in-memory prototype store. Do not use real learner, finance, or school operational data until domain repositories are migrated and reviewed for PostgreSQL/RLS, transactions, and persistence.

## 1. Provision PostgreSQL

Create a PostgreSQL database and distinct migration and runtime login roles. The migrations create the non-login `schoolos_app` role; the runtime login should inherit it and must not be a superuser, database creator, role creator, or `BYPASSRLS` role. Never use the migration credential in Vercel runtime configuration.

Run migrations from a trusted local/CI terminal:

```bash
MIGRATION_DATABASE_URL='postgres://schoolos_migrator:<password>@<host>:5432/<db>?sslmode=require' npm run db:migrate
```

Provision database `CONNECT` and runtime role membership using your database administrator's controlled provisioning process. Then run the seeder below with the migration credential; it can optionally grant `schoolos_app` to the runtime login if that migration credential has grant authority.

## 2. Seed one tenant and its initial OIDC user

Pick a stable tenant UUID once (for example, generate one with `uuidgen`) and keep it for reruns. `SEED_OIDC_SUBJECT` must be the exact stable `sub` claim from the provider, not an email address. The issuer must be the provider's canonical HTTPS issuer URL. CSV fields are optional; leave them empty if no IDs are assigned yet.

```bash
MIGRATION_DATABASE_URL='postgres://schoolos_migrator:<password>@<host>:5432/<db>?sslmode=require' \
SEED_TENANT_ID='<stable-tenant-uuid>' \
SEED_TENANT_KEY='kawangware-academy' \
SEED_OIDC_ISSUER='https://your-oidc-provider.example.com' \
SEED_OIDC_SUBJECT='<user-sub-claim>' \
SEED_USER_EMAIL='principal@school.ac.ke' \
SEED_USER_NAME='School Principal' \
SEED_ROLE_CODE='PRINCIPAL' \
SEED_RUNTIME_DB_ROLE='schoolos_runtime' \
npm run db:seed:oidc
```

The seeder writes the tenant and membership within `withTenantTransaction`, setting transaction-local `app.tenant_id` before either forced-RLS write. Reuse the same UUID and tenant key for repeat runs. It never uses client-supplied tenant context from a request. Manual SQL bootstrap is intentionally not documented as a shortcut because forced RLS requires an explicitly controlled privileged provisioning procedure.

## 3. Register the OIDC application

Register this exact callback URL in the OIDC provider and use the same value for `OIDC_REDIRECT_URI`:

`https://schoolos-kenya-delta.vercel.app/api/v1/auth/oidc/callback`

Configure the provider's issuer, client ID, and client secret. The default scopes are `openid profile email`; override only if your provider requires a different supported scope set.

## 4. Configure Vercel Production variables

Set these in **Vercel → Project Settings → Environment Variables → Production**:

- `NODE_ENV=production` (Vercel normally supplies this for production deployments)
- `ENABLE_DEMO_AUTH=false`
- `SESSION_SECRET`: generated random secret, at least 32 characters
- `DATABASE_URL`: runtime login URL only
- `OIDC_ISSUER_URL`
- `OIDC_CLIENT_ID`
- `OIDC_CLIENT_SECRET` (secret)
- `OIDC_REDIRECT_URI` (exact callback above)
- `OIDC_SCOPES=openid profile email` (optional; this is the default)

Do **not** set `MIGRATION_DATABASE_URL` or `SEED_*` variables in Vercel runtime. Keep `SESSION_SECRET`, database URLs, and client secrets out of Git, logs, screenshots, and chat. If a secret was exposed, rotate it.

For same-origin Vercel API routing, leave `VITE_API_BASE_URL` blank. It is a public build-time URL only when hosting the frontend separately from the API; changing it requires rebuilding the frontend.

## 5. Run preflight before redeploy

In a trusted terminal, use the same OIDC and runtime database settings as Vercel and additionally provide the separate migration connection URL so the verifier can read private schema-migration metadata without granting that access to the runtime role:

```bash
NODE_ENV=production ENABLE_DEMO_AUTH=false \
SESSION_SECRET='<random-secret-of-at-least-32-characters>' \
DATABASE_URL='postgres://schoolos_runtime:<password>@<host>:5432/<db>?sslmode=require' \
MIGRATION_DATABASE_URL='postgres://schoolos_migrator:<password>@<host>:5432/<db>?sslmode=require' \
OIDC_ISSUER_URL='https://your-oidc-provider.example.com' \
OIDC_CLIENT_ID='<client-id>' \
OIDC_CLIENT_SECRET='<client-secret>' \
OIDC_REDIRECT_URI='https://schoolos-kenya-delta.vercel.app/api/v1/auth/oidc/callback' \
npm run prod:preflight
```

Preflight checks the actual migration filenames and applied migration records, OIDC discovery/JWKS reachability, strong production secret policy, runtime role inheritance/privileges, and forced RLS on the tenant directory tables. It is a deployment check—not a substitute for end-to-end testing against your provider, backup/restore validation, or production domain persistence.

After preflight passes, redeploy Vercel. Verify `/healthz`, `/readyz`, and `/api/v1/auth/mode`; expected auth mode is `OIDC`. Sign in and verify the callback lands at the workspace. An identity without an active `(issuer, subject)` tenant membership must be denied.

## Current readiness boundary

The OIDC callback and identity/membership lookups use PostgreSQL. The operational application modules still use the in-memory prototype store. Vercel serverless instances can restart or differ between requests, so writes to those modules are not durable or safe as production records yet. Treat this as an OIDC integration/staging milestone, not approval to process live school data.
