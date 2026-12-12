# SchoolOS Kenya — Exeat Management GitHub-Ready Implementation Backlog & M0–M10 Crosswalk

**Document ID:** `SCHOOLOS-EXEAT-ISSUES-001`  
**Sequencing Rule:** Issues are derived strictly from the validated specification (`SCHOOLOS-EXEAT-SPEC-001`), ERM (`SCHOOLOS-EXEAT-ERM-001`), API contracts (`SCHOOLOS-EXEAT-API-001`), and draft migration (`0006_exeat_management.sql`).  
**Pre-Merge Gate:** Do **not** close implementation issues or promote draft migration `0006` to production until open policy/IdP gates (`EV-IDP-GUARDIAN`, `POL-CUSTODY-001`, `POL-EMERGENCY-001`, `ADR-013` verification) are signed off.

---

## M0–M10 Sequencing Overview

| Sequence | Work Package | Programme Alignment | Priority | Blocking Dependencies |
|---|---|---|---|---|
| 1 | Boarding and exeat policy foundations | **M2, M5** | P0 | M2 role expansion (`DEPUTY_PRINCIPAL`, `BOARDING_MASTER`, `GATE_OFFICER`), M5 learner/guardian composite FKs |
| 2 | Exeat request and approval | **M6** | P0 | Sequence 1 |
| 3 | Gate checkout/check-in and movement events | **M4, M6** | P0 | Sequence 1, 2; ADR-013 verification |
| 4 | Boarding accountability projection | **M4** | P0 | Sequence 3 |
| 5 | Guardian acknowledgment and notifications | **M9** | P0 / P1 | Guardian IdP selection (`EV-IDP-GUARDIAN`), M9 consent & delivery webhooks |
| 6 | Overdue monitoring and escalation | **M4, M10** | P1 | Sequence 3, 4 |
| 7 | Reports and operational dashboard | **M6, M10** | P1 | Sequence 3, 4, 6 |

---

## Issue 1: `[EXEAT-01][P0][M2, M5]` Policy Foundations, Role Capabilities & Draft Migration Verification
- **Module Path:** `Student Welfare → Boarding Management → Exeat Management`
- **Scope:**
  - Verify M2 role/capability support for `DEPUTY_PRINCIPAL`, `BOARDING_MASTER`, `GATE_OFFICER`, and restricted `SCHOOL_NURSE`.
  - Bind deferred composite foreign keys (`school_ref`, `learner_ref`, `guardian_ref`) to canonical M5 tables and promote verified `0006_exeat_management.sql` from `drafts/` to `migrations/`.
  - Implement school-level versioned `exeat_policies` CRUD (`GET /api/v1/exeat/policies`, `PUT /api/v1/exeat/policies/:category`).
- **Acceptance Criteria:**
  - [ ] Changing policy creates `policy_version + 1` without mutating existing in-flight or historical requests.
  - [ ] PostgreSQL 18 `FORCE ROW LEVEL SECURITY` and `schoolos_app` (`NOBYPASSRLS`) checks pass in CI for all 10 `exeat.*` tables.
  - [ ] Cross-tenant policy reads/writes return zero rows / `insufficient_privilege` at DB layer and `403`/`404` at API layer.
  - [ ] Prototype `BoardingAllocation` (`/api/v1/campus-life/boarding/:id/exeat`) remains untouched and decoupled.

---

## Issue 2: `[EXEAT-02][P0][M6]` Exeat Request Lifecycle, Versioned Approvals & Safeguarding Controls
- **Scope:**
  - Implement `POST /api/v1/exeat/requests`, `PATCH /api/v1/exeat/requests/:id`, `POST .../steps/:stepId/decision`, `POST .../revoke`, `POST .../cancel`, and `exeat_sensitive_reasons` access isolation.
  - Enforce separate `authorization_status` and `movement_status` state machines.
- **Acceptance Criteria:**
  - [ ] Requester cannot approve their own request (`403 SELF_APPROVAL_FORBIDDEN` + DB check constraint).
  - [ ] When `require_distinct_approvers = true`, one person cannot approve all multi-stage steps (`403 DUPLICATE_STAGE_APPROVER`).
  - [ ] Editing `expectedDepartureAt`, `expectedReturnAt`, `category`, or `destinationSummary` increments `request_version`, marks prior steps `SUPERSEDED`, revokes active passes, and restarts approvals.
  - [ ] Revoking an `APPROVED` exeat prior to departure sets `REVOKED_BEFORE_DEPARTURE` and immediately invalidates its gate pass; revoking after checkout fails (`409`).
  - [ ] Clinical/medical reasons in `exeat_sensitive_reasons` are unreadable by `GATE_OFFICER` and stripped from non-welfare payloads.

---

## Issue 3: `[EXEAT-03][P0][M4, M6]` Atomic Gate Officer Console, Hashed QR Passes & Outage Paper-Register Procedure
- **Scope:**
  - Implement single-use SHA-256 hashed gate pass issuance (`exeat_gate_passes`) and minimal Gate Officer Console (`POST /api/v1/exeat/gate/verify`, `/checkout`, `/checkin`).
  - Implement separately authorized Emergency Break-Glass (`POST /api/v1/exeat/emergency-release`, `/review`), dual-control Return Correction (`POST .../return-correction`), and Outage Paper-Register reconciliation (`POST /api/v1/exeat/outage-reconciliation`).
- **Acceptance Criteria:**
  - [ ] QR code payload contains only an opaque pass token (zero student names, admission numbers, medical details, or PII).
  - [ ] Student ID scan alone never authorizes checkout (`403 GATE_AUTHORIZATION_REQUIRED`).
  - [ ] Concurrent or repeated `checkout` calls with the same `Idempotency-Key` replay cleanly (`IDEMPOTENT_REPLAY`); calls with a new key fail (`409 PASS_ALREADY_REDEEMED` / unique partial index).
  - [ ] `exeat_movement_events` rejects any `UPDATE` or `DELETE` with `SQLSTATE 55000`.
  - [ ] Admins cannot flip `CHECKED_OUT` → `RETURNED` without verified gate check-in or dual-authorized `RETURN_CORRECTION`.
  - [ ] Per **ADR-013** (pending repo verification), zero browser offline cache (`localStorage`/`IndexedDB`) is created for exeat approvals/passes; ordinary gate checkout fails closed offline and follows documented dual-signed emergency paper-register reconciliation.

---

## Issue 4: `[EXEAT-04][P0][M4]` Movement-Event-Driven Boarding Accountability Projection & Attendance Reconciliation
- **Scope:**
  - Consume `exeat_movement_events` / `platform.outbox_events` into `exeat.boarding_accountability_projections` and expose read contract to M4 (`attendance` & dormitory roll call).
- **Acceptance Criteria:**
  - [ ] Learner cannot appear simultaneously `RESIDENT` in dormitory roll call and `CHECKED_OUT` at the gate.
  - [ ] Exeat does **not** emit synthetic `PRESENT` records into `attendance.attendance_events`.
  - [ ] `CHECKED_OUT` → `RETURNED` updates projection back to `RESIDENT` with `last_event_id` provenance.

---

## Issue 5: `[EXEAT-05][P0/P1][M9]` Authenticated Guardian Acknowledgment & Delivery-Evidence Separation
- **External Dependency:** Guardian Identity Provider (`EV-IDP-GUARDIAN`) and Custody Policy (`POL-CUSTODY-001`).
- **Scope:**
  - Implement `POST /api/v1/exeat/requests/:id/guardian-ack` bound to `(exeat_request_id, request_version)`.
  - Implement consent-gated `exeat_notifications` dispatch and provider webhook delivery updates (`QUEUED`, `SENT`, `DELIVERED`, `SUPPRESSED_NO_CONSENT`, `FAILED`).
- **Acceptance Criteria:**
  - [ ] SMS/WhatsApp delivery receipts (`DELIVERED`) never transition `authorization_status` to `APPROVED` or satisfy guardian confirmation.
  - [ ] Only an authenticated guardian with `custody_authority_status = 'VERIFIED'` for the specific `(exeat_request_id, request_version)` can confirm or decline.
  - [ ] Unconsented channels record `SUPPRESSED_NO_CONSENT` without outbound dispatch.
  - [ ] All notification/outbox payloads pass PII & sensitive-reason canary checks (`payload_sanitized = true`).

---

## Issue 6: `[EXEAT-06][P1][M4, M10]` Calculated Overdue Monitoring & Tracked Escalations
- **Scope:**
  - Background/scheduled evaluator inspecting `exeat.v_exeat_accountability` (`movement_status = 'CHECKED_OUT' AND returned_at IS NULL AND now() > expected_return_at`).
  - Escalation lifecycle endpoints (`POST /api/v1/exeat/escalations/:id/acknowledge`, `/resolve`).
- **Acceptance Criteria:**
  - [ ] Overdue flag (`isOverdue: true`) never overwrites `movement_status = 'CHECKED_OUT'`.
  - [ ] Escalation alerts remain open on dashboard until acknowledged and explicitly resolved after verified return or authorized emergency conversion.

---

## Issue 7: `[EXEAT-07][P1][M6, M10]` Exeat Operational Dashboard, Analytics & Audit Reports
- **Scope:**
  - Implement `GET /api/v1/exeat/dashboard` and Student Welfare UI tab showing live counts (`Currently Out`, `Due Back Today`, `Overdue`, `Pending Approvals`, `Pending Guardian Confirmation`), breakdowns by reason category/class/dormitory/campus, average approval time, late-return frequency, repeat late patterns, guardian acknowledgment rate, emergency releases, and outstanding exeats per boarding officer.
- **Acceptance Criteria:**
  - [ ] All metrics derive deterministically from `exeat_requests` and `exeat_movement_events` (zero hardcoded counters).
  - [ ] Medical/sensitive details remain redacted from aggregate exports for unauthorized roles.
  - [ ] Complete ROCS (`R, O, C, S`) verification evidence attached before pilot sign-off.
