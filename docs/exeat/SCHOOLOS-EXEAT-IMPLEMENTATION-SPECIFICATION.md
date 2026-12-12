# SchoolOS Kenya — Exeat Management Implementation Specification

**Document ID:** `SCHOOLOS-EXEAT-SPEC-001`  
**Version:** 0.1.0 (Draft Implementation Specification — Pending Policy & Schema Dependency Sign-Off)  
**Hierarchy:** `SchoolOS Kenya → Student Welfare → Boarding Management → Exeat Management`  
**Related Documents:**
- `docs/exeat/SCHOOLOS-EXEAT-ENTITY-RELATIONSHIP-MODEL.md`
- `docs/exeat/SCHOOLOS-EXEAT-API-CONTRACTS.md`
- `docs/exeat/SCHOOLOS-EXEAT-GITHUB-ISSUES.md`
- `packages/database/drafts/0006_exeat_management.sql`
- `packages/database/tests/exeat-security-and-transitions.sql`
- `docs/implementation/decision-register.md` (`D-1`–`D-8`)
- `docs/implementation/rocs-gates.md`

---

## 1. Purpose, Boundary & Architectural Position

### 1.1 Product Purpose
Provide a configurable, tenant-aware **student safeguarding, boarding accountability, and controlled movement authorization module** for boarding and day schools. Every ordinary student departure from and return to campus must be explicitly authorized, bound to an immutable request version, confirmed by a verified guardian when required by school policy, verified at the gate via a single-use cryptographic pass, recorded as an append-only movement event, and reconciled against learner boarding presence.

### 1.2 Bounded Module Boundary (Non-Refactoring Principle)
- **New Bounded Module (`exeat` schema & `/api/v1/exeat/*`):** Exeat Management is a dedicated Student Welfare domain module integrated with **M2** (Identity, Tenancy, RBAC), **M4** (Learner Presence & Accountability / Boarding Reconciliation), **M5** (Learner, Guardian & Dormitory Registration), **M6** (Web Portal & Gate Officer Console), **M9** (Consent-Gated Notifications), and **M10** (Operations, Escalation & Audit).
- **Explicit Exclusion:** This module **does not** refactor or extend the prototype `BoardingAllocation` status-flip endpoint (`POST /api/v1/campus-life/boarding/:id/exeat` in `server/app.ts`). The prototype endpoint remains isolated in the prototype store and must never be used as a basis for production gate movement control.
- **No Duplicate Attendance Store:** Exeat does not maintain a competing learner attendance register. Instead, Exeat publishes append-only `exeat_movement_events` and transactional `platform.outbox_events` consumed by M4 (`attendance` & boarding accountability projections) so a learner cannot simultaneously appear `RESIDENT_IN_BOARDING` and `CHECKED_OUT`.

---

## 2. Six Principal Design Requirements (Mandatory Controls)

1. **Separate Authorization and Movement State Machines**
   - `authorization_status` governs whether a request is permitted to leave campus (`DRAFT` → `SUBMITTED` → `PENDING_APPROVAL` → `PENDING_GUARDIAN_CONFIRMATION` → `APPROVED`, plus terminal/exception states `REJECTED`, `CANCELLED`, `EXPIRED`, `REVOKED_BEFORE_DEPARTURE`, `EMERGENCY_AUTHORIZED`).
   - `movement_status` tracks physical campus state (`NOT_DEPARTED` → `CHECKED_OUT` → `RETURNED`).
   - **`OVERDUE` is strictly a calculated condition** (`movement_status = 'CHECKED_OUT' AND returned_at IS NULL AND now() > expected_return_at`), never an overwritten movement status, preserving the invariant that the student remains checked out and unreturned.

2. **Atomic, Idempotent Gate Checkout and QR Redemption**
   - Gate passes (`exeat_gate_passes`) store only a SHA-256 hash (`token_hash`) of a cryptographically random opaque token plus an expiry window.
   - QR payloads contain **zero PII** (no student names, admission numbers, dormitory names, or medical/welfare reasons)—only an opaque pass token and tenant-agnostic lookup hint.
   - A student ID scan alone **never** authorizes departure (`403 GATE_AUTHORIZATION_REQUIRED`).
   - Gate checkout executes inside a transaction-scoped `withTenantTransaction` block using `SELECT ... FOR UPDATE` on `exeat_gate_passes` and `exeat_requests`, enforcing single-use redemption, request-version parity, partial-unique single active checkout per request, and idempotency keys on `exeat_movement_events`.

3. **Authenticated Guardian Acknowledgment & Custody / Collection Rules**
   - Notification, delivery receipt, and guardian confirmation are three strictly separate records:
     1. `exeat_notifications` (dispatch intent & policy check),
     2. Delivery evidence fields on `exeat_notifications` (`delivery_status`, `provider_message_ref`, `delivery_receipt_at`),
     3. `exeat_guardian_acknowledgements` (authenticated guardian confirmation bound to `(exeat_request_id, request_version)`).
   - A delivered SMS/WhatsApp/email message **never** satisfies guardian confirmation.
   - Blanket/general permissions cannot satisfy per-request guardian confirmation.
   - Collection verification (`collector_verification_required`) distinguishes the confirming guardian from the physical person collecting the learner at the gate (`authorized_collector_name_masked`, `collector_relationship`, `collector_verification_method`).

4. **Restricted Handling of Medical and Sensitive Reasons**
   - `exeat_requests` holds only structured category (`MEDICAL`, `WEEKEND_HOME_VISIT`, `OFFICIAL_ASSIGNMENT`, `EMERGENCY`) and non-sensitive operational destination metadata.
   - Sensitive clinical, safeguarding, or welfare details live exclusively in `exeat_sensitive_reasons` (`sensitivity_class = 'CHILD_SENSITIVE'`), accessible only to explicitly authorized welfare/leadership roles (`PRINCIPAL`, `DEPUTY_PRINCIPAL`, `BOARDING_MASTER`, `MEDICAL_MATRON`, `DPO_AUDITOR`).
   - Sensitive details must **never** appear in QR codes, Gate Officer Console payloads, SMS/WhatsApp templates, `platform.outbox_events`, or application logs.

5. **Separately Controlled Emergency Break-Glass Workflow & Outage Procedure (ADR-013)**
   - **Emergency Release:** Allows departure without standard pre-approval chain only when an authorized emergency officer records an explicit emergency reason (`emergency_reason_code` + restricted details), generating an `EMERGENCY_AUTHORIZED` state, mandatory post-event Principal/Deputy Principal review (`review_status = 'PENDING_REVIEW'`), and immediate high-priority `audit_logs` + `outbox_events`.
   - **ADR-013 Alignment & Verification Gate:** Project context references **ADR-013** restricting offline browser data exclusively to attendance capture (`LPAM` roll call). **Repository Verification Status: OPEN / UNVERIFIED**—`ADR-013` was not located in `docs/` during repository audit and its current file path and formal approval status must be verified before implementation.
   - **No Offline Browser Exeat Cache:** Consistent with ADR-013, Exeat **must not** introduce an offline browser cache (`localStorage` / `IndexedDB`) for exeat approvals, gate passes, or gate movement events. Ordinary electronic checkout **must fail closed** during internet or Identity Provider outages.
   - **Controlled Emergency Paper-Register Outage Procedure:** During verified connectivity/IdP outage, gate staff follow a physical dual-signed Emergency Paper Register procedure (requiring designated Senior Officer + Boarding/Gate dual signatures). Upon connectivity restoration, supervised reconciliation records compensating movement events flagged `capture_mode = 'OUTAGE_PAPER_RECONCILIATION'` with paper log reference and dual-actor audit evidence.

6. **Movement-Event-Driven Boarding Projections & Attendance Reconciliation**
   - `exeat_movement_events` is append-only (`BEFORE UPDATE OR DELETE` trigger raising `SQLSTATE '55000'`).
   - Corrections never mutate history; an administrator cannot flip `CHECKED_OUT` directly to `RETURNED`. A checked-out student transitions to `RETURNED` only via a verified gate check-in event or a documented dual-control compensating `RETURN_CORRECTION` event referencing the prior `CHECKED_OUT` event ID.
   - Boarding accountability projection (`exeat_boarding_projections`) and M4 `attendance` reconcile from movement events without injecting synthetic `PRESENT` rows into `attendance.attendance_events`.

---

## 3. Dual State Machines & Transition Rules

### 3.1 Authorization State Machine (`authorization_status`)

| State | Meaning | Mutable? | Notes |
|---|---|---|---|
| `DRAFT` | Prepared by student/staff; not submitted | Yes | Version = 1; no approvals yet |
| `SUBMITTED` | Submitted for workflow evaluation | Yes (edits bump version) | Evaluates `exeat_policies` route |
| `PENDING_APPROVAL` | Awaiting 1+ ordered staff approval stages | Yes (material edit resets & bumps version) | Enforces `requester != approver` & multi-approver rule |
| `PENDING_GUARDIAN_CONFIRMATION` | Staff stages complete; awaiting guardian | Yes (material edit resets & bumps version) | Can also run in parallel if configured, or strictly sequential |
| `APPROVED` | All policy stages & guardian confirmation complete | No direct edits (must bump version/re-approve) | Unlocks Gate Pass issuance (`exeat_gate_passes`) |
| `EMERGENCY_AUTHORIZED` | Break-glass emergency release authorized | Terminal auth; requires post-review | Unlocks single-use emergency Gate Pass; flags `PENDING_REVIEW` |
| `REJECTED` | Explicitly denied by an approver or declined by guardian | Terminal | Reason recorded; no pass may be issued |
| `CANCELLED` | Withdrawn by requester/staff prior to departure | Terminal | Revokes any draft/unredeemed passes |
| `EXPIRED` | Departure window passed before checkout | Terminal | Auto/job-marked once `now() > departure_window_end_at` while `NOT_DEPARTED` |
| `REVOKED_BEFORE_DEPARTURE` | Revoked by authorized leadership after approval | Terminal | Immediately marks active `exeat_gate_passes` as `REVOKED` |

#### Valid Authorization Transitions

| From | Event / Trigger | Guard Conditions | To | Side Effects |
|---|---|---|---|---|
| `DRAFT` | `SUBMIT` | Valid category, window, learner enrolled (`ACTIVE`) | `SUBMITTED` | Snapshot policy `policy_version`; create `exeat_approval_steps` |
| `SUBMITTED` | `ROUTE_FOR_APPROVAL` | At least 1 staff step required | `PENDING_APPROVAL` | Notify Stage 1 approver |
| `PENDING_APPROVAL` | `APPROVE_STEP` (intermediate) | `actor != requester`, distinct from prior approver if policy enforces `require_distinct_approvers`, `step.request_version = req.request_version` | `PENDING_APPROVAL` | Advance `current_step_order` |
| `PENDING_APPROVAL` | `APPROVE_STEP` (final staff step) | All staff steps `APPROVED`; `guardian_confirmation_required = true` | `PENDING_GUARDIAN_CONFIRMATION` | Dispatch notification to guardian (no auto-confirm) |
| `PENDING_APPROVAL` | `APPROVE_STEP` (final staff step) | All staff steps `APPROVED`; `guardian_confirmation_required = false` | `APPROVED` | Issue hashed `exeat_gate_passes` token |
| `PENDING_GUARDIAN_CONFIRMATION` | `GUARDIAN_CONFIRMED` | Verified guardian OIDC/IdP session, linked & `VERIFIED` authority on learner, `request_version` matches | `APPROVED` | Issue hashed `exeat_gate_passes` token |
| `PENDING_GUARDIAN_CONFIRMATION` | `GUARDIAN_DECLINED` | Verified guardian session, `request_version` matches | `REJECTED` | Close request; audit log |
| `SUBMITTED`, `PENDING_APPROVAL`, `PENDING_GUARDIAN_CONFIRMATION` | `REJECT` | Authorized approver != requester | `REJECTED` | Mark remaining pending steps `SKIPPED` |
| `DRAFT`, `SUBMITTED`, `PENDING_APPROVAL`, `PENDING_GUARDIAN_CONFIRMATION`, `APPROVED` | `CANCEL` | `movement_status = 'NOT_DEPARTED'` | `CANCELLED` | Revoke any `ACTIVE` gate passes |
| `APPROVED` | `REVOKE_BEFORE_DEPARTURE` | `movement_status = 'NOT_DEPARTED'`, authorized leadership actor | `REVOKED_BEFORE_DEPARTURE` | Set `exeat_gate_passes.status = 'REVOKED'` |
| `APPROVED`, `PENDING_APPROVAL`, `PENDING_GUARDIAN_CONFIRMATION` | `MATERIAL_TIME_EDIT` | `movement_status = 'NOT_DEPARTED'`; changed `expected_departure_at`, `expected_return_at`, `category`, or `destination_summary` | `SUBMITTED` | Increment `request_version`; mark prior approvals `SUPERSEDED`; revoke active passes |
| `APPROVED`, `PENDING_APPROVAL`, `PENDING_GUARDIAN_CONFIRMATION` | `EXPIRE_WINDOW` | `movement_status = 'NOT_DEPARTED' AND now() > departure_window_end_at` | `EXPIRED` | Mark active passes `EXPIRED` |
| `DRAFT`, `SUBMITTED`, `PENDING_APPROVAL`, `PENDING_GUARDIAN_CONFIRMATION` | `AUTHORIZE_EMERGENCY` | `category = 'EMERGENCY'`, designated emergency officer, documented emergency reason | `EMERGENCY_AUTHORIZED` | Issue short-lived emergency Gate Pass; set `emergency_review_status = 'PENDING_REVIEW'`; audit alert |

### 3.2 Movement State Machine (`movement_status`)

| From | Event / Trigger | Guard Conditions | To | Side Effects |
|---|---|---|---|---|
| `NOT_DEPARTED` | `GATE_CHECKOUT` | `authorization_status IN ('APPROVED', 'EMERGENCY_AUTHORIZED')`, pass `ACTIVE` & unexpired & `request_version` match, learner identity verified, collector verified if required | `CHECKED_OUT` | Redeem pass (`REDEEMED`), append `STUDENT_CHECKED_OUT` event, update projection `ON_EXEAT` |
| `CHECKED_OUT` | `GATE_RETURN` | Verified gate officer check-in (QR scan / gate search + physical verification) | `RETURNED` | Append `STUDENT_RETURNED` event, resolve open overdue escalations, update projection `RESIDENT` |
| `CHECKED_OUT` | `SUPERVISED_RETURN_CORRECTION` | Dual-approved admin/boarding correction (cannot be single admin toggle) with correction justification & evidence | `RETURNED` | Append `RETURN_CORRECTION` event referencing original `CHECKED_OUT` event, audit `CHILD_SENSITIVE` |

### 3.3 Explicit Prohibited Transitions (Rejected with HTTP `409` / `403` / SQL Constraints)

1. **`DRAFT` → `APPROVED` or `CHECKED_OUT`**: Bypassing approval/guardian policy stages is strictly prohibited.
2. **`PENDING_APPROVAL` → `APPROVED` when `guardian_confirmation_required = true`**: Must pass through `PENDING_GUARDIAN_CONFIRMATION` with an authenticated `exeat_guardian_acknowledgements` row.
3. **`APPROVED` (with `movement_status = 'NOT_DEPARTED'`) → `RETURNED`**: Cannot return a student who never checked out.
4. **`REJECTED` / `CANCELLED` / `EXPIRED` / `REVOKED_BEFORE_DEPARTURE` → `CHECKED_OUT`**: Invalid authorization; gate console must fail closed.
5. **`CHECKED_OUT` → `CHECKED_OUT`**: Duplicate checkout rejected; replay with identical `idempotency_key` returns prior `200/201` event safely (`IDEMPOTENT_REPLAY`), whereas a new checkout attempt fails with `409 ALREADY_CHECKED_OUT`.
6. **`RETURNED` → `CHECKED_OUT` or `NOT_DEPARTED`**: Terminal movement state; a new departure requires a new Exeat request.
7. **`CHECKED_OUT` → `RETURNED` via simple admin field update**: Rejected (`403/409`); must create an immutable gate `STUDENT_RETURNED` or dual-controlled `RETURN_CORRECTION` movement event.
8. **Self-approval or single-person multi-stage chain**: `approver_user_id = requester_user_id` is prohibited; in routes requiring `>= 2` staff stages, the same `approver_user_id` cannot approve all stages.
9. **Calculated `OVERDUE` mutating `movement_status`**: `OVERDUE` is exposed via `isOverdue: boolean` and SQL view/projection (`movement_status = 'CHECKED_OUT' AND returned_at IS NULL AND now() > expected_return_at`), never replacing `'CHECKED_OUT'`.

---

## 4. Approval, Safeguarding & Role Matrix

### 4.1 Configurable Policy Routes (Examples, Non-Prescriptive)
Schools configure routes per category inside `exeat.exeat_policies`:
- **Medical:** Class Teacher → Boarding Master → Deputy Principal (optional guardian confirmation; restricted clinical details isolated in `exeat_sensitive_reasons`).
- **Weekend / Home Visit:** Class Teacher → Boarding Master → Deputy Principal + **Mandatory Guardian Confirmation** + Collector Verification toggle.
- **Official Assignment:** Responsible Teacher → Boarding Master → Deputy Principal.
- **Emergency:** Designated Emergency Officer → Principal / Deputy Principal post-event review.

### 4.2 Role Alignment with M2 (`platform.tenant_memberships`)
Existing M2 roles in `0005_identity_memberships.sql` cover `PRINCIPAL`, `SCHOOL_ADMIN`, `TEACHER`, `DPO_AUDITOR`, `PARENT`, etc. Before production migration promotion, **M2 must expand `role_code` (or role capabilities)** to include:
- `DEPUTY_PRINCIPAL`
- `BOARDING_MASTER` (Matron / Patron)
- `GATE_OFFICER`
- `SCHOOL_NURSE` (optional restricted reader for `MEDICAL` sensitive reasons)

*(Note: During draft phase, `exeat_approval_steps.required_role_code` supports configurable role strings verified against M2 session claims/capabilities.)*

---

## 5. Gate Verification Sequence & QR Token Security

1. Gate officer scans QR code (yielding opaque 32-byte URL-safe token `rawToken`) or enters pass reference (`pass_reference`, e.g. `EX-2026-000124`) + verifies student physically.
2. Server hashes `rawToken` with SHA-256 (`token_hash`) and queries `exeat_gate_passes` within `withTenantTransaction`.
3. Server verifies:
   - Pass exists for current tenant, `status = 'ACTIVE'`, `now() BETWEEN valid_from AND valid_until`.
   - Linked `exeat_requests.authorization_status IN ('APPROVED', 'EMERGENCY_AUTHORIZED')`.
   - `exeat_gate_passes.request_version = exeat_requests.request_version`.
   - `exeat_requests.movement_status = 'NOT_DEPARTED'`.
   - Physical learner identity (`confirmedLearnerId`) matches `exeat_requests.learner_ref`.
   - If `collector_verification_required = true`, gate officer submits collector verification details (`collectorName`, `collectorIdLast4` / verification method) matching policy.
4. Server atomically updates `exeat_gate_passes.status = 'REDEEMED'`, inserts immutable `exeat_movement_events` (`STUDENT_CHECKED_OUT`), updates `exeat_requests.movement_status = 'CHECKED_OUT'`, updates `exeat_boarding_projections`, and inserts `platform.audit_logs` + `platform.outbox_events` in the **same PostgreSQL transaction**.

**Prohibited QR Contents:** Student full name, admission number, guardian phone number, medical diagnosis, disciplinary status, or unhashed database primary key must never appear inside the QR code.

---

## 6. Overdue Escalation & Boarding Reconciliation

- **Overdue Calculation:** Derived dynamically whenever `movement_status = 'CHECKED_OUT' AND returned_at IS NULL AND now() > expected_return_at`.
- **Escalation Lifecycle (`exeat_overdue_escalations`):** An overdue exeat opens an escalation record (`OPEN` → `ACKNOWLEDGED` → `ESCALATED` → `RESOLVED`) tracking assigned boarding officer, escalation timestamps, guardian outreach reference, and explicit resolution note. Alerts **must not** auto-dismiss without acknowledgment and resolution.
- **M4 Boarding Accountability Reconciliation:**
  - `exeat_boarding_projections` mirrors each resident boarder's live status (`RESIDENT`, `ON_APPROVED_EXEAT`, `CHECKED_OUT`, `CHECKED_OUT_OVERDUE`, `EMERGENCY_OUT`).
  - M4 attendance roll calls query this projection so boarding masters see checked-out learners as `AUTHORISED_ABSENCE` / `ON_EXEAT` rather than flagging unexplained absence or conflictingly marking them present in dormitory roll call.

---

## 7. Threat Model & Safeguarding Controls

| Threat | Mitigation / Control |
|---|---|
| **Cross-tenant data access (IDOR)** | Composite `(tenant_id, id)` FKs across all `exeat.*` tables; `FORCE ROW LEVEL SECURITY` referencing `platform.current_tenant_id()`; fail-closed when unset. |
| **Gate pass replay / screenshot sharing** | Single-use SHA-256 `token_hash`; atomic `SELECT ... FOR UPDATE` marks pass `REDEEMED`; partial unique index blocks >1 `STUDENT_CHECKED_OUT` event per request; pass invalidated on `REVOKED_BEFORE_DEPARTURE` or `request_version` bump. |
| **SMS delivery spoofed as parent approval** | Guardian confirmation requires verified IdP session in `exeat_guardian_acknowledgements`; `exeat_notifications` delivery status never alters `authorization_status`. |
| **Privilege abuse / self-approval** | DB `CHECK` constraint `approver_user_ref IS DISTINCT FROM requester_user_ref`; multi-stage policy enforces distinct approvers across stages. |
| **Silent post-approval time tampering** | Updating departure/return window bumps `request_version`, marks prior approvals `SUPERSEDED`, revokes active passes, and restarts approval. |
| **Sensitive medical / welfare data leakage** | Isolated in `exeat_sensitive_reasons` (`CHILD_SENSITIVE`); excluded from QR tokens, Gate Console API responses, SMS/WhatsApp templates, outbox payloads, and server logs. |
| **Unreconciled outage departures** | No offline browser cache (ADR-013 alignment); ordinary electronic checkout fails closed; dual-signed emergency paper register reconciled via audited compensating events. |

---

## 8. Open Policy & External Validation Gates (Release-Blocking)

Do **not** promote `packages/database/drafts/0006_exeat_management.sql` into production migrations or declare production readiness until the following gates are formally closed:

1. **Guardian Identity Provider (IdP) Selection (`EV-IDP-GUARDIAN`)**: Selection and integration of verified guardian authentication mechanism for `exeat_guardian_acknowledgements`.
2. **Custody & Authorized Collector Policy (`POL-CUSTODY-001`)**: School-level governance rules on separated/non-custodial guardians, third-party collectors, and emergency contact overrides.
3. **Emergency Break-Glass Governance (`POL-EMERGENCY-001`)**: Designation of emergency release officers, mandatory SLA for Principal/Deputy Principal post-review, and paper-register audit rules.
4. **ADR-013 Verification (`ADR-013`)**: Locate, verify approval status, and cite canonical ADR-013 governing offline attendance capture vs. prohibited offline exeat caches.
5. **M2 / M4 / M5 Core Schema Dependencies**: Confirm target `schools`, `learners`, `guardians`, `dormitories`, and `role_code` tables exist so `*_ref` columns in draft migration `0006` can be upgraded to strict composite `(tenant_id, id)` foreign keys.
6. **ODPC Child-Data DPIA Extension (`LEG-001` / `D-8`)**: Legal & DPO sign-off on retention windows for movement history and restricted medical reasons.
