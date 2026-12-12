import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ExeatInvariantError,
  applyMaterialScheduleEdit,
  approveExeatStep,
  confirmByAuthenticatedGuardian,
  hashGatePassToken,
  isExeatOverdue,
  issueOpaqueQrToken,
  redeemGatePassCheckout,
  sanitizeOutboxOrNotificationPayload,
  type ExeatRequestState,
} from './exeat-domain-reference.ts';

function createBaseRequest(): { state: ExeatRequestState; rawToken: string } {
  const { rawToken, tokenHash } = issueOpaqueQrToken();
  const state: ExeatRequestState = {
    id: 'exeat-001',
    tenantId: 'tenant-a',
    learnerId: 'learner-001',
    requesterUserId: 'teacher-1',
    category: 'WEEKEND_HOME_VISIT',
    requestVersion: 1,
    authorizationStatus: 'PENDING_APPROVAL',
    movementStatus: 'NOT_DEPARTED',
    expectedDepartureAt: '2026-12-12T14:00:00+03:00',
    departureWindowEndAt: '2026-12-12T18:00:00+03:00',
    expectedReturnAt: '2026-12-13T17:00:00+03:00',
    guardianConfirmationRequired: true,
    guardianConfirmedVersion: null,
    collectorVerificationRequired: true,
    approvalSteps: [
      {
        stepOrder: 1,
        requiredRole: 'BOARDING_MASTER',
        requestVersion: 1,
        decision: 'PENDING',
        approverUserId: null,
      },
      {
        stepOrder: 2,
        requiredRole: 'DEPUTY_PRINCIPAL',
        requestVersion: 1,
        decision: 'PENDING',
        approverUserId: null,
      },
    ],
    gatePasses: [
      {
        passReference: 'PASS-EX-2026-000124-V1',
        tokenHash,
        requestVersion: 1,
        status: 'ACTIVE',
        validFrom: '2026-12-12T12:00:00+03:00',
        validUntil: '2026-12-12T19:00:00+03:00',
      },
    ],
    movementEvents: [],
    notifications: [
      {
        channel: 'SMS',
        deliveryStatus: 'DELIVERED',
        payloadText: 'An exeat request requires your confirmation in the Guardian Portal.',
      },
    ],
  };
  return { state, rawToken };
}

test('self-approval and single-person multi-stage approval are prohibited', () => {
  const { state } = createBaseRequest();

  assert.throws(
    () =>
      approveExeatStep(state, {
        stepOrder: 1,
        actorUserId: 'teacher-1',
        actorRole: 'BOARDING_MASTER',
        expectedRequestVersion: 1,
        requireDistinctApprovers: true,
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'SELF_APPROVAL_FORBIDDEN'
  );

  const step1Done = approveExeatStep(state, {
    stepOrder: 1,
    actorUserId: 'matron-1',
    actorRole: 'BOARDING_MASTER',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });

  assert.throws(
    () =>
      approveExeatStep(step1Done, {
        stepOrder: 2,
        actorUserId: 'matron-1',
        actorRole: 'DEPUTY_PRINCIPAL',
        expectedRequestVersion: 1,
        requireDistinctApprovers: true,
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'DUPLICATE_STAGE_APPROVER'
  );
});

test('delivered SMS notification never satisfies guardian acknowledgment', () => {
  const { state, rawToken } = createBaseRequest();
  const s1 = approveExeatStep(state, {
    stepOrder: 1,
    actorUserId: 'matron-1',
    actorRole: 'BOARDING_MASTER',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });
  const s2 = approveExeatStep(s1, {
    stepOrder: 2,
    actorUserId: 'deputy-1',
    actorRole: 'DEPUTY_PRINCIPAL',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });

  // Even though SMS deliveryStatus is DELIVERED, authorizationStatus must wait at PENDING_GUARDIAN_CONFIRMATION
  assert.equal(s2.authorizationStatus, 'PENDING_GUARDIAN_CONFIRMATION');

  // Gate checkout fails closed before guardian authenticates and confirms
  assert.throws(
    () =>
      redeemGatePassCheckout(s2, {
        rawToken,
        confirmedLearnerId: 'learner-001',
        collectorVerified: true,
        idempotencyKey: 'idem-early-1',
        gateOfficerId: 'gate-1',
        nowIso: '2026-12-12T14:30:00+03:00',
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'AUTHORIZATION_INCOMPLETE'
  );
});

test('material schedule edit increments version, supersedes approvals & passes, and rejects stale guardian confirmation', () => {
  const { state } = createBaseRequest();
  const s1 = approveExeatStep(state, {
    stepOrder: 1,
    actorUserId: 'matron-1',
    actorRole: 'BOARDING_MASTER',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });
  const s2 = approveExeatStep(s1, {
    stepOrder: 2,
    actorUserId: 'deputy-1',
    actorRole: 'DEPUTY_PRINCIPAL',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });

  const edited = applyMaterialScheduleEdit(s2, {
    expectedReturnAt: '2026-12-14T08:00:00+03:00',
    policyRoute: ['BOARDING_MASTER', 'DEPUTY_PRINCIPAL'],
  });

  assert.equal(edited.requestVersion, 2);
  assert.equal(edited.authorizationStatus, 'PENDING_APPROVAL');
  assert.equal(edited.gatePasses[0].status, 'SUPERSEDED');

  assert.throws(
    () =>
      confirmByAuthenticatedGuardian(
        { ...edited, authorizationStatus: 'PENDING_GUARDIAN_CONFIRMATION' },
        {
          expectedRequestVersion: 1,
          guardianAuthorityStatus: 'VERIFIED',
          decision: 'CONFIRMED',
        }
      ),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'VERSION_CONFLICT'
  );
});

test('gate pass checkout is atomic, single-use, idempotent, blocks student-ID-only scans, and preserves CHECKED_OUT when overdue', () => {
  const { state, rawToken } = createBaseRequest();
  const s1 = approveExeatStep(state, {
    stepOrder: 1,
    actorUserId: 'matron-1',
    actorRole: 'BOARDING_MASTER',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });
  const s2 = approveExeatStep(s1, {
    stepOrder: 2,
    actorUserId: 'deputy-1',
    actorRole: 'DEPUTY_PRINCIPAL',
    expectedRequestVersion: 1,
    requireDistinctApprovers: true,
  });
  const approved = confirmByAuthenticatedGuardian(s2, {
    expectedRequestVersion: 1,
    guardianAuthorityStatus: 'VERIFIED',
    decision: 'CONFIRMED',
  });

  // Student ID scan alone cannot authorize departure
  assert.throws(
    () =>
      redeemGatePassCheckout(approved, {
        rawToken: null,
        studentIdScanOnly: true,
        confirmedLearnerId: 'learner-001',
        collectorVerified: true,
        idempotencyKey: 'idem-scan-only',
        gateOfficerId: 'gate-1',
        nowIso: '2026-12-12T14:30:00+03:00',
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'GATE_AUTHORIZATION_REQUIRED'
  );

  // First valid checkout redeems pass and transitions movementStatus -> CHECKED_OUT
  const firstCheckout = redeemGatePassCheckout(approved, {
    rawToken,
    confirmedLearnerId: 'learner-001',
    collectorVerified: true,
    idempotencyKey: 'idem-gate-1',
    gateOfficerId: 'gate-1',
    nowIso: '2026-12-12T14:30:00+03:00',
  });
  assert.equal(firstCheckout.idempotentReplay, false);
  assert.equal(firstCheckout.request.movementStatus, 'CHECKED_OUT');
  assert.equal(firstCheckout.request.gatePasses[0].status, 'REDEEMED');
  assert.notEqual(firstCheckout.request.gatePasses[0].tokenHash, rawToken);
  assert.equal(firstCheckout.request.gatePasses[0].tokenHash, hashGatePassToken(rawToken));

  // Idempotent retry succeeds safely without creating duplicate checkout event
  const replay = redeemGatePassCheckout(firstCheckout.request, {
    rawToken,
    confirmedLearnerId: 'learner-001',
    collectorVerified: true,
    idempotencyKey: 'idem-gate-1',
    gateOfficerId: 'gate-1',
    nowIso: '2026-12-12T14:30:05+03:00',
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.request.movementEvents.length, 1);

  // New checkout attempt with a different idempotencyKey fails
  assert.throws(
    () =>
      redeemGatePassCheckout(firstCheckout.request, {
        rawToken,
        confirmedLearnerId: 'learner-001',
        collectorVerified: true,
        idempotencyKey: 'idem-gate-duplicate',
        gateOfficerId: 'gate-1',
        nowIso: '2026-12-12T14:35:00+03:00',
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'ALREADY_CHECKED_OUT'
  );

  // Overdue is calculated dynamically and preserves CHECKED_OUT movementStatus
  assert.equal(isExeatOverdue(firstCheckout.request, '2026-12-13T17:01:00+03:00'), true);
  assert.equal(firstCheckout.request.movementStatus, 'CHECKED_OUT');
});

test('notification/outbox payloads forbid medical details and learner PII, and draft migration 0006 includes RLS + append-only + hashed QR guards', () => {
  assert.throws(
    () =>
      sanitizeOutboxOrNotificationPayload({
        eventType: 'EXEAT_APPROVED',
        medical: 'Asthma follow-up',
      }),
    (err: unknown) => err instanceof ExeatInvariantError && err.code === 'SENSITIVE_PAYLOAD_LEAK'
  );

  const sql = readFileSync(new URL('../drafts/0006_exeat_management.sql', import.meta.url), 'utf8');
  assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /platform\.reject_append_only_mutation\(\)/);
  assert.match(sql, /token_hash char\(64\) NOT NULL/);
  assert.match(sql, /exeat_movement_one_checkout_idx/);
  assert.match(sql, /approver_user_ref IS DISTINCT FROM requester_user_ref/);
  assert.match(sql, /CREATE OR REPLACE VIEW exeat\.v_exeat_accountability/);
});
