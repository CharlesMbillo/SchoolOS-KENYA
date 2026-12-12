import { createHash, randomBytes } from 'node:crypto';

export type ExeatCategory =
  | 'MEDICAL'
  | 'WEEKEND_HOME_VISIT'
  | 'OFFICIAL_ASSIGNMENT'
  | 'EMERGENCY';

export type AuthorizationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'PENDING_GUARDIAN_CONFIRMATION'
  | 'APPROVED'
  | 'EMERGENCY_AUTHORIZED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REVOKED_BEFORE_DEPARTURE';

export type MovementStatus = 'NOT_DEPARTED' | 'CHECKED_OUT' | 'RETURNED';

export type GatePassStatus = 'ACTIVE' | 'REDEEMED' | 'REVOKED' | 'EXPIRED' | 'SUPERSEDED';

export interface ExeatPolicyRule {
  category: ExeatCategory;
  approvalRoute: string[];
  requireDistinctApprovers: boolean;
  guardianConfirmationRequired: boolean;
  collectorVerificationRequired: boolean;
}

export interface ApprovalStepRecord {
  stepOrder: number;
  requiredRole: string;
  requestVersion: number;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED' | 'SKIPPED';
  approverUserId: string | null;
}

export interface GatePassRecord {
  passReference: string;
  tokenHash: string;
  requestVersion: number;
  status: GatePassStatus;
  validFrom: string;
  validUntil: string;
}

export interface MovementEventRecord {
  id: string;
  eventType:
    | 'STUDENT_CHECKED_OUT'
    | 'STUDENT_RETURNED'
    | 'RETURN_CORRECTION'
    | 'OUTAGE_CHECKOUT_RECONCILED';
  idempotencyKey: string;
  recordedBy: string;
  secondaryAuthorizerId?: string;
  supersedesEventId?: string;
  occurredAt: string;
}

export interface ExeatRequestState {
  id: string;
  tenantId: string;
  learnerId: string;
  requesterUserId: string;
  category: ExeatCategory;
  requestVersion: number;
  authorizationStatus: AuthorizationStatus;
  movementStatus: MovementStatus;
  expectedDepartureAt: string;
  departureWindowEndAt: string;
  expectedReturnAt: string;
  guardianConfirmationRequired: boolean;
  guardianConfirmedVersion: number | null;
  collectorVerificationRequired: boolean;
  approvalSteps: ApprovalStepRecord[];
  gatePasses: GatePassRecord[];
  movementEvents: MovementEventRecord[];
  notifications: Array<{
    channel: 'SMS' | 'WHATSAPP' | 'EMAIL';
    deliveryStatus: 'QUEUED' | 'SENT' | 'DELIVERED' | 'SUPPRESSED_NO_CONSENT' | 'FAILED';
    payloadText: string;
  }>;
}

export class ExeatInvariantError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function hashGatePassToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function issueOpaqueQrToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString('base64url');
  return { rawToken, tokenHash: hashGatePassToken(rawToken) };
}

export function isExeatOverdue(request: ExeatRequestState, asOfIso: string): boolean {
  if (request.movementStatus !== 'CHECKED_OUT') {
    return false;
  }
  return Date.parse(asOfIso) > Date.parse(request.expectedReturnAt);
}

export function approveExeatStep(
  request: ExeatRequestState,
  params: {
    stepOrder: number;
    actorUserId: string;
    actorRole: string;
    expectedRequestVersion: number;
    requireDistinctApprovers: boolean;
  }
): ExeatRequestState {
  if (request.authorizationStatus !== 'PENDING_APPROVAL') {
    throw new ExeatInvariantError(
      'INVALID_STATE_TRANSITION',
      `Cannot approve step when authorizationStatus is ${request.authorizationStatus}.`
    );
  }
  if (params.expectedRequestVersion !== request.requestVersion) {
    throw new ExeatInvariantError(
      'VERSION_CONFLICT',
      'Approval references a stale requestVersion.'
    );
  }
  if (params.actorUserId === request.requesterUserId) {
    throw new ExeatInvariantError(
      'SELF_APPROVAL_FORBIDDEN',
      'Requester cannot approve their own exeat request.'
    );
  }

  const activeSteps = request.approvalSteps.filter(
    (s) => s.requestVersion === request.requestVersion
  );
  const targetStep = activeSteps.find((s) => s.stepOrder === params.stepOrder);
  if (!targetStep || targetStep.decision !== 'PENDING') {
    throw new ExeatInvariantError('INVALID_STEP', 'Target step is not pending.');
  }
  if (targetStep.requiredRole !== params.actorRole) {
    throw new ExeatInvariantError('FORBIDDEN_ROLE', 'Actor role does not match step requirement.');
  }

  const priorPending = activeSteps.some(
    (s) => s.stepOrder < params.stepOrder && s.decision === 'PENDING'
  );
  if (priorPending) {
    throw new ExeatInvariantError('OUT_OF_ORDER_STEP', 'Prior approval stage is still pending.');
  }

  if (params.requireDistinctApprovers && activeSteps.length >= 2) {
    const priorApprovers = activeSteps
      .filter((s) => s.decision === 'APPROVED' && s.approverUserId)
      .map((s) => s.approverUserId);
    const remainingPendingAfterThis = activeSteps.filter(
      (s) => s.stepOrder > params.stepOrder && s.decision === 'PENDING'
    ).length;

    if (
      remainingPendingAfterThis === 0 &&
      priorApprovers.length > 0 &&
      priorApprovers.every((id) => id === params.actorUserId)
    ) {
      throw new ExeatInvariantError(
        'DUPLICATE_STAGE_APPROVER',
        'A single user cannot satisfy every required approval stage.'
      );
    }
  }

  const updatedSteps = request.approvalSteps.map((s) =>
    s.requestVersion === request.requestVersion && s.stepOrder === params.stepOrder
      ? { ...s, decision: 'APPROVED' as const, approverUserId: params.actorUserId }
      : s
  );

  const allStaffApproved = updatedSteps
    .filter((s) => s.requestVersion === request.requestVersion)
    .every((s) => s.decision === 'APPROVED');

  let nextAuthStatus: AuthorizationStatus = 'PENDING_APPROVAL';
  if (allStaffApproved) {
    nextAuthStatus = request.guardianConfirmationRequired
      ? 'PENDING_GUARDIAN_CONFIRMATION'
      : 'APPROVED';
  }

  return {
    ...request,
    approvalSteps: updatedSteps,
    authorizationStatus: nextAuthStatus,
  };
}

export function applyMaterialScheduleEdit(
  request: ExeatRequestState,
  updates: {
    expectedDepartureAt?: string;
    expectedReturnAt?: string;
    policyRoute: string[];
  }
): ExeatRequestState {
  if (request.movementStatus !== 'NOT_DEPARTED') {
    throw new ExeatInvariantError(
      'ALREADY_CHECKED_OUT',
      'Cannot modify schedule after physical gate checkout.'
    );
  }
  const nextVersion = request.requestVersion + 1;
  return {
    ...request,
    requestVersion: nextVersion,
    expectedDepartureAt: updates.expectedDepartureAt ?? request.expectedDepartureAt,
    expectedReturnAt: updates.expectedReturnAt ?? request.expectedReturnAt,
    authorizationStatus: 'PENDING_APPROVAL',
    guardianConfirmedVersion: null,
    approvalSteps: [
      ...request.approvalSteps.map((s) =>
        s.decision === 'PENDING' || s.decision === 'APPROVED'
          ? { ...s, decision: 'SUPERSEDED' as const }
          : s
      ),
      ...updates.policyRoute.map((role, index) => ({
        stepOrder: index + 1,
        requiredRole: role,
        requestVersion: nextVersion,
        decision: 'PENDING' as const,
        approverUserId: null,
      })),
    ],
    gatePasses: request.gatePasses.map((p) =>
      p.status === 'ACTIVE' ? { ...p, status: 'SUPERSEDED' as const } : p
    ),
  };
}

export function confirmByAuthenticatedGuardian(
  request: ExeatRequestState,
  params: {
    expectedRequestVersion: number;
    guardianAuthorityStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'REVOKED';
    decision: 'CONFIRMED' | 'DECLINED';
  }
): ExeatRequestState {
  if (params.guardianAuthorityStatus !== 'VERIFIED') {
    throw new ExeatInvariantError(
      'GUARDIAN_NOT_VERIFIED',
      'Guardian custody/authority verification is required.'
    );
  }
  if (params.expectedRequestVersion !== request.requestVersion) {
    throw new ExeatInvariantError(
      'VERSION_CONFLICT',
      'Guardian acknowledgment targets an outdated requestVersion.'
    );
  }
  if (request.authorizationStatus !== 'PENDING_GUARDIAN_CONFIRMATION') {
    throw new ExeatInvariantError(
      'INVALID_STATE_TRANSITION',
      `Cannot acknowledge guardian decision in state ${request.authorizationStatus}.`
    );
  }

  return {
    ...request,
    guardianConfirmedVersion:
      params.decision === 'CONFIRMED' ? request.requestVersion : null,
    authorizationStatus: params.decision === 'CONFIRMED' ? 'APPROVED' : 'REJECTED',
  };
}

export function redeemGatePassCheckout(
  request: ExeatRequestState,
  params: {
    rawToken: string | null;
    studentIdScanOnly?: boolean;
    confirmedLearnerId: string;
    collectorVerified: boolean;
    idempotencyKey: string;
    gateOfficerId: string;
    nowIso: string;
  }
): { request: ExeatRequestState; idempotentReplay: boolean } {
  if (params.studentIdScanOnly || !params.rawToken) {
    throw new ExeatInvariantError(
      'GATE_AUTHORIZATION_REQUIRED',
      'Student ID scan alone cannot authorize departure.'
    );
  }

  const priorIdempotent = request.movementEvents.find(
    (e) =>
      e.eventType === 'STUDENT_CHECKED_OUT' &&
      e.idempotencyKey === params.idempotencyKey
  );
  if (priorIdempotent) {
    return { request, idempotentReplay: true };
  }

  if (request.movementStatus !== 'NOT_DEPARTED') {
    throw new ExeatInvariantError(
      'ALREADY_CHECKED_OUT',
      'Student has already departed on this exeat.'
    );
  }

  if (
    request.authorizationStatus !== 'APPROVED' &&
    request.authorizationStatus !== 'EMERGENCY_AUTHORIZED'
  ) {
    throw new ExeatInvariantError(
      'AUTHORIZATION_INCOMPLETE',
      `Cannot check out with authorizationStatus=${request.authorizationStatus}.`
    );
  }

  const presentedHash = hashGatePassToken(params.rawToken);
  const pass = request.gatePasses.find((p) => p.tokenHash === presentedHash);
  if (!pass) {
    throw new ExeatInvariantError('INVALID_GATE_PASS', 'Gate pass token is unrecognized.');
  }
  if (pass.status === 'REVOKED') {
    throw new ExeatInvariantError('GATE_PASS_REVOKED', 'Gate pass was revoked before departure.');
  }
  if (pass.status === 'REDEEMED') {
    throw new ExeatInvariantError('PASS_ALREADY_REDEEMED', 'Gate pass has already been redeemed.');
  }
  if (pass.status !== 'ACTIVE' || pass.requestVersion !== request.requestVersion) {
    throw new ExeatInvariantError('GATE_PASS_INACTIVE', 'Gate pass is superseded or inactive.');
  }
  if (
    Date.parse(params.nowIso) < Date.parse(pass.validFrom) ||
    Date.parse(params.nowIso) > Date.parse(pass.validUntil)
  ) {
    throw new ExeatInvariantError('GATE_PASS_EXPIRED', 'Gate pass is outside its valid window.');
  }
  if (params.confirmedLearnerId !== request.learnerId) {
    throw new ExeatInvariantError('LEARNER_IDENTITY_MISMATCH', 'Confirmed learner does not match pass.');
  }
  if (request.collectorVerificationRequired && !params.collectorVerified) {
    throw new ExeatInvariantError(
      'COLLECTOR_VERIFICATION_REQUIRED',
      'Authorized collector verification is required before checkout.'
    );
  }

  const nextPasses = request.gatePasses.map((p) =>
    p.tokenHash === presentedHash ? { ...p, status: 'REDEEMED' as const } : p
  );
  const nextEvents: MovementEventRecord[] = [
    ...request.movementEvents,
    {
      id: `evt-${request.movementEvents.length + 1}`,
      eventType: 'STUDENT_CHECKED_OUT',
      idempotencyKey: params.idempotencyKey,
      recordedBy: params.gateOfficerId,
      occurredAt: params.nowIso,
    },
  ];

  return {
    idempotentReplay: false,
    request: {
      ...request,
      movementStatus: 'CHECKED_OUT',
      gatePasses: nextPasses,
      movementEvents: nextEvents,
    },
  };
}

export function sanitizeOutboxOrNotificationPayload(payload: Record<string, unknown>): void {
  const serialized = JSON.stringify(payload).toLowerCase();
  const forbiddenKeys = [
    'medical',
    'diagnosis',
    'clinical',
    'sensitivereason',
    'sensitive_reason',
    'learnername',
    'learner_name',
    'admissionnumber',
    'phone',
  ];
  for (const key of forbiddenKeys) {
    if (serialized.includes(`"${key}"`)) {
      throw new ExeatInvariantError(
        'SENSITIVE_PAYLOAD_LEAK',
        `Notification/outbox payload must not contain ${key}.`
      );
    }
  }
}
