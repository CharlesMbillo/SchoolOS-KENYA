# SchoolOS Kenya — Exeat Management Entity Relationship Model (ERM)

**Document ID:** `SCHOOLOS-EXEAT-ERM-001`  
**Version:** 0.1.0 (Draft — Aligned to PostgreSQL 18 `0001`–`0005` Foundations)  
**Target Schema:** `exeat` (bounded module schema, separate from `platform`, `finance`, `payments`, `attendance`)

---

## 1. Conceptual Entity Relationship Diagram

```text
platform.tenants (id)
  │
  ├──< exeat.exeat_policies (tenant_id, id) [UNIQUE(tenant_id, category, policy_version)]
  │
  ├──< exeat.exeat_requests (tenant_id, id)
  │       │   (authorization_status, movement_status, request_version,
  │       │    expected_departure_at, expected_return_at, is_emergency)
  │       │
  │       ├── 0..1  exeat.exeat_sensitive_reasons (tenant_id, exeat_request_id)
  │       │         [CHILD_SENSITIVE medical / welfare details — restricted access]
  │       │
  │       ├── 1..*  exeat.exeat_approval_steps (tenant_id, exeat_request_id, step_order, request_version)
  │       │         [Approver != Requester; distinct approvers across multi-stage routes]
  │       │
  │       ├── 0..*  exeat.exeat_guardian_acknowledgements (tenant_id, exeat_request_id, request_version)
  │       │         [Authenticated guardian confirmation tied to exact request_version]
  │       │
  │       ├── 0..*  exeat.exeat_gate_passes (tenant_id, exeat_request_id, request_version)
  │       │         [SHA-256 token_hash only; opaque pass_reference; single-use REDEEMED]
  │       │
  │       ├── 0..*  exeat.exeat_movement_events (tenant_id, exeat_request_id)  [APPEND-ONLY]
  │       │         [STUDENT_CHECKED_OUT (max 1 active), STUDENT_RETURNED, RETURN_CORRECTION]
  │       │
  │       ├── 0..*  exeat.exeat_notifications (tenant_id, exeat_request_id)
  │       │         [Intent + delivery_status/provider_message_ref; ZERO PII/medical reasons]
  │       │
  │       └── 0..*  exeat.exeat_overdue_escalations (tenant_id, exeat_request_id)
  │                 [OPEN -> ACKNOWLEDGED -> ESCALATED -> RESOLVED]
  │
  └──< exeat.boarding_accountability_projections (tenant_id, learner_ref)
            [M4 Boarding / Attendance read-model reconciled via movement events]
```

---

## 2. Entity Catalogue & Tenant Ownership Rules

Every table in schema `exeat` obeys the SchoolOS M0 database conventions defined in `packages/database/migrations/0001_platform_tenant_security.sql`:
- `tenant_id uuid NOT NULL REFERENCES platform.tenants(id)`
- `UNIQUE (tenant_id, id)` on every entity so child tables reference parent entities via **composite tenant-scoped foreign keys** (`FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)`).
- `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` with fail-closed policy `tenant_id = platform.current_tenant_id()`.
- Append-only trigger `platform.reject_append_only_mutation()` (`SQLSTATE '55000'`) on immutable event tables (`exeat.exeat_movement_events`).

### 2.1 `exeat.exeat_policies`
School-configurable movement & safeguarding policies per category (`MEDICAL`, `WEEKEND_HOME_VISIT`, `OFFICIAL_ASSIGNMENT`, `EMERGENCY`).
- **Key Columns:** `id`, `tenant_id`, `school_ref`, `category`, `policy_version`, `approval_route` (ordered JSON array of required role codes), `require_distinct_approvers` (`boolean`), `guardian_confirmation_required` (`boolean`), `collector_verification_required` (`boolean`), `pass_validity_minutes` (`integer`), `overdue_grace_minutes` (`integer`), `is_active` (`boolean`).
- **Uniqueness:** `UNIQUE (tenant_id, school_ref, category, policy_version)` + partial unique index allowing only one active version per `(tenant_id, school_ref, category)`.

### 2.2 `exeat.exeat_requests`
Core authorization & movement aggregate root.
- **Key Columns:**
  - Identity & Refs: `id`, `tenant_id`, `school_ref`, `learner_ref`, `boarding_allocation_ref` (nullable reference only—never mutates prototype `BoardingAllocation`), `requester_user_ref`, `policy_id`, `policy_version`.
  - Versioning & Material Schedule: `request_version` (`integer >= 1`), `category`, `reference_code` (human-friendly e.g. `EX-2026-000124`, `UNIQUE (tenant_id, reference_code)`), `destination_summary` (non-sensitive operational label), `expected_departure_at`, `departure_window_end_at`, `expected_return_at`.
  - Collector Policy Snapshot: `collector_verification_required`, `authorized_collector_name`, `authorized_collector_relationship`, `authorized_collector_id_last4`.
  - Separate State Machines:
    - `authorization_status`: `'DRAFT' | 'SUBMITTED' | 'PENDING_APPROVAL' | 'PENDING_GUARDIAN_CONFIRMATION' | 'APPROVED' | 'EMERGENCY_AUTHORIZED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'REVOKED_BEFORE_DEPARTURE'`
    - `movement_status`: `'NOT_DEPARTED' | 'CHECKED_OUT' | 'RETURNED'`
  - Emergency Break-Glass Fields: `is_emergency`, `emergency_officer_ref`, `emergency_authorized_at`, `emergency_review_status` (`'NOT_APPLICABLE' | 'PENDING_REVIEW' | 'REVIEWED'`), `emergency_reviewed_by_ref`, `emergency_reviewed_at`.
  - Timestamps: `checked_out_at`, `returned_at`, `revoked_at`, `created_at`, `updated_at`.
- **Invariants:**
  - `expected_return_at > expected_departure_at`
  - `departure_window_end_at >= expected_departure_at`
  - `(movement_status = 'NOT_DEPARTED' AND checked_out_at IS NULL AND returned_at IS NULL) OR (movement_status = 'CHECKED_OUT' AND checked_out_at IS NOT NULL AND returned_at IS NULL) OR (movement_status = 'RETURNED' AND checked_out_at IS NOT NULL AND returned_at IS NOT NULL AND returned_at >= checked_out_at)`
  - `authorization_status` must be `'APPROVED'` or `'EMERGENCY_AUTHORIZED'` whenever `movement_status IN ('CHECKED_OUT', 'RETURNED')`.

### 2.3 `exeat.exeat_sensitive_reasons`
Strict data-minimization table storing medical, pastoral, or safeguarding notes separately from operational requests.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `sensitivity_class` (`'CHILD_SENSITIVE'`), `reason_summary_restricted`, `clinical_or_welfare_ref`, `recorded_by_ref`, `retention_until`, `created_at`.
- **FK:** `FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)`.
- **Security Rule:** Gate Officers and Notification workers have **zero SELECT grant** on this table.

### 2.4 `exeat.exeat_approval_steps`
Ordered approval tasks bound to a specific `request_version`.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `request_version`, `step_order`, `required_role_code`, `requester_user_ref`, `approver_user_ref`, `decision` (`'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED' | 'SKIPPED'`), `decision_note`, `decided_at`.
- **Self-Approval Prevention:** `CHECK (approver_user_ref IS NULL OR approver_user_ref IS DISTINCT FROM requester_user_ref)`.
- **FK:** `FOREIGN KEY (tenant_id, exeat_request_id) REFERENCES exeat.exeat_requests(tenant_id, id)`.

### 2.5 `exeat.exeat_guardian_acknowledgements`
Authenticated guardian decision records strictly separated from SMS delivery logs.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `request_version`, `guardian_ref`, `custody_authority_status` (`'VERIFIED'`), `idp_issuer`, `idp_subject`, `auth_session_ref`, `decision` (`'CONFIRMED' | 'DECLINED'`), `collector_confirmed` (`boolean`), `acknowledged_at`.
- **Uniqueness:** `UNIQUE (tenant_id, exeat_request_id, request_version, guardian_ref)` preventing duplicate conflicting guardian records for the same version.

### 2.6 `exeat.exeat_gate_passes`
Cryptographic single-use gate pass tokens.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `request_version`, `pass_reference` (e.g. `PASS-EX-2026-000124-V1`), `token_hash` (64-char SHA-256 hex), `status` (`'ACTIVE' | 'REDEEMED' | 'REVOKED' | 'EXPIRED' | 'SUPERSEDED'`), `valid_from`, `valid_until`, `issued_by_ref`, `redeemed_at`, `redeemed_by_ref`, `revoked_at`, `revoked_by_ref`.
- **Uniqueness:** `UNIQUE (token_hash)` globally + partial unique index `UNIQUE (tenant_id, exeat_request_id) WHERE status = 'ACTIVE'` so only one active pass exists per request at any instant.

### 2.7 `exeat.exeat_movement_events` (Append-Only)
Immutable ledger of physical gate exits, returns, and dual-controlled compensating corrections.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `learner_ref`, `gate_pass_id` (nullable only for authorized outage paper reconciliation), `event_type` (`'STUDENT_CHECKED_OUT' | 'STUDENT_RETURNED' | 'RETURN_CORRECTION' | 'OUTAGE_CHECKOUT_RECONCILED'`), `capture_mode` (`'QR_GATE' | 'MANUAL_PASS_REF' | 'DUAL_CONTROL_CORRECTION' | 'OUTAGE_PAPER_RECONCILIATION'`), `idempotency_key`, `recorded_by_ref`, `secondary_authorizer_ref`, `collector_verified`, `collector_verification_note`, `supersedes_event_id` (nullable self-FK `(tenant_id, supersedes_event_id)` for corrections), `evidence_ref`, `occurred_at`.
- **Constraints:**
  - `UNIQUE (tenant_id, idempotency_key)` for idempotent gate retries.
  - Partial unique index `UNIQUE (tenant_id, exeat_request_id) WHERE event_type IN ('STUDENT_CHECKED_OUT', 'OUTAGE_CHECKOUT_RECONCILED')` guaranteeing at most one checkout per exeat request at the database level!
  - `BEFORE UPDATE OR DELETE` trigger invoking `platform.reject_append_only_mutation()` (`SQLSTATE '55000'`).

### 2.8 `exeat.exeat_notifications`
Separate record of outbound notification requests and provider delivery receipts—never treated as guardian approval.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `request_version`, `recipient_guardian_ref`, `channel` (`'SMS' | 'WHATSAPP' | 'EMAIL'`), `purpose_code` (`'TRANSPORT_SAFETY' | 'BOARDING_EXEAT'`), `consent_verified` (`boolean`), `delivery_status` (`'QUEUED' | 'SENT' | 'DELIVERED' | 'SUPPRESSED_NO_CONSENT' | 'FAILED'`), `provider_message_ref`, `delivery_receipt_at`, `failure_code`, `payload_sanitized` (`boolean CHECK (payload_sanitized = true)`), `created_at`, `updated_at`.

### 2.9 `exeat.exeat_overdue_escalations`
Tracks unreturned checked-out learners past `expected_return_at`.
- **Key Columns:** `id`, `tenant_id`, `exeat_request_id`, `assigned_officer_ref`, `escalation_level` (`integer >= 1`), `status` (`'OPEN' | 'ACKNOWLEDGED' | 'ESCALATED' | 'RESOLVED'`), `detected_at`, `acknowledged_at`, `acknowledged_by_ref`, `resolved_at`, `resolved_by_ref`, `resolution_note`.
- **Uniqueness:** Partial unique index `UNIQUE (tenant_id, exeat_request_id) WHERE status <> 'RESOLVED'`.

### 2.10 `exeat.boarding_accountability_projections`
M4 operational read-model updated transactionally by Exeat movement events.
- **Key Columns:** `tenant_id`, `learner_ref` (PK `(tenant_id, learner_ref)`), `school_ref`, `dormitory_ref`, `accountability_status` (`'RESIDENT' | 'ON_APPROVED_EXEAT' | 'CHECKED_OUT' | 'EMERGENCY_OUT'`), `active_exeat_request_id`, `checked_out_at`, `expected_return_at`, `last_event_id`, `updated_at`.

### 2.11 Calculated Overdue View (`exeat.v_exeat_accountability`)
Exposes `is_overdue` dynamically without mutating `movement_status`:
```sql
(r.movement_status = 'CHECKED_OUT' AND r.returned_at IS NULL AND now() > r.expected_return_at) AS is_overdue
```

---

## 3. Deferred Cross-Module Foreign Keys (M2 / M4 / M5)

Until M2 (`users`), M4 (`dormitories` / `boarding_allocations`), and M5 (`schools`, `learners`, `guardians`) tables are promoted in PostgreSQL migrations, `school_ref`, `learner_ref`, `guardian_ref`, and `*_user_ref` columns are typed `uuid NOT NULL` (or nullable where optional) and documented with deferred `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY (tenant_id, ...)` migration hooks.
