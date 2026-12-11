# SchoolOS Kenya

**Multi-Tenant Kenyan School Enterprise Resource Planning (ERP) & Operations Platform**

SchoolOS Kenya integrates learner identity & lifecycle management (bulk CSV admissions, exit clearance), D3 term attendance analytics & child-safe Learner Presence and Accountability Management (LPAM), Master Timetables, Homework/LMS sharing, Academic Calendar & Notice Boards, Library, Hostel/Boarding & Exeat, Pastoral Discipline, Co-Curricular Clubs, Competency-Based Education (CBE) assessment, non-custodial fee collection & Daily School Financial Close (DSFC), double-entry bookkeeping, Kenya statutory payroll, procurement & stores, HR & supervised transport, consent-gated guardian communications, SmartSchool physical queues, Service Operations Centre (SOC), Governance/Risk/Compliance (GRC), Data Privacy Audit, and the strictly advisory **School Virtual Assistant**.

---

## Architecture & Current Maturity Boundary

> **Important engineering distinction:** The live Express/React domain runtime (`server.ts`, `server/store.ts`, `server/seed.ts`) currently operates as an **interactive workspace backed by an in-memory multi-tenant store** with synthetic fixtures, while **OIDC authentication (`server/security/oidc-adapter.ts`), PostgreSQL membership resolution (`0005_identity_memberships.sql`), and runtime security guards (`server/security/auth-policy.ts`)** enforce strict production boundaries. Full domain-table repository migration to PostgreSQL remains gated on Phase L2.

| Layer | Current State | Location |
|---|---|---|
| **Web Client** | React 19 + TypeScript + Tailwind CSS v4 + D3 v7 SPA (Vite 8), collapsible module/submenu navigation | `src/` |
| **API & Monolith Server** | Express + TypeScript (`PORT=3000`), Vite dev middleware (`hmr: false`) | `server.ts`, `server/app.ts`, `server/store.ts`, `server/seed.ts` |
| **Security & OIDC Identity** | Cryptographic OIDC PKCE + JWKS ID-token verification (`OIDC`), or opt-in local/preview demo auth (`ENABLE_DEMO_AUTH=true`); production fails closed without strong `SESSION_SECRET` and OIDC/PostgreSQL config | `server/security/auth-policy.ts`, `server/security/oidc-adapter.ts` |
| **PostgreSQL RLS Foundation** | Numbered migrations `0001`–`0005` (`platform.tenants`, `platform.tenant_memberships`, `FORCE ROW LEVEL SECURITY`, non-owner `schoolos_app` role, transaction-local `app.tenant_id` wrapper) | `packages/database/`, `server/platform/with-tenant-transaction.ts` |
| **CBE Rules Engine** | Versioned framework types & fail-closed pathway validator pending official accreditation catalogue | `packages/cbe-engine/src/` |
| **Governed AI & Virtual Assistant** | Direct tenant-scoped database query mode by default + optional `@google/genai` PII-redacted advisory (`piiRedacted: true`) | `server/gemini.ts`, `src/components/VirtualAssistantDrawer.tsx` |

---

## Competitive Gap Analysis Summary (Kenyan School ERPs)

Benchmarked against **Acadex SMS**, **Celebra School ERP**, **Zaroda School ERP**, **ShuleTech**, and **SchoolCompanion ERP**:

- **Differentiators Retained & Strengthened:** 5-class double-entry General Ledger (`1000`–`5000`), Trial Balance & Financial Statements, Daily School Financial Close (DSFC) with variance preservation, cryptographic webhook signature quarantine, Kenya ODPC **Data Privacy Audit** exclusion matrix, child-safe LPAM registers (`MISSING_REGISTER` isolated from absence), and a responsive **D3 Academic Term Attendance Calendar Heatmap**.
- **Parity Gaps Closed (`v1.2`):** Added **Master Timetable & Clash Detection**, **Homework & Revision LMS Sharing**, **Academic Calendar & Notice Board**, **Library Book Circulation**, **Hostel / Boarding & Exeat Management**, **Pastoral Care & Student Discipline**, **Co-Curricular Clubs & Societies**, **Kenya Statutory Payroll (PAYE, NSSF, SHIF 2.75%, Affordable Housing Levy 1.5%)**, **Bulk CSV Learner Admissions Import**, **Multi-Department Exit Clearance**, and renamed **School Co-Driver** to **School Virtual Assistant**.

---

## Approved Product Owner Decisions (D-1–D-8)

All eight internal product baseline decisions are fixed in [`docs/implementation/decision-register.md`](docs/implementation/decision-register.md). External government, curriculum, tax, and payment-provider gates remain **OPEN** until official specifications and legal sign-off are obtained:

- **D-1:** Versioned, configurable CBE assessment frameworks with human approval before publication.
- **D-2:** Senior School pathways (`STEM`, `Social Sciences`, `Arts & Sports Science`) separated from official national placement authority.
- **D-3:** National-aligned curriculum catalogue with controlled institution-level configuration.
- **D-4:** Immutable internal learner UUID; external identifiers (e.g., KEMIS/UPI) stored separately with issuer provenance and verification state.
- **D-5:** Versioned KEMIS adapter boundary using synthetic fixtures until official API specification & access are approved.
- **D-6:** Separate versioned KNEC adapter boundary using synthetic fixtures until official exchange formats & validation rules are supplied.
- **D-7:** LPAM teacher-supervised, event-based registers (`MISSING_REGISTER` isolated from learner absence; zero continuous child GPS tracking).
- **D-8:** Tenant isolation, least-privilege RBAC, maker-checker separation, append-only audit evidence, Kenya ODPC DPA 2019 privacy safeguards, and advisory-only AI.

---

## Implemented Application Modules

1. **Dashboard & School Virtual Assistant (`DashboardView`, `VirtualAssistantDrawer`)** — Role-scoped KPIs, direct tenant-scoped database query mode (`DIRECT_QUERY` via `POST /api/v1/assistant/query`), and optional PII-minimised Gemini advisory mode (`GOVERNED_GEMINI_AI`, shortcut `Ctrl+Space`).
2. **Registration, Presence & Clearance (`PresenceAcademicsView`)** — Immutable learner UUID master records, **Bulk CSV Admissions Import**, **Multi-Department Exit & Transfer Clearance** (Finance/Library/Hostel/Stores sign-offs + Leaving Certificate refs), morning/afternoon LPAM registers with offline sync queue, **D3 Academic Term Attendance Calendar Heatmap**, subject attendance, and discrepancy exceptions.
3. **Timetable, Homework & Calendar (`TimetableLmsView`)** — Weekly class-period Master Timetable with class & teacher clash prevention (`409`), CBC Homework & Revision LMS materials, Academic Calendar events, and audience-targeted Digital Notice Board.
4. **Examination & CBE Grading (`ExaminationView`)** — Mark Entry Matrix, versioned deterministic rubric evaluation, Per Student, Per Subject, Per Exam, and consolidated Broad Sheet reports, plus maker-checker academic transitions.
5. **Campus Life & Welfare (`CampusLifeView`)** — ISBN Library cataloguing & book loans/returns, Hostel dormitory capacities & guardian-verified Exeat passes, Pastoral/Discipline case workflows (`OPEN` → `COUNSELLING` → `RESOLVED`), and Co-Curricular Clubs & Societies.
6. **Finance & DSFC (`FinanceDsfcView`)** — Fee structures, prioritized voteheads, fee write-offs (maker-checker), idempotent payment intents, signed provider webhook ingestion & invalid-signature quarantine, unallocated suspense queue, 5-class Chart of Accounts (`1000`–`5000`), double-entry journals, live Trial Balance, Income & Balance Sheet statements, supplier payables, fixed assets register, and Daily School Financial Close (DSFC).
7. **Procurement & Stores (`ProcurementStoresView`)** — Multi-category stock inventory ledger and maker-checker purchase requisitions.
8. **HR, Kenya Statutory Payroll & Supervised Transport (`HrTransportView`)** — Staff records, leave approval workflows, **Kenya Statutory Payroll** (`PAYE`, `NSSF`, `SHIF 2.75%`, `Affordable Housing Levy 1.5%`) with dual-control approval, NTSA vehicle inspection tracking, and supervised boarding/arrival counts (no continuous child GPS).
9. **Communication & SmartSchool Queue (`CommsQueueView`, `SmartSchoolQueueView`)** — Purpose-scoped guardian consent gatekeeper (`SUPPRESSED_NO_CONSENT` when unconsented), masked logs, and service-desk physical queue ticketing.
10. **Parent Portal (`ParentPortalView`)** — Child-scoped guardian view covering dependants' invoices, verified receipts, CBE results, attendance, **Homework**, **Weekly Timetable**, **Notice Board & Calendar**, **Library Loans**, **Hostel/Exeat Status**, **Clubs**, **Pastoral Notes**, and campus queue tokens.
11. **Identity & Verification (`AccessVerificationView`)** — Multi-tenant synthetic persona switcher (9 roles across 2 tenants: Acacia Ridge Academy Group & Coastline Preparatory Trust), RBAC matrix, and guardian authority verification.
12. **SOC, GRC, Audit & Data Privacy Audit (`SocGrcView`, `OverviewSocView`, `GrcAuditAiView`, `DataPrivacyAuditWidget`)** — Service catalogue, incident lifecycle, maker-checker change requests, live adversarial verification probes (`TEST-001`, `TEST-004`, `TEST-006`, `TEST-011`), append-only audit trail, GRC risk/control/regulatory registers, and the **Data Privacy Audit** transparency widget.

---

## Quickstart (Local / Non-Production Demo)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure `.env`

Copy `.env.example` to `.env` (`.env*` files are gitignored). Because synthetic demo authentication is disabled by default (`ENABLE_DEMO_AUTH=false`), set `ENABLE_DEMO_AUTH=true` explicitly for local non-production evaluation:

```dotenv
ENABLE_DEMO_AUTH=true
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

> **Production Guardrail:** `NODE_ENV=production` always rejects `ENABLE_DEMO_AUTH=true` and blocks startup until a 32+ character `SESSION_SECRET`, `DATABASE_URL`, and OIDC identity adapter variables are configured (`server/security/auth-policy.ts`).

### 3. Run Development Server

```bash
npm run dev
```

The server listens on `http://localhost:3000` (health probes at `/healthz` and `/readyz`).

> **Static Hosting Note (e.g. Vercel):** Vercel mounts the Express API via `api/index.ts` and `vercel.json`. When `NODE_ENV=production` is active without `SESSION_SECRET` (32+ chars), `DATABASE_URL`, and OIDC credentials (`OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`), `/api/*` intentionally returns `503 PRODUCTION_STARTUP_BLOCKED` rather than allowing synthetic demo login.

### 4. Production OIDC + PostgreSQL Setup (Vercel / Cloud Run)

1. Provision a PostgreSQL 18 database and create `schoolos_migrator` and `schoolos_runtime` roles (`packages/database/README.md`).
2. Run migrations `0001`–`0005` (`MIGRATION_DATABASE_URL=... npm run db:migrate`), grant `schoolos_app` to `schoolos_runtime`, and verify via `DATABASE_URL=... npm run db:verify`.
3. Provision an active tenant in `platform.tenants` and user membership in `platform.tenant_memberships` matching your OIDC provider's `(oidc_issuer, oidc_subject)` using the RLS-scoped seeder:
   ```bash
   MIGRATION_DATABASE_URL="..." \
   SEED_TENANT_KEY="kawangware-academy" \
   SEED_OIDC_ISSUER="https://your-oidc-provider.example.com" \
   SEED_OIDC_SUBJECT="<user-sub-claim>" \
   SEED_USER_EMAIL="principal@school.ac.ke" \
   SEED_USER_NAME="School Principal" \
   SEED_ROLE_CODE="PRINCIPAL" \
   SEED_RUNTIME_DB_ROLE="schoolos_runtime" \
   npm run db:seed:oidc
   ```
   *(If seeding manually with SQL instead, note that `platform.tenants` and `platform.tenant_memberships` enforce `FORCE ROW LEVEL SECURITY`, requiring `SELECT set_config('app.tenant_id', '<tenant-uuid>', true)` inside the transaction and `jsonb` array casts such as `'[]'::jsonb`.)*
4. Configure environment variables (`SESSION_SECRET` >= 32 chars, `DATABASE_URL`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, and `ENABLE_DEMO_AUTH=false`), then run `npm run prod:preflight` before redeploying on Vercel.

---

## Scripts, Testing & CI Gates

| Command | Purpose |
|---|---|
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build production frontend bundle (`vite build`) |
| `npm run lint` / `npm run typecheck` | Run TypeScript static check (`tsc --noEmit`) |
| `npm test` | Run all 16 security, OIDC adapter, tenant-transaction, and database transaction tests |
| `npm run db:migrate` | Apply PostgreSQL migrations `0001`–`0005` via `MIGRATION_DATABASE_URL` |
| `npm run db:seed:oidc` | Seed an active tenant + OIDC membership inside a transaction-scoped RLS context |
| `npm run db:verify` | Verify least-privilege runtime DB role (`schoolos_app`, no `BYPASSRLS` / `SUPERUSER`) |
| `npm run prod:preflight` | Verify `SESSION_SECRET`, live OIDC Discovery/JWKS, DB role privileges, and migrations `0001`–`0005` |
| `bash scripts/test-postgres-security.sh` | Run disposable-DB RLS & append-only SQL assertions (`DATABASE_URL` required) |

Automated CI workflows in `.github/workflows/p0-security.yml` and `.github/workflows/postgres-foundation.yml` enforce unit tests, TypeScript checks, Vite builds, PostgreSQL migration ordering, role privilege checks, and cross-tenant RLS isolation tests.

---

## Documentation Index

- **[Terms of Reference (`docs/ToR.md`)](docs/ToR.md)** — Institutional mandate, Kenyan ERP competitive gap benchmark, phased delivery scope, governance roles, statutory safeguards, and release gates.
- **[Product Requirements Document (`docs/PRD.md`)](docs/PRD.md)** — Updated v1.2 functional, architectural, privacy, and acceptance specification (building on `SCHOOL-ARCH-PRD-001` v1.0/v1.1).
- **[Decision Register (`docs/implementation/decision-register.md`)](docs/implementation/decision-register.md)** — Product Owner-approved decisions `D-1`–`D-8` and open external validation register.
- **[P0 Controlled Implementation (`docs/implementation/p0-controlled-implementation.md`)](docs/implementation/p0-controlled-implementation.md)** — Security boundary and PostgreSQL foundation summary.
- **[ROCS Gates (`docs/implementation/rocs-gates.md`)](docs/implementation/rocs-gates.md)** — Release-blocking software & operational verification checklist.
- **[Database Foundation (`packages/database/README.md`)](packages/database/README.md)** — Migration contract, RLS trust boundary, and `withTenantTransaction` contract.
