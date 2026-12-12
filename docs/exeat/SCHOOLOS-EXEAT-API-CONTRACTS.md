# SchoolOS Kenya — Exeat Management API Contracts

**Document ID:** `SCHOOLOS-EXEAT-API-001`  
**Version:** 0.1.0 (Draft)  
**Base Namespace:** `/api/v1/exeat`  
**Auth & Tenancy Rule:** All endpoints require authenticated session (`OIDC` production cookie or opt-in non-prod demo session). `tenantId` is resolved strictly from verified session context (`withTenantTransaction`), never from request headers, query params, or JSON bodies.

---

## 1. Error Envelope & Idempotency Standard

All error responses use the standard SchoolOS error envelope:
```json
{
  "error": {
    "code": "STRING_ENUM_CODE",
    "message": "Human-readable explanation without PII or stack traces",
    "correlationId": "uuid",
    "details": []
  }
}
```

Mutating gate and movement endpoints require an `Idempotency-Key` header (or `idempotencyKey` body field). Replaying an identical request returns the recorded resource (`200 OK` / `201 Created`) with header `X-Idempotent-Replay: true`; conflicting reuse returns `409 IDEMPOTENCY_CONFLICT`.

---

## 2. Policy & Dashboard Endpoints

### `GET /api/v1/exeat/policies`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`, `BOARDING_MASTER`, `TEACHER`, `DPO_AUDITOR`
- **Response (`200 OK`):** Active school-level exeat policies per category (`approvalRoute`, `requireDistinctApprovers`, `guardianConfirmationRequired`, `collectorVerificationRequired`, `passValidityMinutes`, `overdueGraceMinutes`).

### `PUT /api/v1/exeat/policies/:category`
- **Allowed Roles:** `PRINCIPAL`, `SCHOOL_ADMIN`
- **Behavior:** Creates a new versioned `exeat_policies` row (`policy_version + 1`), deactivating the prior active version without mutating historical requests. Emits `audit_logs` (`EXEAT_POLICY_UPDATED`).

### `GET /api/v1/exeat/dashboard`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`, `BOARDING_MASTER`, `TEACHER`, `DPO_AUDITOR`
- **Query:** `?schoolId=uuid&dormitoryId=uuid`
- **Response (`200 OK`):**
  ```json
  {
    "metrics": {
      "currentlyOut": 12,
      "dueBackToday": 8,
      "overdue": 1,
      "pendingApprovals": 5,
      "pendingGuardianConfirmation": 3,
      "emergencyPendingReview": 0
    },
    "overdueEscalations": [],
    "breakdowns": {
      "byCategory": {},
      "byDormitory": {},
      "guardianConfirmationRatePct": 96.4,
      "averageApprovalMinutes": 42
    }
  }
  ```
- **Note:** `currentlyOut` and `overdue` are derived from `movement_status = 'CHECKED_OUT'` and `now() > expected_return_at`. `GATE_OFFICER` does **not** have access to full school analytics or sensitive medical breakdowns.

---

## 3. Request & Approval Lifecycle Endpoints

### `POST /api/v1/exeat/requests`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`, `BOARDING_MASTER`, `TEACHER`, `PARENT` (for linked verified learners only)
- **Request Body:**
  ```json
  {
    "schoolId": "uuid",
    "learnerId": "uuid",
    "category": "WEEKEND_HOME_VISIT",
    "destinationSummary": "Guardian Home — Westlands",
    "expectedDepartureAt": "2026-12-12T14:00:00+03:00",
    "departureWindowEndAt": "2026-12-12T18:00:00+03:00",
    "expectedReturnAt": "2026-12-13T17:00:00+03:00",
    "authorizedCollector": {
      "name": "Jane Doe",
      "relationship": "Mother",
      "idLast4": "4821"
    },
    "sensitiveReasonNote": "Optional restricted medical/welfare note stored only in exeat_sensitive_reasons",
    "submitImmediately": true
  }
  ```
- **Response (`201 Created`):** Created request (`requestVersion: 1`, `authorizationStatus: 'DRAFT' | 'PENDING_APPROVAL'`, `movementStatus: 'NOT_DEPARTED'`). Note: `sensitiveReasonNote` is omitted for callers without `CHILD_SENSITIVE` clinical/welfare read permission.

### `PATCH /api/v1/exeat/requests/:id`
- **Allowed Roles:** Requester (`TEACHER`/`BOARDING_MASTER`/`SCHOOL_ADMIN`/`PARENT` on own learner) while `movementStatus = 'NOT_DEPARTED'`.
- **Material Change Rule:** If `expectedDepartureAt`, `expectedReturnAt`, `departureWindowEndAt`, `destinationSummary`, or `category` changes while `authorizationStatus IN ('PENDING_APPROVAL', 'PENDING_GUARDIAN_CONFIRMATION', 'APPROVED')`:
  1. `request_version` increments (`+1`),
  2. Prior `exeat_approval_steps` and active `exeat_gate_passes` become `SUPERSEDED`,
  3. `authorization_status` resets to `'PENDING_APPROVAL'` (with fresh steps) and notifies approvers/guardian.

### `POST /api/v1/exeat/requests/:id/steps/:stepId/decision`
- **Allowed Roles:** Role matching `step.required_role_code` (or delegated leadership).
- **Body:** `{ "decision": "APPROVED" | "REJECTED", "requestVersion": 1, "note": "string" }`
- **Server Guards:**
  - `403 SELF_APPROVAL_FORBIDDEN`: if `authUser.id === request.requesterUserRef`.
  - `403 DUPLICATE_STAGE_APPROVER`: if `policy.requireDistinctApprovers` and `authUser.id` already approved an earlier step on this `requestVersion`.
  - `409 VERSION_CONFLICT`: if `body.requestVersion !== request.requestVersion`.
  - `409 INVALID_STATE_TRANSITION`: if `request.authorizationStatus !== 'PENDING_APPROVAL'` or step is not the active `step_order`.

### `POST /api/v1/exeat/requests/:id/revoke`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`, `BOARDING_MASTER`
- **Body:** `{ "reason": "string" }`
- **Server Guards:** Rejects (`409 ALREADY_CHECKED_OUT`) if `movementStatus !== 'NOT_DEPARTED'`. Transitions `authorizationStatus` → `REVOKED_BEFORE_DEPARTURE` and revokes active `exeat_gate_passes`.

### `POST /api/v1/exeat/requests/:id/cancel`
- **Allowed Roles:** Requester, `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`
- **Server Guards:** Rejects if `movementStatus !== 'NOT_DEPARTED'`. Transitions `authorizationStatus` → `CANCELLED` and revokes active passes.

---

## 4. Guardian Verification & Notification Endpoints

### `POST /api/v1/exeat/requests/:id/guardian-ack`
- **Allowed Roles:** `PARENT` (authenticated via verified guardian IdP session; `linkedLearnerIds` must include `request.learnerRef` with `authorityStatus === 'VERIFIED'`).
- **Body:**
  ```json
  {
    "requestVersion": 1,
    "decision": "CONFIRMED",
    "collectorConfirmed": true
  }
  ```
- **Server Guards:**
  - `403 GUARDIAN_NOT_VERIFIED`: Guardian custody/authority link is `PENDING_VERIFICATION` or `REVOKED`.
  - `409 VERSION_CONFLICT`: `requestVersion` does not match `request.requestVersion` (blocks stale confirmation after schedule change).
  - `409 INVALID_STATE`: Request is not awaiting guardian confirmation or already terminal.
- **Side Effect:** Writes `exeat_guardian_acknowledgements`. If all required staff steps and guardian confirmation are satisfied, transitions `authorizationStatus` → `APPROVED` and issues an active hashed `exeat_gate_passes` record.

### `GET /api/v1/exeat/requests/:id/notifications`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL`, `SCHOOL_ADMIN`, `BOARDING_MASTER`, `DPO_AUDITOR`
- **Response:** Shows `exeat_notifications` dispatch and delivery receipts (`QUEUED`, `SENT`, `DELIVERED`, `SUPPRESSED_NO_CONSENT`, `FAILED`) completely separated from guardian confirmation state.

---

## 5. Gate Officer Console & Movement Endpoints

> **Deliberately Minimal Surface for `GATE_OFFICER`:** Returns only verification metadata needed at the physical gate—never exposes medical reasons, clinical notes, discipline history, or full school records.

### `POST /api/v1/exeat/gate/verify`
- **Allowed Roles:** `GATE_OFFICER`, `DEPUTY_PRINCIPAL`, `PRINCIPAL`, `BOARDING_MASTER`
- **Body:** `{ "qrToken": "opaque-token" }` OR `{ "passReference": "EX-2026-000124" }`
- **Behavior:** Read-only server verification check returning live authorization status, learner display name + photo ref (when M5 media policy approves), guardian confirmation badge (`VERIFIED` | `NOT_REQUIRED`), expected return timestamp, authorized collector requirement, and pass state (`ACTIVE` | `REDEEMED` | `REVOKED` | `EXPIRED`).
- **Safeguards:** Submitting a raw student admission number / student ID scan alone returns `403 GATE_AUTHORIZATION_REQUIRED` ("Student ID scan alone cannot authorize departure").

### `POST /api/v1/exeat/gate/checkout`
- **Allowed Roles:** `GATE_OFFICER`, `DEPUTY_PRINCIPAL`, `PRINCIPAL`, `BOARDING_MASTER`
- **Headers:** `Idempotency-Key: <uuid>` (required)
- **Body:**
  ```json
  {
    "qrToken": "opaque-token",
    "passReference": "optional-fallback-ref",
    "confirmedLearnerId": "uuid",
    "verificationMethod": "QR",
    "collectorVerified": true,
    "collectorVerificationNote": "Checked national ID ending 4821"
  }
  ```
- **Response (`201 Created` or `200 OK` on idempotent replay):**
  - Appends `STUDENT_CHECKED_OUT` to `exeat_movement_events`, sets `exeat_gate_passes.status = 'REDEEMED'`, sets `exeat_requests.movement_status = 'CHECKED_OUT'`, updates `exeat_boarding_projections`, and publishes `platform.outbox_events`.
- **Error Codes:**
  - `403 GATE_PASS_REVOKED` / `403 GATE_PASS_EXPIRED` / `403 COLLECTOR_VERIFICATION_REQUIRED`
  - `409 PASS_ALREADY_REDEEMED` / `409 ALREADY_CHECKED_OUT` / `409 LEARNER_IDENTITY_MISMATCH`

### `POST /api/v1/exeat/gate/checkin`
- **Allowed Roles:** `GATE_OFFICER`, `DEPUTY_PRINCIPAL`, `PRINCIPAL`, `BOARDING_MASTER`
- **Headers:** `Idempotency-Key: <uuid>` (required)
- **Body:**
  ```json
  {
    "exeatRequestId": "uuid",
    "confirmedLearnerId": "uuid",
    "verificationMethod": "QR"
  }
  ```
- **Response (`201 Created`):** Appends `STUDENT_RETURNED`, transitions `movement_status` → `RETURNED`, resolves open `exeat_overdue_escalations`, reconciles `exeat_boarding_projections` → `RESIDENT`.

---

## 6. Exception Workflows: Emergency Release, Paper Outage Reconciliation & Corrections

### `POST /api/v1/exeat/emergency-release`
- **Allowed Roles:** Designated emergency officer (`PRINCIPAL`, `DEPUTY_PRINCIPAL`, `BOARDING_MASTER` with explicit emergency permission claim)
- **Body:**
  ```json
  {
    "schoolId": "uuid",
    "learnerId": "uuid",
    "emergencyReasonCode": "URGENT_HOSPITAL_TRANSFER",
    "sensitiveMedicalSummary": "Stored only in exeat_sensitive_reasons",
    "expectedReturnAt": "2026-12-13T18:00:00+03:00",
    "escortName": "School Nurse / Matron"
  }
  ```
- **Response (`201 Created`):** Creates `EMERGENCY_AUTHORIZED` request with `emergencyReviewStatus: 'PENDING_REVIEW'`, issues short-lived emergency gate pass, and writes high-priority `audit_logs` + `outbox_events` (redacted of clinical specifics).

### `POST /api/v1/exeat/emergency-release/:id/review`
- **Allowed Roles:** `PRINCIPAL`, `DEPUTY_PRINCIPAL` (`reviewer !== emergencyOfficerRef`)
- **Behavior:** Marks `emergencyReviewStatus = 'REVIEWED'`, appends audit review evidence.

### `POST /api/v1/exeat/outage-reconciliation`
- **Allowed Roles:** `PRINCIPAL` / `DEPUTY_PRINCIPAL` + `GATE_OFFICER` / `BOARDING_MASTER` (requires `secondaryAuthorizerUserId !== authUser.id`)
- **Behavior:** Reconciles physical Emergency Paper-Register entries captured during a verified internet/IdP outage (`captureMode: 'OUTAGE_PAPER_RECONCILIATION'`, `paperRegisterRef`, actual exit/return timestamps).

### `POST /api/v1/exeat/requests/:id/return-correction`
- **Allowed Roles:** `PRINCIPAL` or `DEPUTY_PRINCIPAL` with distinct secondary authorizer (`secondaryAuthorizerUserId !== authUser.id`)
- **Behavior:** Creates a compensating `RETURN_CORRECTION` event referencing the original `STUDENT_CHECKED_OUT` event ID when a return gate scan was missed; single-user status flips remain blocked (`403 DUAL_AUTHORIZATION_REQUIRED`).

---

## 7. Overdue Escalation Endpoints

### `POST /api/v1/exeat/escalations/:id/acknowledge`
- **Allowed Roles:** `BOARDING_MASTER`, `DEPUTY_PRINCIPAL`, `PRINCIPAL`
- **Behavior:** Transitions escalation `OPEN` → `ACKNOWLEDGED`.

### `POST /api/v1/exeat/escalations/:id/resolve`
- **Allowed Roles:** `BOARDING_MASTER`, `DEPUTY_PRINCIPAL`, `PRINCIPAL`
- **Guards:** Cannot resolve unless learner has a recorded `STUDENT_RETURNED` / `RETURN_CORRECTION` movement event OR an authorized emergency escalation conversion with documented resolution note.
