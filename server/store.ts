import crypto from 'node:crypto';
import { resolveSessionSecret } from './security/auth-policy.ts';
import { createSyntheticSeed, sha256Short, type SeedState } from './seed.ts';
import {
  DEFAULT_CBE_RULES_VERSION,
  EXAM_SUBJECTS,
  EXAM_TERM_LABELS,
  EXAM_TITLES,
} from './exam-catalog.ts';
import type {
  AttendanceCode,
  AuditEvent,
  DailyCloseRun,
  Learner,
  PaymentIntent,
  QueueTicket,
  Receipt,
  RefundRequest,
  RoleCode,
  School,
  SocChangeRequest,
  SocIncident,
  SyntheticUser,
  Assessment,
  AssessmentResult,
  LeaveRequest,
  TripEvent,
  MessageDelivery,
  TenantSettings,
  InventoryItem,
  PurchaseRequisition,
  DailyCloseException,
  FeeSchedule,
  VoteheadCategory,
  FeeWriteOffRequest,
  BankAccount,
  PaymentGatewayChannel,
  SupplierAccount,
  SupplierPayment,
  ChartAccount,
  FixedAsset,
  SubjectAttendanceRecord,
  AcademicTransitionBatch,
  DataPrivacyAuditSummary,
  DataPrivacyDecisionRecord,
  DataPrivacyExclusionCheck,
  TermAttendanceDayRecord,
  TimetableDay,
  TimetableSlot,
  HomeworkAssignment,
  CalendarEvent,
  NoticeBoardPost,
  LibraryBook,
  BookLoan,
  BoardingAllocation,
  DisciplineRecord,
  ClubSociety,
  PayrollPayslip,
  PayrollRun,
  ClearanceRecord,
  ExeatCategory,
  ExeatPolicyRule,
  ExeatRequestRecord,
  ExeatOverdueEscalation,
} from './types.ts';

export type ApiErrorCode =
  | 'TENANT_SCOPE_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'DUPLICATE_PROVIDER_EVENT'
  | 'PAYMENT_NOT_CONFIRMED'
  | 'ALLOCATION_EXCEEDS_RECEIPT'
  | 'APPROVAL_REQUIRED'
  | 'CLOSE_HAS_BLOCKING_EXCEPTIONS'
  | 'PERIOD_CLOSED'
  | 'VERSION_CONFLICT';

export class DomainError extends Error {
  status: number;
  code: ApiErrorCode;
  details: unknown[];

  constructor(status: number, code: ApiErrorCode, message: string, details: unknown[] = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function toCents(amountStr: string): number {
  const trimmed = String(amountStr).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new DomainError(400, 'VALIDATION_FAILED', `Invalid decimal money value: ${amountStr}`);
  }
  const [whole, frac = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function fromCents(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export interface SessionPayload {
  userId: string;
  tenantId: string;
  role: RoleCode;
  authSource?: 'DEMO' | 'OIDC';
  iat: number;
  exp: number;
}

const DEVELOPMENT_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  // Resolve lazily because dotenv is loaded by the server entry point at startup.
  return resolveSessionSecret(process.env, DEVELOPMENT_SESSION_SECRET);
}

export function signSessionToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new DomainError(401, 'TENANT_SCOPE_REQUIRED', 'Malformed bearer session token.');
  }
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new DomainError(401, 'TENANT_SCOPE_REQUIRED', 'Invalid session signature.');
  }
  const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
  if (Date.now() > decoded.exp) {
    throw new DomainError(401, 'TENANT_SCOPE_REQUIRED', 'Session token expired.');
  }
  return decoded;
}

const ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  PRINCIPAL: [
    'school.read',
    'school.write',
    'learner.read',
    'learner.write',
    'attendance.read',
    'attendance.review',
    'exam.read',
    'exam.write',
    'finance.read',
    'finance.approve',
    'procurement.read',
    'procurement.approve',
    'hr.read',
    'hr.approve',
    'transport.read',
    'transport.write',
    'comms.read',
    'comms.send',
    'queue.read',
    'queue.serve',
    'ops.read',
    'ops.write',
    'ops.approve',
    'grc.read',
    'audit.read',
    'ai.use',
    'ai.review',
  ],
  SCHOOL_ADMIN: [
    'school.read',
    'school.write',
    'learner.read',
    'learner.write',
    'attendance.read',
    'attendance.review',
    'exam.read',
    'procurement.read',
    'procurement.prepare',
    'hr.read',
    'hr.write',
    'transport.read',
    'transport.write',
    'comms.read',
    'comms.send',
    'queue.read',
    'ops.read',
    'ops.write',
    'grc.read',
    'audit.read',
  ],
  BURSAR: [
    'school.read',
    'learner.read',
    'finance.read',
    'finance.prepare',
    'procurement.read',
    'procurement.prepare',
    'hr.read',
    'hr.write',
    'comms.read',
    'comms.send',
    'queue.read',
    'queue.serve',
    'ops.read',
    'ai.use',
  ],
  FINANCE_APPROVER: [
    'school.read',
    'learner.read',
    'finance.read',
    'finance.approve',
    'procurement.read',
    'procurement.approve',
    'hr.read',
    'grc.read',
    'audit.read',
    'ai.use',
    'ai.review',
  ],
  TEACHER: [
    'school.read',
    'learner.read',
    'attendance.read',
    'attendance.write',
    'exam.read',
    'exam.write',
    'hr.read',
    'hr.write',
    'transport.read',
    'ops.read',
  ],
  SERVICE_DESK: [
    'school.read',
    'queue.read',
    'queue.serve',
    'ops.read',
    'ops.write',
    'transport.read',
    'ai.use',
  ],
  DPO_AUDITOR: [
    'school.read',
    'learner.read',
    'attendance.read',
    'exam.read',
    'finance.read',
    'procurement.read',
    'hr.read',
    'transport.read',
    'comms.read',
    'ops.read',
    'grc.read',
    'grc.write',
    'audit.read',
    'ai.use',
    'ai.review',
  ],
  QUEUE_ATTENDANT: ['school.read', 'queue.read', 'queue.serve'],
  PARENT: ['school.read', 'parent.portal', 'queue.read', 'queue.serve'],
};

interface IdempotencyEntry {
  payloadHash: string;
  statusCode: number;
  responseBody: unknown;
}

class SchoolOsStore {
  state: SeedState;
  idempotencyMap: Map<string, IdempotencyEntry>;

  constructor() {
    this.state = createSyntheticSeed();
    this.idempotencyMap = new Map();
  }

  resetDemoState(): void {
    this.state = createSyntheticSeed();
    this.idempotencyMap.clear();
  }

  getActiveUser(userId: string, tenantId: string): SyntheticUser {
    const user = this.state.users.find(
      (u) => u.id === userId && u.tenantId === tenantId && u.status === 'ACTIVE'
    );
    if (!user) {
      throw new DomainError(401, 'TENANT_SCOPE_REQUIRED', 'Active tenant membership required.');
    }
    return user;
  }

  hasPermission(role: RoleCode, permission: string): boolean {
    return (ROLE_PERMISSIONS[role] ?? []).includes(permission);
  }

  requirePermission(
    user: SyntheticUser,
    permission: string,
    correlationId: string,
    entityType = 'SYSTEM',
    entityId = 'POLICY_GATE'
  ): void {
    if (!this.hasPermission(user.role, permission)) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'PERMISSION_DENIED',
        entityType,
        entityId,
        correlationId,
        reasonCode: `MISSING_PERM_${permission.toUpperCase().replaceAll('.', '_')}`,
        beforeState: {},
        afterState: { deniedPermission: permission },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Denied ${user.role} (${user.email}) permission '${permission}' on ${entityType}:${entityId}.`,
      });
      throw new DomainError(
        403,
        'FORBIDDEN',
        `Role ${user.roleLabel} does not hold permission '${permission}'.`
      );
    }
  }

  appendAudit(params: {
    tenantId: string;
    actorType: 'USER' | 'SYSTEM' | 'AI_ADVISORY';
    actorId: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    correlationId: string;
    reasonCode: string;
    beforeState: unknown;
    afterState: unknown;
    approvalId?: string;
    sensitivityClass: AuditEvent['sensitivityClass'];
    summary: string;
  }): AuditEvent {
    const evt: AuditEvent = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: params.tenantId,
      actorType: params.actorType,
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      occurredAt: new Date().toISOString(),
      correlationId: params.correlationId,
      reasonCode: params.reasonCode,
      beforeHash: sha256Short(params.beforeState),
      afterHash: sha256Short(params.afterState),
      approvalId: params.approvalId,
      policyVersion: 'POL-2026.11',
      sensitivityClass: params.sensitivityClass,
      summary: params.summary,
    };
    this.state.auditEvents.unshift(evt);
    return evt;
  }

  appendOutbox(
    tenantId: string,
    eventType: string,
    aggregateType: string,
    aggregateId: string,
    correlationId: string
  ): void {
    this.state.outboxEvents.unshift({
      id: crypto.randomUUID(),
      tenantId,
      eventType,
      aggregateType,
      aggregateId,
      correlationId,
      occurredAt: new Date().toISOString(),
      published: true,
    });
  }

  checkIdempotency(
    tenantId: string,
    operation: string,
    key: string | undefined,
    payload: unknown
  ): IdempotencyEntry | null {
    if (!key) return null;
    const mapKey = `${tenantId}:${operation}:${key}`;
    const existing = this.idempotencyMap.get(mapKey);
    const hash = sha256Short(payload);
    if (existing) {
      if (existing.payloadHash !== hash) {
        throw new DomainError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'Idempotency-Key reused with a different request payload.'
        );
      }
      return existing;
    }
    return null;
  }

  saveIdempotency(
    tenantId: string,
    operation: string,
    key: string | undefined,
    payload: unknown,
    statusCode: number,
    responseBody: unknown
  ): void {
    if (!key) return;
    const mapKey = `${tenantId}:${operation}:${key}`;
    this.idempotencyMap.set(mapKey, {
      payloadHash: sha256Short(payload),
      statusCode,
      responseBody,
    });
  }

  listSchools(user: SyntheticUser): School[] {
    return this.state.schools.filter((s) => s.tenantId === user.tenantId);
  }

  createSchool(
    user: SyntheticUser,
    body: { schoolCode: string; name: string; level: string; county: string; campusName?: string },
    correlationId: string
  ): School {
    this.requirePermission(user, 'school.write', correlationId, 'SCHOOL', 'NEW');
    if (!body.schoolCode?.trim() || !body.name?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'schoolCode and name are required.');
    }
    const duplicate = this.state.schools.find(
      (s) => s.tenantId === user.tenantId && s.schoolCode === body.schoolCode.trim()
    );
    if (duplicate) {
      throw new DomainError(409, 'VALIDATION_FAILED', 'School code already exists in tenant.');
    }
    const id = crypto.randomUUID();
    const school: School = {
      id,
      tenantId: user.tenantId,
      schoolCode: body.schoolCode.trim(),
      name: body.name.trim(),
      level: body.level?.trim() || 'Secondary',
      county: body.county?.trim() || 'Nairobi County',
      status: 'ACTIVE',
      campuses: [
        {
          id: `cmp-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: user.tenantId,
          schoolId: id,
          code: 'MAIN-01',
          name: body.campusName?.trim() || `${body.name.trim()} Main Campus`,
          status: 'ACTIVE',
        },
      ],
      activeTerm: {
        academicYear: '2026',
        termName: 'Term 3 — 2026',
        startDate: '2026-09-01',
        endDate: '2026-11-27',
      },
    };
    this.state.schools.push(school);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'SCHOOL_CREATED',
      entityType: 'SCHOOL',
      entityId: id,
      correlationId,
      reasonCode: 'ADMIN_SCHOOL_SETUP',
      beforeState: {},
      afterState: { schoolCode: school.schoolCode, name: school.name },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `Created school ${school.name} (${school.schoolCode}).`,
    });
    return school;
  }

  getLearnerById(user: SyntheticUser, learnerId: string, correlationId: string): Learner {
    if (user.role === 'PARENT') {
      const allowed = (user.linkedLearnerIds ?? []).includes(learnerId);
      if (!allowed) {
        this.appendAudit({
          tenantId: user.tenantId,
          actorType: 'USER',
          actorId: user.id,
          actorRole: user.role,
          action: 'PARENT_UNAUTHORISED_CHILD_ACCESS_DENIED',
          entityType: 'LEARNER',
          entityId: learnerId,
          correlationId,
          reasonCode: 'PARENT_CHILD_SCOPE_VIOLATION',
          beforeState: {},
          afterState: { attemptedLearnerId: learnerId },
          sensitivityClass: 'SECURITY_AUDIT',
          summary: `Blocked parent ${user.fullName} from viewing unlinked learner ${learnerId} (SEC-001).`,
        });
        throw new DomainError(
          403,
          'FORBIDDEN',
          'Guardian scope violation: parent accounts may only view verified linked dependants.'
        );
      }
      const ownLearner = this.state.learners.find(
        (l) => l.id === learnerId && l.tenantId === user.tenantId
      );
      if (!ownLearner) {
        throw new DomainError(404, 'NOT_FOUND', 'Linked learner record not found.');
      }
      return ownLearner;
    }

    this.requirePermission(user, 'learner.read', correlationId, 'LEARNER', learnerId);
    const learner = this.state.learners.find((l) => l.id === learnerId);
    if (!learner || learner.tenantId !== user.tenantId) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'CROSS_TENANT_OR_MISSING_LEARNER_DENIED',
        entityType: 'LEARNER',
        entityId: learnerId,
        correlationId,
        reasonCode: learner ? 'CROSS_TENANT_BLOCKED' : 'NOT_FOUND',
        beforeState: {},
        afterState: { blockedId: learnerId },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked learner lookup for ${learnerId} (tenant isolation SEC-003).`,
      });
      throw new DomainError(404, 'NOT_FOUND', 'Learner record not found in active tenant.');
    }
    return learner;
  }

  listLearners(user: SyntheticUser, correlationId: string): Learner[] {
    if (user.role === 'PARENT') {
      const ids = user.linkedLearnerIds ?? [];
      return this.state.learners.filter(
        (l) => l.tenantId === user.tenantId && ids.includes(l.id)
      );
    }
    this.requirePermission(user, 'learner.read', correlationId, 'LEARNER', 'LIST');
    const scoped = this.state.learners.filter((l) => l.tenantId === user.tenantId);
    if (user.role === 'TEACHER') {
      return scoped.filter((l) => user.assignedClassIds.includes(l.classId));
    }
    return scoped;
  }

  createLearner(
    user: SyntheticUser,
    body: {
      firstName: string;
      lastName: string;
      gender?: 'MALE' | 'FEMALE';
      classId: string;
      guardianName: string;
      guardianRelation: string;
      evidenceRef: string;
    },
    correlationId: string
  ): Learner {
    this.requirePermission(user, 'learner.write', correlationId, 'LEARNER', 'NEW');
    const cls = this.state.classes.find(
      (c) => c.id === body.classId && c.tenantId === user.tenantId
    );
    if (!cls) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Class not found in active tenant.');
    }
    const learner: Learner = {
      id: `lrn-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      schoolId: cls.schoolId,
      learnerNumber: `SYN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      gender: body.gender === 'MALE' ? 'MALE' : 'FEMALE',
      classId: cls.id,
      className: cls.name,
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: new Date().toISOString().slice(0, 10),
      guardians: [
        {
          guardianId: `grd-${crypto.randomUUID().slice(0, 6)}`,
          fullName: body.guardianName.trim() || 'Verified Guardian',
          relationship: body.guardianRelation.trim() || 'Parent',
          authorityStatus: 'VERIFIED',
          evidenceRef: body.evidenceRef.trim() || 'AUTH-EVD-NEW',
          maskedPhone: '+254 7** *** 099',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    };
    this.state.learners.push(learner);
    cls.learnerCount += 1;
    this.appendOutbox(
      user.tenantId,
      'learner.enrolment.approved',
      'LEARNER',
      learner.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'LEARNER_ENROLLED',
      entityType: 'LEARNER',
      entityId: learner.id,
      correlationId,
      reasonCode: 'AUTHORISED_ENROLMENT',
      beforeState: {},
      afterState: { learnerNumber: learner.learnerNumber, classId: cls.id },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Enrolled synthetic learner ${learner.learnerNumber} into ${cls.name}.`,
    });
    return learner;
  }

  openOrGetRegister(
    user: SyntheticUser,
    classId: string,
    sessionDate: string,
    sessionCode: 'MORNING' | 'AFTERNOON',
    correlationId: string
  ) {
    this.requirePermission(user, 'attendance.write', correlationId, 'ATTENDANCE_REGISTER', classId);
    const cls = this.state.classes.find(
      (c) => c.id === classId && c.tenantId === user.tenantId
    );
    if (!cls) {
      throw new DomainError(404, 'NOT_FOUND', 'Class not found in active tenant.');
    }
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(cls.id)) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'UNASSIGNED_CLASS_REGISTER_DENIED',
        entityType: 'ATTENDANCE_REGISTER',
        entityId: cls.id,
        correlationId,
        reasonCode: 'TEACHER_NOT_ASSIGNED_TO_CLASS',
        beforeState: {},
        afterState: { attemptedClassId: cls.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Denied ${user.fullName} access to unassigned class ${cls.name} (TEST-002).`,
      });
      throw new DomainError(
        403,
        'FORBIDDEN',
        `Teacher is not assigned to ${cls.name}. Unassigned class register access is denied.`
      );
    }

    let reg = this.state.registers.find(
      (r) =>
        r.tenantId === user.tenantId &&
        r.classId === cls.id &&
        r.sessionDate === sessionDate &&
        r.sessionCode === sessionCode
    );

    if (!reg) {
      reg = {
        id: `reg-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: user.tenantId,
        schoolId: cls.schoolId,
        classId: cls.id,
        className: cls.name,
        sessionDate,
        sessionCode,
        status: 'OPEN',
        assignedTeacherId: cls.assignedTeacherId,
        assignedTeacherName: cls.assignedTeacherName,
        events: [],
      };
      this.state.registers.push(reg);
    } else if (reg.status === 'MISSING_REGISTER') {
      reg.status = 'OPEN';
    }
    return reg;
  }

  recordAttendanceEvent(
    user: SyntheticUser,
    registerId: string,
    learnerId: string,
    code: AttendanceCode,
    note: string | undefined,
    correlationId: string
  ) {
    if (
      !this.hasPermission(user.role, 'attendance.write') &&
      !this.hasPermission(user.role, 'attendance.review')
    ) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        `Role ${user.role} lacks attendance recording permission.`
      );
    }
    const reg = this.state.registers.find(
      (r) => r.id === registerId && r.tenantId === user.tenantId
    );
    if (!reg) {
      throw new DomainError(404, 'NOT_FOUND', 'Register not found.');
    }
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(reg.classId)) {
      throw new DomainError(403, 'FORBIDDEN', 'Teacher is not assigned to this class register.');
    }
    const learner = this.state.learners.find(
      (l) => l.id === learnerId && l.tenantId === user.tenantId
    );
    if (!learner) {
      throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    }

    const existingEvents = reg.events.filter((e) => e.learnerId === learnerId);
    const nextRevision = existingEvents.length + 1;

    if (reg.status === 'SUBMITTED_LOCKED') {
      // Corrections to locked registers append history AND open an amendment exception for human review (LPA-005 / TEST-016)
      const excId = `exc-${crypto.randomUUID().slice(0, 6)}`;
      this.state.attendanceExceptions.unshift({
        id: excId,
        tenantId: user.tenantId,
        registerId: reg.id,
        className: reg.className,
        learnerId: learner.id,
        learnerNumber: learner.learnerNumber,
        learnerName: `${learner.firstName} ${learner.lastName}`,
        exceptionType: 'LOCKED_REGISTER_AMENDMENT',
        reason: `Amendment requested to ${code} on locked register (${note || 'No note supplied'})`,
        evidenceRef: `AMEND-REV-${nextRevision}`,
        ownerId: user.id,
        ownerName: user.fullName,
        status: 'OPEN',
        openedAt: new Date().toISOString(),
      });
      this.appendOutbox(
        user.tenantId,
        'attendance.exception.opened',
        'ATTENDANCE_EXCEPTION',
        excId,
        correlationId
      );
    }

    const eventRecord = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      registerId: reg.id,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      code,
      actorId: user.id,
      actorName: user.fullName,
      recordedAt: new Date().toISOString(),
      revision: nextRevision,
      note,
    };
    reg.events.push(eventRecord);

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action:
        reg.status === 'SUBMITTED_LOCKED'
          ? 'ATTENDANCE_CORRECTION_APPENDED'
          : 'ATTENDANCE_EVENT_RECORDED',
      entityType: 'ATTENDANCE_REGISTER',
      entityId: reg.id,
      correlationId,
      reasonCode: code,
      beforeState: { revision: nextRevision - 1 },
      afterState: { revision: nextRevision, code },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Recorded ${code} (rev ${nextRevision}) for ${learner.learnerNumber} in ${reg.className}.`,
    });
    return reg;
  }

  submitRegister(user: SyntheticUser, registerId: string, correlationId: string) {
    if (
      !this.hasPermission(user.role, 'attendance.write') &&
      !this.hasPermission(user.role, 'attendance.review')
    ) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        `Role ${user.role} lacks permission to submit a class register.`
      );
    }
    const reg = this.state.registers.find(
      (r) => r.id === registerId && r.tenantId === user.tenantId
    );
    if (!reg) throw new DomainError(404, 'NOT_FOUND', 'Register not found.');
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(reg.classId)) {
      throw new DomainError(403, 'FORBIDDEN', 'Teacher is not assigned to this class register.');
    }
    reg.status = 'SUBMITTED_LOCKED';
    reg.submittedBy = user.fullName;
    reg.submittedAt = new Date().toISOString();
    this.appendOutbox(
      user.tenantId,
      'attendance.register.submitted',
      'ATTENDANCE_REGISTER',
      reg.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'ATTENDANCE_REGISTER_SUBMITTED',
      entityType: 'ATTENDANCE_REGISTER',
      entityId: reg.id,
      correlationId,
      reasonCode: 'SUPERVISED_REGISTER_LOCK',
      beforeState: { status: 'OPEN' },
      afterState: { status: 'SUBMITTED_LOCKED' },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Submitted and locked ${reg.className} ${reg.sessionCode} register.`,
    });
    return reg;
  }

  resolveAttendanceException(
    user: SyntheticUser,
    exceptionId: string,
    resolutionNote: string,
    correlationId: string
  ) {
    this.requirePermission(
      user,
      'attendance.review',
      correlationId,
      'ATTENDANCE_EXCEPTION',
      exceptionId
    );
    const exc = this.state.attendanceExceptions.find(
      (e) => e.id === exceptionId && e.tenantId === user.tenantId
    );
    if (!exc) throw new DomainError(404, 'NOT_FOUND', 'Attendance exception not found.');
    if (!resolutionNote.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Human resolution reason is mandatory.');
    }
    exc.status = 'RESOLVED';
    exc.resolutionNote = resolutionNote.trim();
    exc.resolvedBy = user.fullName;
    exc.resolvedAt = new Date().toISOString();
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'ATTENDANCE_EXCEPTION_RESOLVED',
      entityType: 'ATTENDANCE_EXCEPTION',
      entityId: exc.id,
      correlationId,
      reasonCode: 'HUMAN_SAFEGUARDING_REVIEW',
      beforeState: { status: 'OPEN' },
      afterState: { status: 'RESOLVED', resolutionNote: exc.resolutionNote },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Resolved attendance discrepancy ${exc.id} (${exc.className}) with human review.`,
    });
    return exc;
  }

  getTermAttendanceHeatmap(
    user: SyntheticUser,
    correlationId: string
  ): TermAttendanceDayRecord[] {
    this.requirePermission(user, 'attendance.read', correlationId, 'ATTENDANCE', 'HEATMAP');
    const classById = new Map(
      this.state.classes
        .filter((c) => c.tenantId === user.tenantId)
        .map((c) => [c.id, c])
    );

    const byKey = new Map<string, TermAttendanceDayRecord>();
    for (const day of this.state.termAttendanceDays) {
      if (day.tenantId !== user.tenantId) continue;
      byKey.set(`${day.classId}::${day.sessionDate}`, { ...day });
    }

    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const week1MondayMs = Date.parse('2026-08-31T00:00:00Z');

    // Overlay live register state (including unsubmitted registers and interactive roll calls)
    for (const reg of this.state.registers) {
      if (reg.tenantId !== user.tenantId) continue;
      const cls = classById.get(reg.classId);
      const classCode = cls?.code ?? reg.className;
      const latestByLearner = new Map<string, AttendanceCode>();
      for (const ev of reg.events) {
        latestByLearner.set(ev.learnerId, ev.code);
      }

      let presentCount = 0;
      let lateCount = 0;
      let authorisedAbsenceCount = 0;
      let earlyDepartureCount = 0;
      for (const code of latestByLearner.values()) {
        if (code === 'PRESENT') presentCount += 1;
        else if (code === 'LATE') lateCount += 1;
        else if (code === 'AUTHORISED_ABSENCE') authorisedAbsenceCount += 1;
        else if (code === 'EARLY_DEPARTURE') earlyDepartureCount += 1;
      }

      const recordedCount =
        presentCount + lateCount + authorisedAbsenceCount + earlyDepartureCount;
      const dt = new Date(`${reg.sessionDate}T00:00:00Z`);
      const termWeek = Number.isNaN(dt.getTime())
        ? 13
        : Math.max(
            1,
            Math.floor((dt.getTime() - week1MondayMs) / (1000 * 60 * 60 * 24 * 7)) + 1
          );
      const weekday = Number.isNaN(dt.getTime())
        ? 'Sat'
        : weekdayNames[dt.getUTCDay()];

      const isMissing = reg.status === 'MISSING_REGISTER' || recordedCount === 0;
      const cohortSize =
        this.state.learners.filter(
          (l) =>
            l.tenantId === user.tenantId &&
            l.classId === reg.classId &&
            l.enrolmentStatus === 'ACTIVE'
        ).length ||
        cls?.learnerCount ||
        recordedCount;

      byKey.set(`${reg.classId}::${reg.sessionDate}`, {
        tenantId: user.tenantId,
        classId: reg.classId,
        className: reg.className,
        classCode,
        sessionDate: reg.sessionDate,
        termWeek,
        weekday,
        registerStatus: reg.status,
        presentCount,
        lateCount,
        authorisedAbsenceCount,
        earlyDepartureCount,
        recordedCount,
        cohortSize,
        absenteeismRatePct: isMissing
          ? null
          : Number(
              (((authorisedAbsenceCount + earlyDepartureCount) / recordedCount) * 100).toFixed(1)
            ),
        contextNote:
          reg.status === 'MISSING_REGISTER'
            ? 'Live register unsubmitted — never inferred as learner absence (LPA-004)'
            : `Live ${reg.sessionCode.toLowerCase()} register (${reg.status.replace('_', ' ')})`,
      });
    }

    return Array.from(byKey.values()).sort((a, b) => {
      if (a.sessionDate !== b.sessionDate) return a.sessionDate.localeCompare(b.sessionDate);
      return a.classCode.localeCompare(b.classCode);
    });
  }

  createPaymentIntent(
    user: SyntheticUser,
    body: { schoolId: string; invoiceId: string; amount: string; channelCode: string; clientReference: string },
    idempotencyKey: string | undefined,
    correlationId: string
  ): PaymentIntent {
    this.requirePermission(user, 'finance.prepare', correlationId, 'PAYMENT_INTENT', 'NEW');
    const cached = this.checkIdempotency(user.tenantId, 'payment-intent', idempotencyKey, body);
    if (cached) return cached.responseBody as PaymentIntent;

    const invoice = this.state.invoices.find(
      (i) => i.id === body.invoiceId && i.tenantId === user.tenantId
    );
    if (!invoice) {
      throw new DomainError(404, 'NOT_FOUND', 'Invoice not found in active tenant.');
    }
    const cents = toCents(body.amount);
    if (cents <= 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Payment amount must be positive.');
    }

    const intent: PaymentIntent = {
      id: crypto.randomUUID(),
      tenantId: user.tenantId,
      schoolId: invoice.schoolId,
      invoiceId: invoice.id,
      clientReference: body.clientReference?.trim() || invoice.invoiceNo,
      channelCode: body.channelCode || 'MOBILE_MONEY_PROVIDER_A',
      idempotencyKey: idempotencyKey || `idem-${crypto.randomUUID().slice(0, 8)}`,
      amount: fromCents(cents),
      currency: 'KES',
      status: 'PENDING_PROVIDER',
      providerReference: null,
      createdAt: new Date().toISOString(),
    };
    this.state.paymentIntents.unshift(intent);
    this.saveIdempotency(user.tenantId, 'payment-intent', idempotencyKey, body, 201, intent);
    this.appendOutbox(
      user.tenantId,
      'payment.intent.created',
      'PAYMENT_INTENT',
      intent.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYMENT_INTENT_CREATED',
      entityType: 'PAYMENT_INTENT',
      entityId: intent.id,
      correlationId,
      reasonCode: 'PROVIDER_CHECKOUT_INITIATED',
      beforeState: {},
      afterState: { amount: intent.amount, status: intent.status },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Initiated payment intent KES ${intent.amount} for ${invoice.invoiceNo} (remains PENDING_PROVIDER until callback).`,
    });
    return intent;
  }

  ingestProviderWebhook(
    tenantId: string,
    providerCode: string,
    body: {
      providerEventId: string;
      providerTransactionRef: string;
      eventType: string;
      amount: string;
      currency: string;
      merchantReference: string;
      signatureValid?: boolean;
    },
    correlationId: string
  ) {
    if (!body.providerEventId || !body.providerTransactionRef) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'providerEventId and providerTransactionRef are required.'
      );
    }

    // TEST-006 + EMP Backbone Linkage: Invalid signature quarantined -> opens SOC incident -> impacts DSFC close
    if (body.signatureValid === false) {
      const quarantined = {
        id: `wh-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        providerCode,
        providerEventId: body.providerEventId,
        providerTransactionRef: body.providerTransactionRef,
        eventType: body.eventType || 'PAYMENT_CONFIRMED',
        merchantReference: body.merchantReference || 'UNKNOWN',
        amount: fromCents(toCents(body.amount || '0.00')),
        currency: 'KES' as const,
        verified: false,
        verificationMethod: 'PROVIDER_SIGNATURE',
        processStatus: 'QUARANTINED_INVALID_SIG' as const,
        receivedAt: new Date().toISOString(),
      };
      this.state.webhookInbox.unshift(quarantined);

      const linkedIncidentNo = `INC-2026-${Math.floor(400 + Math.random() * 599)}`;
      const linkedInc: SocIncident = {
        id: `inc-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        incidentNo: linkedIncidentNo,
        title: `Quarantined ${providerCode} callback signature failure (${body.providerEventId})`,
        serviceCode: 'PAY-WEBHOOK-INGEST',
        severity: 'SEV-2',
        status: 'OPEN',
        ownerName: 'Faith Chebet (Service Desk / SOC)',
        slaRemainingMins: 30,
        slaState: 'ON_TRACK',
        sourceAlertId: quarantined.id,
        openedAt: new Date().toISOString(),
        timeline: [
          {
            timestamp: new Date().toISOString(),
            actor: 'EMP Payment Webhook Verifier',
            action: 'INCIDENT_AUTO_OPENED',
            detail: `Unverified callback ${body.providerEventId} (KES ${quarantined.amount}, ref ${body.providerTransactionRef}) quarantined and linked to DSFC close.`,
          },
        ],
      };
      this.state.incidents.unshift(linkedInc);

      const openClose = this.state.dailyCloses.find(
        (d) => d.tenantId === tenantId && d.state !== 'CLOSED'
      );
      if (openClose) {
        const exc: DailyCloseException = {
          id: `dexc-${crypto.randomUUID().slice(0, 6)}`,
          category: 'QUARANTINED_WEBHOOK_CALLBACK',
          amount: quarantined.amount,
          owner: 'Samuel Ochieng (Bursar) & SOC',
          ageHours: 0,
          reason: `Unverified ${providerCode} callback ${body.providerEventId} quarantined; auto-linked to ${linkedIncidentNo}.`,
          nextAction: `Verify provider settlement trace with ${linkedIncidentNo} before DSFC sign-off.`,
          policyPermitsCarryForward: false,
          status: 'OPEN',
          linkedIncidentNo,
        };
        openClose.exceptions.unshift(exc);
        if (openClose.state === 'READY_FOR_APPROVAL' || openClose.state === 'OPEN') {
          openClose.state = 'REVIEW_REQUIRED';
        }
        openClose.snapshotHash = sha256Short({
          summary: openClose.summary,
          exceptions: openClose.exceptions,
        });
      }

      this.appendOutbox(
        tenantId,
        'ops.incident.opened',
        'SOC_INCIDENT',
        linkedInc.id,
        correlationId
      );
      this.appendAudit({
        tenantId,
        actorType: 'SYSTEM',
        actorId: 'webhook-verifier',
        actorRole: 'PROVIDER_ADAPTER',
        action: 'WEBHOOK_QUARANTINED_INVALID_SIGNATURE',
        entityType: 'WEBHOOK_INBOX',
        entityId: quarantined.id,
        correlationId,
        reasonCode: 'INVALID_PROVIDER_SIGNATURE',
        beforeState: {},
        afterState: {
          providerEventId: body.providerEventId,
          verified: false,
          linkedIncidentNo,
        },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Quarantined unverified callback ${body.providerEventId}; zero receipt created (TEST-006). Auto-opened SOC incident ${linkedIncidentNo} & flagged DSFC.`,
      });
      throw new DomainError(
        401,
        'VALIDATION_FAILED',
        `Provider callback signature verification failed; payload quarantined without creating a receipt and linked to SOC incident ${linkedIncidentNo} + DSFC exception.`
      );
    }

    // TEST-004: Deduplicate (providerCode, providerEventId)
    const duplicate = this.state.webhookInbox.find(
      (w) =>
        w.tenantId === tenantId &&
        w.providerCode === providerCode &&
        w.providerEventId === body.providerEventId
    );
    if (duplicate) {
      return {
        acknowledged: true,
        duplicate: true,
        code: 'DUPLICATE_PROVIDER_EVENT',
        message: 'Callback already durably recorded; idempotently acknowledged without creating a second receipt.',
        inboxItem: duplicate,
      };
    }

    const cents = toCents(body.amount);
    const inboxItem = {
      id: `wh-${crypto.randomUUID().slice(0, 8)}`,
      tenantId,
      providerCode,
      providerEventId: body.providerEventId,
      providerTransactionRef: body.providerTransactionRef,
      eventType: body.eventType || 'PAYMENT_CONFIRMED',
      merchantReference: body.merchantReference || 'UNSPECIFIED',
      amount: fromCents(cents),
      currency: 'KES' as const,
      verified: true,
      verificationMethod: 'PROVIDER_SIGNATURE',
      processStatus: 'PROCESSED' as const,
      receivedAt: new Date().toISOString(),
    };
    this.state.webhookInbox.unshift(inboxItem);

    // Update matching payment intent if any
    const intent = this.state.paymentIntents.find(
      (pi) => pi.tenantId === tenantId && pi.clientReference === body.merchantReference
    );
    if (intent) {
      intent.status = 'CONFIRMED';
      intent.providerReference = body.providerTransactionRef;
    }

    // Ensure no duplicate receipt per providerTransactionRef
    const existingReceipt = this.state.receipts.find(
      (r) =>
        r.tenantId === tenantId &&
        r.providerCode === providerCode &&
        r.providerTransactionRef === body.providerTransactionRef
    );
    let createdReceipt = existingReceipt;

    if (!existingReceipt) {
      const exactInvoice = this.state.invoices.find(
        (i) => i.tenantId === tenantId && i.invoiceNo === body.merchantReference
      );
      const rcptId = `rcpt-${crypto.randomUUID().slice(0, 8)}`;
      const rcptNo = `SYN-RCPT-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      createdReceipt = {
        id: rcptId,
        tenantId,
        schoolId:
          this.state.schools.find((s) => s.tenantId === tenantId)?.id || 'unknown-school',
        receiptNo: rcptNo,
        providerCode,
        providerTransactionRef: body.providerTransactionRef,
        payerHint: exactInvoice
          ? `Exact invoice match candidate: ${exactInvoice.invoiceNo} (${exactInvoice.learnerNumber})`
          : `Unmatched/ambiguous reference "${body.merchantReference}" — Suspense Queue`,
        amount: fromCents(cents),
        allocatedAmount: '0.00',
        unallocatedAmount: fromCents(cents),
        currency: 'KES',
        receiptStatus: 'VERIFIED',
        allocationStatus: 'UNALLOCATED',
        settlementStatus: 'PENDING',
        ledgerStatus: 'POSTED',
        suspenseReason: exactInvoice
          ? 'Awaiting Bursar allocation confirmation.'
          : `Reference "${body.merchantReference}" not uniquely matched (FIN-005).`,
        suspenseOwner: 'Samuel Ochieng (Bursar)',
        receivedAt: new Date().toISOString(),
        allocations: [],
      };
      this.state.receipts.unshift(createdReceipt);

      // Post balanced clearing-to-suspense journal immediately (FIN-007)
      this.state.journals.unshift({
        id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
        tenantId,
        journalNo: `SYN-JRN-2026-${Math.floor(1000 + Math.random() * 8999)}`,
        entryDate: new Date().toISOString().slice(0, 10),
        sourceType: 'RECEIPT_ALLOCATION',
        sourceRef: rcptNo,
        description: `Verified callback receipt ${rcptNo} recorded in unallocated suspense`,
        status: 'POSTED',
        postedBy: 'Ledger Posting Service',
        postedAt: new Date().toISOString(),
        totalDebit: fromCents(cents),
        totalCredit: fromCents(cents),
        lines: [
          {
            accountCode: '1120',
            accountName: `${providerCode} Clearing`,
            debit: fromCents(cents),
            credit: '0.00',
          },
          {
            accountCode: '2190',
            accountName: 'Unallocated Receipts Suspense',
            debit: '0.00',
            credit: fromCents(cents),
          },
        ],
      });

      this.appendOutbox(
        tenantId,
        'finance.receipt.unallocated',
        'RECEIPT',
        createdReceipt.id,
        correlationId
      );
      this.recomputeOpenDailyClose(tenantId);
    }

    return {
      acknowledged: true,
      duplicate: false,
      inboxItem,
      receipt: createdReceipt,
    };
  }

  allocateReceipt(
    user: SyntheticUser,
    receiptId: string,
    body: { invoiceId: string; votehead: string; amount: string },
    correlationId: string
  ): Receipt {
    this.requirePermission(user, 'finance.prepare', correlationId, 'RECEIPT', receiptId);
    const receipt = this.state.receipts.find(
      (r) => r.id === receiptId && r.tenantId === user.tenantId
    );
    if (!receipt) throw new DomainError(404, 'NOT_FOUND', 'Receipt not found.');
    const invoice = this.state.invoices.find(
      (i) => i.id === body.invoiceId && i.tenantId === user.tenantId
    );
    if (!invoice) throw new DomainError(404, 'NOT_FOUND', 'Invoice not found.');

    const allocCents = toCents(body.amount);
    if (allocCents <= 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Allocation amount must be positive.');
    }
    const availableCents = toCents(receipt.unallocatedAmount);
    if (allocCents > availableCents) {
      throw new DomainError(
        409,
        'ALLOCATION_EXCEEDS_RECEIPT',
        `Allocation KES ${fromCents(allocCents)} exceeds remaining unallocated receipt balance KES ${fromCents(availableCents)}.`
      );
    }

    const newAllocated = toCents(receipt.allocatedAmount) + allocCents;
    const newUnallocated = availableCents - allocCents;
    receipt.allocatedAmount = fromCents(newAllocated);
    receipt.unallocatedAmount = fromCents(newUnallocated);
    receipt.allocationStatus = newUnallocated === 0 ? 'FULL' : 'PARTIAL';
    if (newUnallocated === 0) {
      receipt.suspenseReason = undefined;
    }
    receipt.allocations.push({
      id: `alloc-${crypto.randomUUID().slice(0, 6)}`,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      votehead: body.votehead || 'Tuition & Academic Resources',
      amount: fromCents(allocCents),
      allocatedBy: user.fullName,
      allocatedAt: new Date().toISOString(),
    });

    const invAllocated = toCents(invoice.allocatedAmount) + allocCents;
    const invTotal = toCents(invoice.totalAmount);
    invoice.allocatedAmount = fromCents(invAllocated);
    invoice.balanceAmount = fromCents(Math.max(0, invTotal - invAllocated));
    invoice.status = invAllocated >= invTotal ? 'PAID' : 'PARTIAL';

    // Post balanced suspense-to-receivable journal
    this.state.journals.unshift({
      id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      journalNo: `SYN-JRN-2026-${Math.floor(1000 + Math.random() * 8999)}`,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: 'RECEIPT_ALLOCATION',
      sourceRef: receipt.receiptNo,
      description: `Allocated ${receipt.receiptNo} to ${invoice.invoiceNo} (${body.votehead || 'Tuition'})`,
      status: 'POSTED',
      postedBy: user.fullName,
      postedAt: new Date().toISOString(),
      totalDebit: fromCents(allocCents),
      totalCredit: fromCents(allocCents),
      lines: [
        {
          accountCode: '2190',
          accountName: 'Unallocated Receipts Suspense',
          debit: fromCents(allocCents),
          credit: '0.00',
        },
        {
          accountCode: '1210',
          accountName: 'Student Fees Receivable',
          debit: '0.00',
          credit: fromCents(allocCents),
        },
      ],
    });

    this.recomputeOpenDailyClose(user.tenantId);
    this.appendOutbox(
      user.tenantId,
      'finance.receipt.allocated',
      'RECEIPT',
      receipt.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'RECEIPT_ALLOCATED',
      entityType: 'RECEIPT',
      entityId: receipt.id,
      correlationId,
      reasonCode: 'MANUAL_OR_EXACT_ALLOCATION',
      beforeState: { unallocated: fromCents(availableCents) },
      afterState: { unallocated: receipt.unallocatedAmount, invoiceNo: invoice.invoiceNo },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Allocated KES ${fromCents(allocCents)} from ${receipt.receiptNo} to ${invoice.invoiceNo}.`,
    });
    return receipt;
  }

  postManualJournal(
    user: SyntheticUser,
    body: {
      description: string;
      lines: Array<{ accountCode: string; accountName: string; debit: string; credit: string }>;
    },
    correlationId: string
  ) {
    this.requirePermission(user, 'finance.approve', correlationId, 'JOURNAL', 'NEW');
    if (!body.lines || body.lines.length < 2) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Double-entry journal requires at least 2 lines.');
    }
    let debitSum = 0;
    let creditSum = 0;
    for (const line of body.lines) {
      debitSum += toCents(line.debit || '0.00');
      creditSum += toCents(line.credit || '0.00');
    }
    if (debitSum === 0 || debitSum !== creditSum) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Unbalanced journal rejected: total debits (KES ${fromCents(debitSum)}) must equal total credits (KES ${fromCents(creditSum)}) (TEST-011).`
      );
    }
    const entry = {
      id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      journalNo: `SYN-JRN-2026-${Math.floor(1000 + Math.random() * 8999)}`,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: 'APPROVED_REFUND' as const,
      sourceRef: 'MANUAL-ADJ',
      description: body.description,
      status: 'POSTED' as const,
      postedBy: user.fullName,
      postedAt: new Date().toISOString(),
      totalDebit: fromCents(debitSum),
      totalCredit: fromCents(creditSum),
      lines: body.lines,
    };
    this.state.journals.unshift(entry);
    this.appendOutbox(user.tenantId, 'ledger.journal.posted', 'JOURNAL', entry.id, correlationId);
    return entry;
  }

  createRefundRequest(
    user: SyntheticUser,
    body: { sourceReceiptId: string; amount: string; reason: string; evidenceRef: string },
    correlationId: string
  ): RefundRequest {
    this.requirePermission(user, 'finance.prepare', correlationId, 'REFUND_REQUEST', 'NEW');
    const receipt = this.state.receipts.find(
      (r) => r.id === body.sourceReceiptId && r.tenantId === user.tenantId
    );
    if (!receipt) throw new DomainError(404, 'NOT_FOUND', 'Source receipt not found.');
    const cents = toCents(body.amount);
    if (cents <= 0 || cents > toCents(receipt.amount)) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Refund amount exceeds source receipt amount.');
    }
    if (!body.reason?.trim() || !body.evidenceRef?.trim()) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'Refund reason and evidence reference are mandatory (FIN-006).'
      );
    }

    const reqObj: RefundRequest = {
      id: `ref-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      sourceReceiptId: receipt.id,
      sourceReceiptNo: receipt.receiptNo,
      amount: fromCents(cents),
      currency: 'KES',
      reason: body.reason.trim(),
      evidenceRef: body.evidenceRef.trim(),
      requesterId: user.id,
      requesterName: user.fullName,
      requestedAt: new Date().toISOString(),
      status: 'PENDING_APPROVAL',
    };
    this.state.refundRequests.unshift(reqObj);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'REFUND_REQUEST_CREATED',
      entityType: 'REFUND_REQUEST',
      entityId: reqObj.id,
      correlationId,
      reasonCode: 'REFUND_MAKER_INITIATED',
      beforeState: {},
      afterState: { amount: reqObj.amount, sourceReceiptNo: receipt.receiptNo },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Created refund request ${reqObj.id} for KES ${reqObj.amount} on ${receipt.receiptNo}.`,
    });
    return reqObj;
  }

  decideRefundRequest(
    user: SyntheticUser,
    refundId: string,
    decision: 'APPROVED' | 'REJECTED',
    decisionNote: string,
    correlationId: string
  ): RefundRequest {
    const reqObj = this.state.refundRequests.find(
      (r) => r.id === refundId && r.tenantId === user.tenantId
    );
    if (!reqObj) throw new DomainError(404, 'NOT_FOUND', 'Refund request not found.');
    if (reqObj.status !== 'PENDING_APPROVAL') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Refund request already decided.');
    }
    if (reqObj.requesterId === user.id) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'SELF_APPROVAL_REFUND_DENIED',
        entityType: 'REFUND_REQUEST',
        entityId: reqObj.id,
        correlationId,
        reasonCode: 'MAKER_CHECKER_VIOLATION',
        beforeState: { requesterId: reqObj.requesterId },
        afterState: { attemptedApproverId: user.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked self-approval of refund ${reqObj.id} by ${user.fullName} (TEST-003).`,
      });
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: requester cannot approve their own refund request (SEC-005 / TEST-003).'
      );
    }
    this.requirePermission(user, 'finance.approve', correlationId, 'REFUND_REQUEST', refundId);

    reqObj.status = decision;
    reqObj.approverId = user.id;
    reqObj.approverName = user.fullName;
    reqObj.decisionNote = decisionNote || `${decision} by independent Finance Approver`;
    reqObj.decidedAt = new Date().toISOString();

    if (decision === 'APPROVED') {
      const counterJournalId = `jrn-${crypto.randomUUID().slice(0, 8)}`;
      this.state.journals.unshift({
        id: counterJournalId,
        tenantId: user.tenantId,
        journalNo: `SYN-JRN-REV-${Math.floor(1000 + Math.random() * 8999)}`,
        entryDate: new Date().toISOString().slice(0, 10),
        sourceType: 'APPROVED_REFUND',
        sourceRef: reqObj.sourceReceiptNo,
        description: `Approved refund counter-entry for ${reqObj.sourceReceiptNo}: ${reqObj.reason}`,
        status: 'POSTED',
        postedBy: user.fullName,
        postedAt: new Date().toISOString(),
        totalDebit: reqObj.amount,
        totalCredit: reqObj.amount,
        lines: [
          {
            accountCode: '1210',
            accountName: 'Student Fees Receivable (Reversal)',
            debit: reqObj.amount,
            credit: '0.00',
          },
          {
            accountCode: '2195',
            accountName: 'Approved Refunds Payable',
            debit: '0.00',
            credit: reqObj.amount,
          },
        ],
      });
      reqObj.counterJournalId = counterJournalId;
    }

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `REFUND_REQUEST_${decision}`,
      entityType: 'REFUND_REQUEST',
      entityId: reqObj.id,
      correlationId,
      reasonCode: 'INDEPENDENT_FINANCE_DECISION',
      beforeState: { status: 'PENDING_APPROVAL' },
      afterState: { status: decision, counterJournalId: reqObj.counterJournalId },
      approvalId: reqObj.id,
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `${decision} refund ${reqObj.id} (KES ${reqObj.amount}) with linked ledger counter-entry.`,
    });
    return reqObj;
  }

  recomputeOpenDailyClose(tenantId: string): void {
    const close = this.state.dailyCloses.find(
      (d) => d.tenantId === tenantId && d.state !== 'CLOSED'
    );
    if (!close) return;

    const receipts = this.state.receipts.filter((r) => r.tenantId === tenantId);
    const settlements = this.state.settlementLines.filter((s) => s.tenantId === tenantId);
    const pendingWebhooks = this.state.webhookInbox.filter(
      (w) => w.tenantId === tenantId && w.processStatus === 'PENDING_PROCESSING'
    ).length;

    const confirmedCents = receipts.reduce((acc, r) => acc + toCents(r.amount), 0);
    const matchedCents = settlements
      .filter((s) => s.matchStatus === 'MATCHED')
      .reduce((acc, s) => acc + toCents(s.amount), 0);
    const unallocatedCents = receipts.reduce((acc, r) => acc + toCents(r.unallocatedAmount), 0);
    const varianceCents = Math.max(0, confirmedCents - matchedCents);

    close.summary = {
      providerConfirmedTotal: fromCents(confirmedCents),
      settlementMatchedTotal: fromCents(matchedCents),
      unmatchedVarianceTotal: fromCents(varianceCents),
      unallocatedReceiptsTotal: fromCents(unallocatedCents),
      callbackInboxPendingCount: pendingWebhooks,
      postedJournalsBalanced: this.state.journals
        .filter((j) => j.tenantId === tenantId)
        .every((j) => toCents(j.totalDebit) === toCents(j.totalCredit)),
      bankStatementImported: settlements.length > 0,
    };
    close.snapshotHash = sha256Short(close.summary);
  }

  submitDailyClose(user: SyntheticUser, closeId: string, correlationId: string): DailyCloseRun {
    this.requirePermission(user, 'finance.prepare', correlationId, 'DAILY_CLOSE', closeId);
    const close = this.state.dailyCloses.find(
      (d) => d.id === closeId && d.tenantId === user.tenantId
    );
    if (!close) throw new DomainError(404, 'NOT_FOUND', 'Daily close run not found.');
    if (close.state === 'CLOSED') {
      throw new DomainError(409, 'PERIOD_CLOSED', 'Daily close is already closed and immutable.');
    }

    close.preparerId = user.id;
    close.preparerName = user.fullName;
    close.state = 'READY_FOR_APPROVAL';
    close.snapshotHash = sha256Short({
      summary: close.summary,
      exceptions: close.exceptions,
      submittedAt: new Date().toISOString(),
    });
    this.appendOutbox(
      user.tenantId,
      'finance.daily_close.ready',
      'DAILY_CLOSE',
      close.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'DAILY_CLOSE_SUBMITTED',
      entityType: 'DAILY_CLOSE',
      entityId: close.id,
      correlationId,
      reasonCode: 'DSFC_PREPARER_SUBMIT',
      beforeState: { state: 'REVIEW_REQUIRED' },
      afterState: { state: close.state, snapshotHash: close.snapshotHash },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Submitted DSFC ${close.closeDate} (variance KES ${close.summary.unmatchedVarianceTotal} explicitly preserved).`,
    });
    return close;
  }

  signOffDailyClose(
    user: SyntheticUser,
    closeId: string,
    decision: 'SIGN_OFF' | 'RETURN_FOR_REVIEW',
    acceptExceptions: boolean,
    correlationId: string
  ): DailyCloseRun {
    const close = this.state.dailyCloses.find(
      (d) => d.id === closeId && d.tenantId === user.tenantId
    );
    if (!close) throw new DomainError(404, 'NOT_FOUND', 'Daily close run not found.');
    if (close.preparerId === user.id) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'SELF_SIGNOFF_DSFC_DENIED',
        entityType: 'DAILY_CLOSE',
        entityId: close.id,
        correlationId,
        reasonCode: 'PREPARER_CANNOT_SIGN_OWN_CLOSE',
        beforeState: { preparerId: close.preparerId },
        afterState: { attemptedSignerId: user.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked DSFC self sign-off by preparer ${user.fullName} (TEST-014).`,
      });
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: DSFC preparer cannot sign off their own daily close (FIN-010 / TEST-014).'
      );
    }
    this.requirePermission(user, 'finance.approve', correlationId, 'DAILY_CLOSE', closeId);

    if (decision === 'RETURN_FOR_REVIEW') {
      close.state = 'REVIEW_REQUIRED';
      return close;
    }

    const hasOpenExceptions = close.exceptions.some((e) => e.status === 'OPEN');
    if (hasOpenExceptions && !acceptExceptions) {
      throw new DomainError(
        409,
        'CLOSE_HAS_BLOCKING_EXCEPTIONS',
        'Daily close has unresolved variances/exceptions. Explicitly accept policy-permitted exceptions with follow-up ownership or return for review (TEST-013).'
      );
    }

    if (acceptExceptions) {
      close.exceptions = close.exceptions.map((e) => ({
        ...e,
        status: 'ACCEPTED_EXCEPTION',
      }));
    }

    close.state = 'CLOSED';
    close.approverId = user.id;
    close.approverName = user.fullName;
    close.signedAt = new Date().toISOString();
    close.checks = close.checks.map((c) =>
      c.checkNo >= 15 ? { ...c, status: 'PASS', metricValue: 'Signed off' } : c
    );

    this.appendOutbox(
      user.tenantId,
      'finance.daily_close.closed',
      'DAILY_CLOSE',
      close.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'DAILY_CLOSE_SIGNED_OFF',
      entityType: 'DAILY_CLOSE',
      entityId: close.id,
      correlationId,
      reasonCode: 'INDEPENDENT_DSFC_SIGNOFF',
      beforeState: { state: 'READY_FOR_APPROVAL' },
      afterState: { state: 'CLOSED', snapshotHash: close.snapshotHash },
      approvalId: close.id,
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Signed off DSFC ${close.closeDate} with explicit exception record (No Forced-Zero rule upheld).`,
    });
    return close;
  }

  escalateCloseExceptionToIncident(
    user: SyntheticUser,
    closeId: string,
    exceptionId: string,
    correlationId: string
  ): { close: DailyCloseRun; incident: SocIncident } {
    if (
      !this.hasPermission(user.role, 'finance.prepare') &&
      !this.hasPermission(user.role, 'finance.approve')
    ) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Finance preparer or approver permission required to escalate close exception.'
      );
    }
    const close = this.state.dailyCloses.find(
      (d) => d.id === closeId && d.tenantId === user.tenantId
    );
    if (!close) throw new DomainError(404, 'NOT_FOUND', 'Daily close run not found.');
    const exc = close.exceptions.find((e) => e.id === exceptionId);
    if (!exc) throw new DomainError(404, 'NOT_FOUND', 'Close exception not found.');

    if (exc.linkedIncidentNo) {
      const existingInc = this.state.incidents.find(
        (i) => i.incidentNo === exc.linkedIncidentNo && i.tenantId === user.tenantId
      );
      if (existingInc) return { close, incident: existingInc };
    }

    const incNo = `INC-2026-${Math.floor(400 + Math.random() * 599)}`;
    const incident: SocIncident = {
      id: `inc-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      incidentNo: incNo,
      title: `DSFC Variance Escalation: ${exc.category} (KES ${exc.amount})`,
      serviceCode: 'FEE-CORE-LEDGER',
      severity: 'SEV-2',
      status: 'OPEN',
      ownerName: 'Faith Chebet (Service Desk / SOC)',
      slaRemainingMins: 30,
      slaState: 'ON_TRACK',
      sourceAlertId: exc.id,
      openedAt: new Date().toISOString(),
      timeline: [
        {
          timestamp: new Date().toISOString(),
          actor: user.fullName,
          action: 'DSFC_EXCEPTION_ESCALATED',
          detail: `${exc.reason} (Next action: ${exc.nextAction})`,
        },
      ],
    };
    this.state.incidents.unshift(incident);
    exc.linkedIncidentNo = incNo;

    this.appendOutbox(user.tenantId, 'ops.incident.opened', 'SOC_INCIDENT', incident.id, correlationId);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'DSFC_EXCEPTION_ESCALATED_TO_SOC',
      entityType: 'DAILY_CLOSE',
      entityId: close.id,
      correlationId,
      reasonCode: 'EMP_CROSS_MODULE_LINKAGE',
      beforeState: { exceptionId: exc.id },
      afterState: { linkedIncidentNo: incNo },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Escalated DSFC exception ${exc.id} (${exc.category}) to SOC incident ${incNo}.`,
    });
    return { close, incident };
  }

  issueQueueTicket(
    user: SyntheticUser,
    body: { servicePointId: string; priority?: QueueTicket['priority']; priorityReason?: string; staffInternalNote?: string },
    correlationId: string
  ): QueueTicket {
    this.requirePermission(user, 'queue.serve', correlationId, 'QUEUE_TICKET', 'NEW');
    const sp = this.state.servicePoints.find(
      (s) => s.id === body.servicePointId && s.tenantId === user.tenantId
    );
    if (!sp) throw new DomainError(404, 'NOT_FOUND', 'Service point not found.');
    const countForPoint =
      this.state.queueTickets.filter((q) => q.tenantId === user.tenantId && q.servicePointId === sp.id)
        .length + 1;
    const prefix = sp.code.split('-')[0];
    const tokenNumber = `${prefix}-${String(13 + countForPoint).padStart(3, '0')}`;

    const ticket: QueueTicket = {
      id: `qt-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      servicePointId: sp.id,
      servicePointName: sp.name,
      tokenNumber,
      businessDate: new Date().toISOString().slice(0, 10),
      state: 'WAITING',
      priority: body.priority || 'STANDARD',
      priorityReason: body.priorityReason,
      staffInternalNote:
        body.staffInternalNote?.trim() || 'Standard service inquiry (excluded from public screen).',
      issuedAt: new Date().toISOString(),
    };
    this.state.queueTickets.push(ticket);
    this.appendOutbox(
      user.tenantId,
      'queue.ticket.created',
      'QUEUE_TICKET',
      ticket.id,
      correlationId
    );
    return ticket;
  }

  transitionQueueTicket(
    user: SyntheticUser,
    ticketId: string,
    nextState: QueueTicket['state'],
    disposition: string | undefined,
    correlationId: string
  ): QueueTicket {
    this.requirePermission(user, 'queue.serve', correlationId, 'QUEUE_TICKET', ticketId);
    const ticket = this.state.queueTickets.find(
      (q) => q.id === ticketId && q.tenantId === user.tenantId
    );
    if (!ticket) throw new DomainError(404, 'NOT_FOUND', 'Queue ticket not found.');
    const allowed: Record<QueueTicket['state'], QueueTicket['state'][]> = {
      WAITING: ['CALLED', 'DEFERRED', 'CANCELLED'],
      CALLED: ['SERVING', 'DEFERRED', 'CANCELLED'],
      SERVING: ['COMPLETED', 'TRANSFERRED', 'DEFERRED'],
      DEFERRED: ['CALLED', 'CANCELLED'],
      TRANSFERRED: ['CALLED', 'COMPLETED'],
      COMPLETED: [],
      CANCELLED: [],
    };
    if (!allowed[ticket.state].includes(nextState)) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Invalid queue state transition: ${ticket.state} -> ${nextState} (QUE-003).`
      );
    }
    const prev = ticket.state;
    ticket.state = nextState;
    if (nextState === 'CALLED') ticket.calledAt = new Date().toISOString();
    if (['COMPLETED', 'CANCELLED', 'TRANSFERRED'].includes(nextState)) {
      ticket.completedAt = new Date().toISOString();
      ticket.disposition = disposition || `Marked ${nextState}`;
    }
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'QUEUE_TICKET_TRANSITION',
      entityType: 'QUEUE_TICKET',
      entityId: ticket.id,
      correlationId,
      reasonCode: nextState,
      beforeState: { state: prev },
      afterState: { state: nextState },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `Queue token ${ticket.tokenNumber} moved ${prev} -> ${nextState}.`,
    });
    return ticket;
  }

  ingestSyntheticAlert(
    user: SyntheticUser,
    body: { serviceCode: string; title: string; severity: SocIncident['severity'] },
    correlationId: string
  ): SocIncident {
    this.requirePermission(user, 'ops.write', correlationId, 'SOC_INCIDENT', 'ALERT');
    const alertId = `ALRT-${Math.floor(1000 + Math.random() * 8999)}`;
    const inc: SocIncident = {
      id: `inc-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      incidentNo: `INC-2026-${Math.floor(100 + Math.random() * 899)}`,
      title: body.title.trim(),
      serviceCode: body.serviceCode || 'PAY-WEBHOOK-INGEST',
      severity: body.severity || 'SEV-2',
      status: 'OPEN',
      ownerName: user.fullName,
      slaRemainingMins: body.severity === 'SEV-1' ? 15 : body.severity === 'SEV-2' ? 30 : 240,
      slaState: 'ON_TRACK',
      sourceAlertId: alertId,
      openedAt: new Date().toISOString(),
      timeline: [
        {
          timestamp: new Date().toISOString(),
          actor: 'SOC Telemetry',
          action: 'ALERT_INGESTED',
          detail: `Synthetic alert ${alertId} created linked incident candidate (SPR1-010).`,
        },
      ],
    };
    this.state.incidents.unshift(inc);
    this.appendOutbox(user.tenantId, 'ops.incident.opened', 'SOC_INCIDENT', inc.id, correlationId);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'SYSTEM',
      actorId: user.id,
      actorRole: user.role,
      action: 'SOC_ALERT_INCIDENT_CREATED',
      entityType: 'SOC_INCIDENT',
      entityId: inc.id,
      correlationId,
      reasonCode: inc.severity,
      beforeState: {},
      afterState: { incidentNo: inc.incidentNo, sourceAlertId: alertId },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `Ingested synthetic alert ${alertId} -> created ${inc.incidentNo} (${inc.severity}).`,
    });
    return inc;
  }

  transitionIncident(
    user: SyntheticUser,
    incidentId: string,
    nextStatus: SocIncident['status'],
    detail: string,
    correlationId: string
  ): SocIncident {
    this.requirePermission(user, 'ops.write', correlationId, 'SOC_INCIDENT', incidentId);
    const inc = this.state.incidents.find(
      (i) => i.id === incidentId && i.tenantId === user.tenantId
    );
    if (!inc) throw new DomainError(404, 'NOT_FOUND', 'Incident not found.');
    const allowed: Record<SocIncident['status'], SocIncident['status'][]> = {
      OPEN: ['INVESTIGATING', 'MITIGATED'],
      INVESTIGATING: ['MITIGATED', 'RESOLVED'],
      MITIGATED: ['RESOLVED', 'INVESTIGATING'],
      RESOLVED: [],
    };
    if (!allowed[inc.status].includes(nextStatus)) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Invalid incident transition: ${inc.status} -> ${nextStatus} (SPR1-007).`
      );
    }
    const prev = inc.status;
    inc.status = nextStatus;
    inc.timeline.push({
      timestamp: new Date().toISOString(),
      actor: user.fullName,
      action: `STATUS_${nextStatus}`,
      detail: detail?.trim() || `Transitioned ${prev} -> ${nextStatus}.`,
    });
    return inc;
  }

  proposeChange(
    user: SyntheticUser,
    body: {
      title: string;
      affectedService: string;
      riskLevel: SocChangeRequest['riskLevel'];
      testEvidence: string;
      rollbackPlan: string;
      maintenanceWindow: string;
    },
    correlationId: string
  ): SocChangeRequest {
    this.requirePermission(user, 'ops.write', correlationId, 'SOC_CHANGE', 'NEW');
    const chg: SocChangeRequest = {
      id: `chg-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      changeNo: `CHG-2026-${Math.floor(100 + Math.random() * 899)}`,
      title: body.title.trim(),
      affectedService: body.affectedService,
      riskLevel: body.riskLevel || 'MEDIUM',
      testEvidence: body.testEvidence.trim() || 'Contract & regression tests passed.',
      rollbackPlan: body.rollbackPlan.trim() || 'Restore previous config snapshot.',
      maintenanceWindow: body.maintenanceWindow.trim() || '19:00–19:30 EAT',
      requesterId: user.id,
      requesterName: user.fullName,
      status: 'PROPOSED',
    };
    this.state.changes.unshift(chg);
    return chg;
  }

  decideChange(
    user: SyntheticUser,
    changeId: string,
    decision: 'APPROVED' | 'REJECTED',
    correlationId: string
  ): SocChangeRequest {
    const chg = this.state.changes.find(
      (c) => c.id === changeId && c.tenantId === user.tenantId
    );
    if (!chg) throw new DomainError(404, 'NOT_FOUND', 'Change request not found.');
    if (chg.requesterId === user.id) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'SELF_APPROVAL_CHANGE_DENIED',
        entityType: 'SOC_CHANGE',
        entityId: chg.id,
        correlationId,
        reasonCode: 'MAKER_CHECKER_VIOLATION',
        beforeState: { requesterId: chg.requesterId },
        afterState: { attemptedApproverId: user.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked self-approval of change ${chg.changeNo} by ${user.fullName} (SPR1-011).`,
      });
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: change requester cannot approve their own change (SPR1-011).'
      );
    }
    this.requirePermission(user, 'ops.approve', correlationId, 'SOC_CHANGE', changeId);
    chg.status = decision;
    chg.approverId = user.id;
    chg.approverName = user.fullName;
    chg.decisionAt = new Date().toISOString();
    if (decision === 'APPROVED') {
      this.appendOutbox(user.tenantId, 'ops.change.approved', 'SOC_CHANGE', chg.id, correlationId);
    }
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `SOC_CHANGE_${decision}`,
      entityType: 'SOC_CHANGE',
      entityId: chg.id,
      correlationId,
      reasonCode: 'INDEPENDENT_CHANGE_APPROVAL',
      beforeState: { status: 'PROPOSED' },
      afterState: { status: decision },
      approvalId: chg.id,
      sensitivityClass: 'PUBLIC_OPS',
      summary: `${decision} change ${chg.changeNo} (${chg.title}).`,
    });
    return chg;
  }

  createAssessment(
    user: SyntheticUser,
    body: { classId: string; subjectCode: string; title: string; termLabel: string },
    correlationId: string
  ): Assessment {
    this.requirePermission(user, 'exam.write', correlationId, 'ASSESSMENT', 'NEW');
    const cls = this.state.classes.find(
      (c) => c.id === body.classId && c.tenantId === user.tenantId
    );
    if (!cls) throw new DomainError(404, 'NOT_FOUND', 'Class not found.');
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(cls.id)) {
      throw new DomainError(403, 'FORBIDDEN', 'Teacher is not assigned to this class.');
    }
    const subject = EXAM_SUBJECTS.find((s) => s.code === body.subjectCode);
    if (!subject) throw new DomainError(400, 'VALIDATION_FAILED', 'Unknown examination subject.');
    if (!(EXAM_TITLES as readonly string[]).includes(body.title)) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Unknown examination.');
    }
    if (!(EXAM_TERM_LABELS as readonly string[]).includes(body.termLabel)) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Unknown academic term.');
    }

    const existing = this.state.assessments.find(
      (a) =>
        a.tenantId === user.tenantId &&
        a.classId === cls.id &&
        a.subjectCode === subject.code &&
        a.title === body.title &&
        a.termLabel === body.termLabel
    );
    if (existing) return existing;

    const created: Assessment = {
      id: `asm-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      schoolId: cls.schoolId,
      classId: cls.id,
      className: cls.name,
      subjectCode: subject.code,
      subjectName: subject.name,
      termLabel: body.termLabel,
      title: body.title,
      maxScore: 100,
      rulesVersion: DEFAULT_CBE_RULES_VERSION,
      status: 'OPEN',
    };
    this.state.assessments.push(created);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'ASSESSMENT_CREATED',
      entityType: 'ASSESSMENT',
      entityId: created.id,
      correlationId,
      reasonCode: created.rulesVersion,
      beforeState: null,
      afterState: { classId: cls.id, subjectCode: subject.code, title: body.title },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Created ${subject.code} assessment "${body.title}" for ${cls.name}.`,
    });
    return created;
  }

  recordAssessmentMark(
    user: SyntheticUser,
    body: { assessmentId: string; learnerId: string; score: number },
    correlationId: string
  ): AssessmentResult {
    this.requirePermission(user, 'exam.write', correlationId, 'ASSESSMENT', body.assessmentId);
    const asm = this.state.assessments.find(
      (a) => a.id === body.assessmentId && a.tenantId === user.tenantId
    );
    if (!asm) throw new DomainError(404, 'NOT_FOUND', 'Assessment not found.');
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(asm.classId)) {
      throw new DomainError(403, 'FORBIDDEN', 'Teacher is not assigned to this assessment class.');
    }
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    const score = Number(body.score);
    if (Number.isNaN(score) || score < 0 || score > asm.maxScore) {
      throw new DomainError(400, 'VALIDATION_FAILED', `Score must be between 0 and ${asm.maxScore}.`);
    }

    const grade =
      score >= 80
        ? 'A'
        : score >= 75
          ? 'A-'
          : score >= 70
            ? 'B+'
            : score >= 65
              ? 'B'
              : score >= 55
                ? 'C+'
                : 'C';
    const cbcLevel =
      score >= 75
        ? 'Exceeding Expectations (EE)'
        : score >= 50
          ? 'Meeting Expectations (ME)'
          : 'Approaching Expectations (AE)';

    const existing = this.state.assessmentResults.find(
      (r) => r.assessmentId === asm.id && r.learnerId === learner.id && r.tenantId === user.tenantId
    );
    if (existing) {
      const prevScore = existing.score;
      existing.score = score;
      existing.grade = grade;
      existing.cbcLevel = cbcLevel;
      existing.recordedBy = user.fullName;
      existing.recordedAt = new Date().toISOString();
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'ASSESSMENT_MARK_UPDATED',
        entityType: 'ASSESSMENT_RESULT',
        entityId: existing.id,
        correlationId,
        reasonCode: asm.rulesVersion,
        beforeState: { score: prevScore },
        afterState: { score, grade },
        sensitivityClass: 'CHILD_SENSITIVE',
        summary: `Updated ${asm.subjectCode} score for ${learner.learnerNumber} to ${score}/${asm.maxScore} (${grade}).`,
      });
      return existing;
    }

    const created: AssessmentResult = {
      id: `res-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      assessmentId: asm.id,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      score,
      grade,
      cbcLevel,
      recordedBy: user.fullName,
      recordedAt: new Date().toISOString(),
    };
    this.state.assessmentResults.push(created);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'ASSESSMENT_MARK_RECORDED',
      entityType: 'ASSESSMENT_RESULT',
      entityId: created.id,
      correlationId,
      reasonCode: asm.rulesVersion,
      beforeState: {},
      afterState: { score, grade },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Recorded ${asm.subjectCode} score for ${learner.learnerNumber}: ${score}/${asm.maxScore} (${grade}).`,
    });
    return created;
  }

  createLeaveRequest(
    user: SyntheticUser,
    body: { leaveType: LeaveRequest['leaveType']; startDate: string; endDate: string; daysRequested: number; reason: string },
    correlationId: string
  ): LeaveRequest {
    this.requirePermission(user, 'hr.write', correlationId, 'LEAVE_REQUEST', 'NEW');
    const days = Number(body.daysRequested || 1);
    if (days <= 0) throw new DomainError(400, 'VALIDATION_FAILED', 'Leave days must be positive.');
    const staffRec = this.state.staff.find((s) => s.id === user.id && s.tenantId === user.tenantId);
    const reqObj: LeaveRequest = {
      id: `lv-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      staffId: staffRec?.id || user.id,
      staffName: staffRec?.fullName || user.fullName,
      leaveType: body.leaveType || 'ANNUAL',
      startDate: body.startDate || '2026-12-08',
      endDate: body.endDate || '2026-12-10',
      daysRequested: days,
      reason: body.reason?.trim() || 'Scheduled leave request',
      requesterId: user.id,
      status: 'PENDING',
    };
    this.state.leaveRequests.unshift(reqObj);
    return reqObj;
  }

  decideLeaveRequest(
    user: SyntheticUser,
    leaveId: string,
    decision: 'APPROVED' | 'REJECTED',
    correlationId: string
  ): LeaveRequest {
    const lv = this.state.leaveRequests.find((l) => l.id === leaveId && l.tenantId === user.tenantId);
    if (!lv) throw new DomainError(404, 'NOT_FOUND', 'Leave request not found.');
    if (lv.requesterId === user.id) {
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Self-approval of leave requests is blocked (HR-002).'
      );
    }
    this.requirePermission(user, 'hr.approve', correlationId, 'LEAVE_REQUEST', leaveId);
    lv.status = decision;
    lv.approverName = user.fullName;
    lv.decidedAt = new Date().toISOString();
    if (decision === 'APPROVED') {
      const stf = this.state.staff.find((s) => s.id === lv.staffId && s.tenantId === user.tenantId);
      if (stf) stf.leaveBalanceDays = Math.max(0, stf.leaveBalanceDays - lv.daysRequested);
    }
    return lv;
  }

  recordTripEvent(
    user: SyntheticUser,
    body: { routeId: string; eventType: TripEvent['eventType']; learnerCount: number; note: string },
    correlationId: string
  ): TripEvent {
    this.requirePermission(user, 'transport.write', correlationId, 'TRANSPORT_TRIP', body.routeId);
    const route = this.state.transportRoutes.find(
      (r) => r.id === body.routeId && r.tenantId === user.tenantId
    );
    if (!route) throw new DomainError(404, 'NOT_FOUND', 'Transport route not found.');
    const count = Number(body.learnerCount);
    if (count > route.capacity) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Supervised count (${count}) exceeds licensed vehicle capacity (${route.capacity}) (TRN-001).`
      );
    }
    const evt: TripEvent = {
      id: `trp-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      routeId: route.id,
      routeName: route.name,
      eventType: body.eventType || 'AFTERNOON_DROPOFF',
      learnerCount: count,
      supervisorName: user.fullName,
      recordedAt: new Date().toISOString(),
      note: body.note?.trim() || 'Supervised checkpoint logged (no continuous child GPS).',
    };
    this.state.tripEvents.unshift(evt);
    return evt;
  }

  dispatchGuardianMessage(
    user: SyntheticUser,
    body: { templateCode: string; learnerId: string },
    correlationId: string
  ): MessageDelivery {
    this.requirePermission(user, 'comms.send', correlationId, 'COMMUNICATION', body.templateCode);
    const tpl = this.state.messageTemplates.find(
      (t) => t.code === body.templateCode && t.tenantId === user.tenantId
    );
    if (!tpl) throw new DomainError(404, 'NOT_FOUND', 'Approved message template not found.');
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner || learner.guardians.length === 0) {
      throw new DomainError(404, 'NOT_FOUND', 'Learner or verified guardian not found.');
    }
    const g = learner.guardians[0];
    const hasPurposeConsent =
      g.authorityStatus === 'VERIFIED' &&
      (tpl.purpose === 'FEE_ADMINISTRATION'
        ? g.consentPurpose.toLowerCase().includes('fee')
        : g.consentPurpose.toLowerCase().includes('transport') ||
          g.consentPurpose.toLowerCase().includes('academic'));

    const delivery: MessageDelivery = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      templateCode: tpl.code,
      channel: tpl.channel,
      purpose: tpl.purpose,
      recipientMasked: `${g.maskedPhone} (${g.consentPurpose})`,
      consentVerified: hasPurposeConsent,
      status: hasPurposeConsent ? 'DELIVERED' : 'SUPPRESSED_NO_CONSENT',
      dispatchedAt: new Date().toISOString(),
      providerNote: hasPurposeConsent
        ? 'Dispatched cleanly; sensitive balances & names masked in delivery log (COM-005).'
        : `Suppressed per COM-003: guardian consent (${g.consentPurpose}) does not cover ${tpl.purpose}.`,
    };
    this.state.messageDeliveries.unshift(delivery);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: hasPurposeConsent ? 'MESSAGE_DISPATCHED' : 'MESSAGE_SUPPRESSED_CONSENT',
      entityType: 'COMMUNICATION',
      entityId: delivery.id,
      correlationId,
      reasonCode: tpl.purpose,
      beforeState: {},
      afterState: { status: delivery.status, templateCode: tpl.code },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `${delivery.status} for ${tpl.code} (${g.maskedPhone}).`,
    });
    return delivery;
  }

  queryVirtualAssistantDirect(user: SyntheticUser, prompt: string, correlationId: string) {
    const q = prompt.trim().toLowerCase();
    const tId = user.tenantId;
    const tenant = this.state.tenants.find((t) => t.id === tId);
    const schools = this.state.schools.filter((s) => s.tenantId === tId);

    if (q.includes('student') || q.includes('learner') || q.includes('enrol')) {
      this.requirePermission(user, 'learner.read', correlationId, 'VIRTUAL_ASSISTANT', 'STUDENT_COUNT');
      const all = this.state.learners.filter((l) => l.tenantId === tId);
      const active = all.filter((l) => l.enrolmentStatus === 'ACTIVE').length;
      const transferred = all.filter((l) => l.enrolmentStatus === 'TRANSFERRED').length;
      return {
        mode: 'DIRECT_QUERY' as const,
        title: 'Tenant-Scoped Enrolment Summary',
        answer: `${tenant?.name} currently has ${active} ACTIVE learners and ${transferred} TRANSFERRED record(s) across ${this.state.classes.filter((c) => c.tenantId === tId).length} classes.`,
        sources: ['learners', 'enrolments', 'class_memberships'],
      };
    }

    if (q.includes('fee') || q.includes('balance') || q.includes('finance') || q.includes('dsfc') || q.includes('kpi')) {
      this.requirePermission(user, 'finance.read', correlationId, 'VIRTUAL_ASSISTANT', 'FEE_SUMMARY');
      const invoices = this.state.invoices.filter((i) => i.tenantId === tId);
      const outstandingCents = invoices.reduce((acc, i) => acc + toCents(i.balanceAmount), 0);
      const close = this.state.dailyCloses.find((d) => d.tenantId === tId);
      return {
        mode: 'DIRECT_QUERY' as const,
        title: 'Fee & Daily Close (DSFC) Snapshot',
        answer: `Outstanding student fee balance is KES ${fromCents(outstandingCents)} across ${invoices.length} invoice(s). Today's DSFC (${close?.closeDate ?? 'N/A'}) is in ${close?.state ?? 'OPEN'} state with KES ${close?.summary.providerConfirmedTotal ?? '0.00'} provider-confirmed, KES ${close?.summary.unmatchedVarianceTotal ?? '0.00'} unmatched variance, and KES ${close?.summary.unallocatedReceiptsTotal ?? '0.00'} in unallocated suspense.`,
        sources: ['invoices', 'receipts', 'daily_close_runs'],
      };
    }

    if (q.includes('bus') || q.includes('transport') || q.includes('route')) {
      this.requirePermission(user, 'transport.read', correlationId, 'VIRTUAL_ASSISTANT', 'TRANSPORT');
      const routes = this.state.transportRoutes.filter((r) => r.tenantId === tId && r.status === 'ACTIVE');
      const totalAssigned = routes.reduce((acc, r) => acc + r.assignedLearners, 0);
      return {
        mode: 'DIRECT_QUERY' as const,
        title: 'Active Vehicles & Supervised Transport Routes',
        answer: `${routes.length} active route(s) serving ${totalAssigned} assigned learners: ${routes.map((r) => `${r.routeCode} (${r.vehicleReg}, ${r.assignedLearners}/${r.capacity} seats)`).join('; ')}. Event-based check-ins only (no continuous child GPS).`,
        sources: ['transport_routes', 'trip_events'],
      };
    }

    if (q.includes('session') || q.includes('term') || q.includes('academic') || q.includes('calendar')) {
      const sch = schools[0];
      return {
        mode: 'DIRECT_QUERY' as const,
        title: 'Academic Session & Term Setup',
        answer: sch
          ? `Active configuration for ${sch.name}: Academic Year ${sch.activeTerm.academicYear}, ${sch.activeTerm.termName} (${sch.activeTerm.startDate} to ${sch.activeTerm.endDate}).`
          : 'No school configured in active tenant.',
        sources: ['schools', 'academic_years'],
      };
    }

    // Default: System Health / SOC summary
    const openInc = this.state.incidents.filter((i) => i.tenantId === tId && i.status !== 'RESOLVED').length;
    const missingRegs = this.state.registers.filter((r) => r.tenantId === tId && r.status === 'MISSING_REGISTER').length;
    const pendingChanges = this.state.changes.filter((c) => c.tenantId === tId && c.status === 'PROPOSED').length;
    return {
      mode: 'DIRECT_QUERY' as const,
      title: 'Operational & SOC Health Summary',
      answer: `${tenant?.name} operational posture: ${openInc} open SOC incident(s), ${pendingChanges} change request(s) awaiting maker-checker approval, and ${missingRegs} missing class register(s) (marked missing, not learner absence).`,
      sources: ['soc_incidents', 'soc_changes', 'attendance_registers'],
    };
  }

  getAccessOverview(user: SyntheticUser, correlationId: string) {
    const tId = user.tenantId;
    const users = this.state.users.filter((u) => u.tenantId === tId);
    const roleMatrix = (Object.keys(ROLE_PERMISSIONS) as RoleCode[]).map((role) => ({
      role,
      permissions: ROLE_PERMISSIONS[role],
    }));

    const canReadLearners = this.hasPermission(user.role, 'learner.read');
    const guardianVerifications = canReadLearners
      ? this.listLearners(user, correlationId).flatMap((l) =>
          l.guardians.map((g) => ({
            learnerId: l.id,
            learnerNumber: l.learnerNumber,
            learnerName: `${l.firstName} ${l.lastName}`,
            className: l.className,
            guardianId: g.guardianId,
            fullName: g.fullName,
            relationship: g.relationship,
            authorityStatus: g.authorityStatus,
            evidenceRef: g.evidenceRef,
            maskedPhone: g.maskedPhone,
            consentPurpose: g.consentPurpose,
          }))
        )
      : null;

    return {
      users,
      roleMatrix,
      guardianVerifications,
      totalRoles: roleMatrix.length,
    };
  }

  verifyGuardianAuthority(
    user: SyntheticUser,
    learnerId: string,
    guardianId: string,
    body: { authorityStatus: 'VERIFIED' | 'REVOKED'; evidenceRef: string },
    correlationId: string
  ) {
    this.requirePermission(user, 'learner.write', correlationId, 'GUARDIAN_AUTHORITY', guardianId);
    const learner = this.state.learners.find(
      (l) => l.id === learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found in tenant.');
    const guardian = learner.guardians.find((g) => g.guardianId === guardianId);
    if (!guardian) throw new DomainError(404, 'NOT_FOUND', 'Guardian link not found.');
    const prev = guardian.authorityStatus;
    guardian.authorityStatus = body.authorityStatus;
    if (body.evidenceRef?.trim()) {
      guardian.evidenceRef = body.evidenceRef.trim();
    }
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `GUARDIAN_AUTHORITY_${body.authorityStatus}`,
      entityType: 'GUARDIAN_AUTHORITY',
      entityId: guardian.guardianId,
      correlationId,
      reasonCode: 'IDENTITY_AUTHORITY_REVIEW',
      beforeState: { authorityStatus: prev },
      afterState: { authorityStatus: guardian.authorityStatus, evidenceRef: guardian.evidenceRef },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `${body.authorityStatus} guardian ${guardian.fullName} for ${learner.learnerNumber} (Ref: ${guardian.evidenceRef}).`,
    });
    return guardian;
  }

  getSettings(user: SyntheticUser): TenantSettings {
    const existing = this.state.tenantSettings.find((s) => s.tenantId === user.tenantId);
    if (existing) return existing;
    return {
      tenantId: user.tenantId,
      academicYear: '2026',
      termName: 'Term 3 — 2026',
      termStartDate: '2026-09-01',
      termEndDate: '2026-11-27',
      dsfcCutoffTime: '17:00 EAT',
      carryForwardMaxHours: 24,
      gradingRulesVersion: 'CBE-2026.3',
      aiDefaultEnabled: false,
      updatedBy: user.fullName,
      updatedAt: new Date().toISOString(),
    };
  }

  updateSettings(
    user: SyntheticUser,
    body: Partial<TenantSettings>,
    correlationId: string
  ): TenantSettings {
    this.requirePermission(user, 'school.write', correlationId, 'TENANT_SETTINGS', user.tenantId);
    const settings = this.getSettings(user);
    const prev = { ...settings };
    if (body.academicYear?.trim()) settings.academicYear = body.academicYear.trim();
    if (body.termName?.trim()) settings.termName = body.termName.trim();
    if (body.termStartDate?.trim()) settings.termStartDate = body.termStartDate.trim();
    if (body.termEndDate?.trim()) settings.termEndDate = body.termEndDate.trim();
    if (body.dsfcCutoffTime?.trim()) settings.dsfcCutoffTime = body.dsfcCutoffTime.trim();
    if (typeof body.carryForwardMaxHours === 'number' && body.carryForwardMaxHours >= 1) {
      settings.carryForwardMaxHours = Math.min(72, body.carryForwardMaxHours);
    }
    if (body.gradingRulesVersion?.trim()) {
      settings.gradingRulesVersion = body.gradingRulesVersion.trim();
    }
    if (typeof body.aiDefaultEnabled === 'boolean') {
      settings.aiDefaultEnabled = body.aiDefaultEnabled;
    }
    settings.updatedBy = user.fullName;
    settings.updatedAt = new Date().toISOString();

    // Sync active school term metadata
    this.state.schools
      .filter((s) => s.tenantId === user.tenantId)
      .forEach((sch) => {
        sch.activeTerm = {
          academicYear: settings.academicYear,
          termName: settings.termName,
          startDate: settings.termStartDate,
          endDate: settings.termEndDate,
        };
      });

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'TENANT_SETTINGS_UPDATED',
      entityType: 'TENANT_SETTINGS',
      entityId: user.tenantId,
      correlationId,
      reasonCode: 'ADMINISTRATIVE_CONFIGURATION',
      beforeState: { termName: prev.termName, dsfcCutoffTime: prev.dsfcCutoffTime },
      afterState: { termName: settings.termName, dsfcCutoffTime: settings.dsfcCutoffTime },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `Updated academic/DSFC settings for tenant (${settings.academicYear} / ${settings.termName}, cutoff ${settings.dsfcCutoffTime}).`,
    });
    return settings;
  }

  getReportsOverview(user: SyntheticUser, correlationId: string) {
    const tId = user.tenantId;
    const canLearners = this.hasPermission(user.role, 'learner.read');
    const canFinance = this.hasPermission(user.role, 'finance.read');
    const canExams = this.hasPermission(user.role, 'exam.read');
    const canHr = this.hasPermission(user.role, 'hr.read');
    const canTransport = this.hasPermission(user.role, 'transport.read');
    const canComms = this.hasPermission(user.role, 'comms.read');

    const learners = canLearners ? this.listLearners(user, correlationId) : null;
    const staff = canHr ? this.state.staff.filter((s) => s.tenantId === tId) : null;
    const leaveRequests = canHr
      ? this.state.leaveRequests.filter((l) => l.tenantId === tId)
      : null;
    const receipts = canFinance
      ? this.state.receipts.filter((r) => r.tenantId === tId)
      : null;
    const invoices = canFinance
      ? this.state.invoices.filter((i) => i.tenantId === tId)
      : null;
    const assessments = canExams
      ? this.state.assessments.filter((a) => a.tenantId === tId)
      : null;
    const results = canExams
      ? this.state.assessmentResults.filter((r) => r.tenantId === tId)
      : null;
    const transportRoutes = canTransport
      ? this.state.transportRoutes.filter((r) => r.tenantId === tId)
      : null;
    const tripEvents = canTransport
      ? this.state.tripEvents.filter((e) => e.tenantId === tId)
      : null;
    const deliveries = canComms
      ? this.state.messageDeliveries.filter((d) => d.tenantId === tId)
      : null;

    return {
      generatedAt: new Date().toISOString(),
      tenantName: this.state.tenants.find((t) => t.id === tId)?.name ?? '',
      permissions: {
        canLearners,
        canFinance,
        canExams,
        canHr,
        canTransport,
        canComms,
      },
      students: learners,
      staff,
      leaveRequests,
      receipts,
      invoices,
      assessments,
      results,
      transportRoutes,
      tripEvents,
      deliveries,
    };
  }

  // Strictly Scoped Parent / Guardian Portal (v1.1 Differentiator)
  getParentPortalOverview(user: SyntheticUser, correlationId: string) {
    this.requirePermission(user, 'parent.portal', correlationId, 'PARENT_PORTAL', user.id);
    const tId = user.tenantId;
    const childIds = user.linkedLearnerIds ?? [];
    const learners = this.state.learners.filter(
      (l) => l.tenantId === tId && childIds.includes(l.id)
    );
    const invoices = this.state.invoices.filter(
      (i) => i.tenantId === tId && childIds.includes(i.learnerId)
    );
    const invoiceNos = new Set(invoices.map((i) => i.invoiceNo));
    const receipts = this.state.receipts
      .filter(
        (r) =>
          r.tenantId === tId &&
          r.allocations.some((a) => invoiceNos.has(a.invoiceNo))
      )
      .map((r) => ({
        id: r.id,
        receiptNo: r.receiptNo,
        providerCode: r.providerCode,
        amount: r.amount,
        allocatedAmount: r.allocatedAmount,
        receiptStatus: r.receiptStatus,
        receivedAt: r.receivedAt,
        allocations: r.allocations.filter((a) => invoiceNos.has(a.invoiceNo)),
      }));

    const attendanceHistory = this.state.registers
      .filter((r) => r.tenantId === tId)
      .flatMap((reg) =>
        reg.events
          .filter((e) => childIds.includes(e.learnerId))
          .map((e) => ({
            id: e.id,
            sessionDate: reg.sessionDate,
            sessionCode: reg.sessionCode,
            className: reg.className,
            learnerId: e.learnerId,
            learnerName: e.learnerName,
            code: e.code,
            recordedAt: e.recordedAt,
          }))
      );

    const results = this.state.assessmentResults
      .filter((r) => r.tenantId === tId && childIds.includes(r.learnerId))
      .map((r) => {
        const asm = this.state.assessments.find((a) => a.id === r.assessmentId);
        return {
          ...r,
          assessmentTitle: asm?.title ?? 'Term Assessment',
          subjectName: asm?.subjectName ?? 'Subject',
          termLabel: asm?.termLabel ?? 'Term 3',
          maxScore: asm?.maxScore ?? 100,
        };
      });

    const servicePoints = this.state.servicePoints.filter((s) => s.tenantId === tId);
    const queueTickets = this.state.queueTickets
      .filter((q) => q.tenantId === tId)
      .slice(-6)
      .map((q) => ({
        id: q.id,
        tokenNumber: q.tokenNumber,
        servicePointName: q.servicePointName,
        state: q.state,
        priority: q.priority,
        issuedAt: q.issuedAt,
      }));

    const deliveries = this.state.messageDeliveries.filter(
      (d) => d.tenantId === tId && d.status === 'DELIVERED'
    );

    const transportRoutes = this.state.transportRoutes
      .filter((r) => r.tenantId === tId && r.status === 'ACTIVE')
      .map((r) => ({
        id: r.id,
        routeCode: r.routeCode,
        name: r.name,
        vehicleReg: r.vehicleReg,
        status: r.status,
      }));

    const childClassIds = new Set(learners.map((l) => l.classId));
    const homework = this.state.homeworkAssignments.filter(
      (h) => h.tenantId === tId && childClassIds.has(h.classId)
    );
    const timetable = this.state.timetableSlots.filter(
      (t) => t.tenantId === tId && childClassIds.has(t.classId)
    );
    const notices = this.state.noticeBoardPosts.filter(
      (n) => n.tenantId === tId && (n.audience === 'ALL' || n.audience === 'PARENTS')
    );
    const calendarEvents = this.state.calendarEvents.filter(
      (c) => c.tenantId === tId && (c.audience === 'ALL_SCHOOL' || c.audience === 'PARENTS')
    );
    const bookLoans = this.state.bookLoans.filter(
      (b) => b.tenantId === tId && childIds.includes(b.borrowerId)
    );
    const boarding = this.state.boardingAllocations.filter(
      (b) => b.tenantId === tId && childIds.includes(b.learnerId)
    );
    const disciplineRecords = this.state.disciplineRecords.filter(
      (d) => d.tenantId === tId && childIds.includes(d.learnerId)
    );
    const clubs = this.state.clubSocieties.filter(
      (c) =>
        c.tenantId === tId &&
        c.memberLearnerIds.some((id) => childIds.includes(id))
    );

    return {
      guardianName: user.fullName,
      linkedLearnerIds: childIds,
      learners,
      invoices,
      receipts,
      attendanceHistory,
      results,
      deliveries,
      servicePoints,
      queueTickets,
      transportRoutes,
      homework,
      timetable,
      notices,
      calendarEvents,
      bookLoans,
      boarding,
      disciplineRecords,
      clubs,
    };
  }

  // Procurement, Stores & Fixed Assets Control
  getProcurementOverview(user: SyntheticUser, correlationId: string) {
    this.requirePermission(user, 'procurement.read', correlationId, 'PROCUREMENT', 'OVERVIEW');
    const tId = user.tenantId;
    return {
      inventoryItems: this.state.inventoryItems.filter((i) => i.tenantId === tId),
      requisitions: this.state.purchaseRequisitions.filter((p) => p.tenantId === tId),
      fixedAssets: this.state.fixedAssets.filter((f) => f.tenantId === tId),
    };
  }

  createPurchaseRequisition(
    user: SyntheticUser,
    body: {
      title: string;
      vendorName: string;
      category: string;
      estimatedAmountKes: string;
      justification: string;
    },
    correlationId: string
  ): PurchaseRequisition {
    this.requirePermission(user, 'procurement.prepare', correlationId, 'PURCHASE_REQUISITION', 'NEW');
    const cents = toCents(body.estimatedAmountKes || '0');
    if (cents <= 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Estimated procurement amount must be positive.');
    }
    if (!body.title?.trim() || !body.vendorName?.trim() || !body.justification?.trim()) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'Title, vendor name, and operational justification are required.'
      );
    }
    const reqObj: PurchaseRequisition = {
      id: `po-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      poNumber: `PO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      title: body.title.trim(),
      vendorName: body.vendorName.trim(),
      category: body.category || 'ACADEMIC',
      estimatedAmountKes: fromCents(cents),
      currency: 'KES',
      justification: body.justification.trim(),
      requesterId: user.id,
      requesterName: user.fullName,
      requestedAt: new Date().toISOString(),
      status: 'PENDING_APPROVAL',
    };
    this.state.purchaseRequisitions.unshift(reqObj);
    this.appendOutbox(
      user.tenantId,
      'procurement.requisition.created',
      'PURCHASE_REQUISITION',
      reqObj.id,
      correlationId
    );
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'PURCHASE_REQUISITION_CREATED',
      entityType: 'PURCHASE_REQUISITION',
      entityId: reqObj.id,
      correlationId,
      reasonCode: 'PROCUREMENT_REQUEST',
      beforeState: {},
      afterState: { poNumber: reqObj.poNumber, amount: reqObj.estimatedAmountKes },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Submitted purchase requisition ${reqObj.poNumber} for KES ${reqObj.estimatedAmountKes} (${reqObj.vendorName}).`,
    });
    return reqObj;
  }

  decidePurchaseRequisition(
    user: SyntheticUser,
    reqId: string,
    decision: 'APPROVED' | 'REJECTED',
    decisionNote: string,
    correlationId: string
  ): PurchaseRequisition {
    const reqObj = this.state.purchaseRequisitions.find(
      (p) => p.id === reqId && p.tenantId === user.tenantId
    );
    if (!reqObj) throw new DomainError(404, 'NOT_FOUND', 'Purchase requisition not found.');
    if (reqObj.status !== 'PENDING_APPROVAL') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Purchase requisition already decided.');
    }
    if (reqObj.requesterId === user.id) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'SELF_APPROVAL_PO_DENIED',
        entityType: 'PURCHASE_REQUISITION',
        entityId: reqObj.id,
        correlationId,
        reasonCode: 'MAKER_CHECKER_VIOLATION',
        beforeState: { requesterId: reqObj.requesterId },
        afterState: { attemptedApproverId: user.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked self-approval of purchase requisition ${reqObj.poNumber} by ${user.fullName} (SEC-005).`,
      });
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: requisition preparer cannot approve their own purchase order (SEC-005).'
      );
    }
    this.requirePermission(user, 'procurement.approve', correlationId, 'PURCHASE_REQUISITION', reqId);
    reqObj.status = decision;
    reqObj.approverId = user.id;
    reqObj.approverName = user.fullName;
    reqObj.decisionNote = decisionNote?.trim() || `${decision} after budget & stores verification.`;
    reqObj.decidedAt = new Date().toISOString();

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `PURCHASE_REQUISITION_${decision}`,
      entityType: 'PURCHASE_REQUISITION',
      entityId: reqObj.id,
      correlationId,
      reasonCode: 'INDEPENDENT_PROCUREMENT_DECISION',
      beforeState: { status: 'PENDING_APPROVAL' },
      afterState: { status: decision },
      approvalId: reqObj.id,
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `${decision} purchase requisition ${reqObj.poNumber} (KES ${reqObj.estimatedAmountKes}).`,
    });
    return reqObj;
  }

  adjustInventoryStock(
    user: SyntheticUser,
    itemId: string,
    body: { delta: number; reason: string },
    correlationId: string
  ): InventoryItem {
    this.requirePermission(user, 'procurement.prepare', correlationId, 'INVENTORY_ITEM', itemId);
    const item = this.state.inventoryItems.find(
      (i) => i.id === itemId && i.tenantId === user.tenantId
    );
    if (!item) throw new DomainError(404, 'NOT_FOUND', 'Inventory item not found.');
    const delta = Math.trunc(Number(body.delta));
    if (!delta || Number.isNaN(delta)) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Non-zero integer stock adjustment required.');
    }
    const nextQty = item.quantityOnHand + delta;
    if (nextQty < 0) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Cannot issue ${Math.abs(delta)} ${item.unit}; only ${item.quantityOnHand} on hand.`
      );
    }
    const prevQty = item.quantityOnHand;
    item.quantityOnHand = nextQty;
    item.lastUpdatedAt = new Date().toISOString();
    item.lastUpdatedBy = user.fullName;

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: delta > 0 ? 'INVENTORY_RESTOCKED' : 'INVENTORY_ISSUED',
      entityType: 'INVENTORY_ITEM',
      entityId: item.id,
      correlationId,
      reasonCode: body.reason?.trim() || 'STORE_LEDGER_MOVEMENT',
      beforeState: { quantityOnHand: prevQty },
      afterState: { quantityOnHand: nextQty },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `${delta > 0 ? 'Received' : 'Issued'} ${Math.abs(delta)} ${item.unit} of ${item.sku} (${prevQty} -> ${nextQty}).`,
    });
    return item;
  }

  // Bookkeeping & Financial Statements Engine (Chart of Accounts, Trial Balance, Income & Balance Sheet)
  getBookkeepingSummary(tenantId: string) {
    const baseAccounts = this.state.chartOfAccounts.filter((c) => c.tenantId === tenantId);
    const tenantJournals = this.state.journals.filter(
      (j) => j.tenantId === tenantId && j.status === 'POSTED'
    );

    const movements = new Map<string, { debitCents: number; creditCents: number; fallbackName: string }>();
    for (const j of tenantJournals) {
      for (const ln of j.lines) {
        const cur = movements.get(ln.accountCode) ?? {
          debitCents: 0,
          creditCents: 0,
          fallbackName: ln.accountName,
        };
        cur.debitCents += toCents(ln.debit || '0.00');
        cur.creditCents += toCents(ln.credit || '0.00');
        movements.set(ln.accountCode, cur);
      }
    }

    const accountMap = new Map<string, ChartAccount>();
    for (const acc of baseAccounts) {
      accountMap.set(acc.code, acc);
    }
    for (const [code, mv] of movements.entries()) {
      if (!accountMap.has(code)) {
        const cls: ChartAccount['classCode'] = code.startsWith('1')
          ? '1000'
          : code.startsWith('2')
            ? '2000'
            : code.startsWith('3')
              ? '3000'
              : code.startsWith('4')
                ? '4000'
                : '5000';
        const classification: ChartAccount['classification'] =
          cls === '1000'
            ? 'ASSETS'
            : cls === '2000'
              ? 'LIABILITIES'
              : cls === '3000'
                ? 'EQUITY'
                : cls === '4000'
                  ? 'REVENUE'
                  : 'EXPENSES';
        accountMap.set(code, {
          id: `coa-dyn-${code}`,
          tenantId,
          code,
          accountName: mv.fallbackName,
          classCode: cls,
          classification,
          description: 'Auto-mapped ledger control account',
          normalSide: cls === '1000' || cls === '5000' ? 'DEBIT' : 'CREDIT',
          openingBalanceKes: '0.00',
          status: 'ACTIVE',
        });
      }
    }

    const accountsWithBalances = Array.from(accountMap.values())
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((acc) => {
        const openingCents = toCents(acc.openingBalanceKes || '0.00');
        const mv = movements.get(acc.code) ?? { debitCents: 0, creditCents: 0, fallbackName: acc.accountName };
        // Signed net balance positive on normalSide, or signed debit-minus-credit
        const netDebitSignedCents =
          acc.normalSide === 'DEBIT'
            ? openingCents + mv.debitCents - mv.creditCents
            : -openingCents + mv.debitCents - mv.creditCents;

        const normalBalanceCents =
          acc.normalSide === 'DEBIT' ? netDebitSignedCents : -netDebitSignedCents;
        const debitSideCents = netDebitSignedCents > 0 ? netDebitSignedCents : 0;
        const creditSideCents = netDebitSignedCents < 0 ? Math.abs(netDebitSignedCents) : 0;

        return {
          ...acc,
          debitMovementKes: fromCents(mv.debitCents),
          creditMovementKes: fromCents(mv.creditCents),
          balanceKes: `${normalBalanceCents < 0 ? '-' : ''}${fromCents(Math.abs(normalBalanceCents))}`,
          balanceCents: normalBalanceCents,
          debitBalanceKes: fromCents(debitSideCents),
          creditBalanceKes: fromCents(creditSideCents),
          debitSideCents,
          creditSideCents,
        };
      });

    const sumClass = (classification: ChartAccount['classification']) =>
      accountsWithBalances
        .filter((a) => a.classification === classification)
        .reduce((acc, a) => acc + a.balanceCents, 0);

    const assetsCents = sumClass('ASSETS');
    const liabilitiesCents = sumClass('LIABILITIES');
    const equityCents = sumClass('EQUITY');
    const revenueCents = sumClass('REVENUE');
    const expensesCents = sumClass('EXPENSES');
    const netSurplusCents = revenueCents - expensesCents;

    const totalDebitCents = accountsWithBalances.reduce((acc, a) => acc + a.debitSideCents, 0);
    const totalCreditCents = accountsWithBalances.reduce((acc, a) => acc + a.creditSideCents, 0);

    return {
      classTotals: {
        ASSETS: fromCents(Math.max(0, assetsCents)),
        LIABILITIES: fromCents(Math.max(0, liabilitiesCents)),
        EQUITY: fromCents(Math.max(0, equityCents)),
        REVENUE: fromCents(Math.max(0, revenueCents)),
        EXPENSES: fromCents(Math.max(0, expensesCents)),
      },
      accounts: accountsWithBalances.map(({ balanceCents: _bc, debitSideCents: _dc, creditSideCents: _cc, ...rest }) => rest),
      trialBalance: {
        rows: accountsWithBalances
          .filter((a) => a.debitSideCents !== 0 || a.creditSideCents !== 0)
          .map((a) => ({
            code: a.code,
            accountName: a.accountName,
            classification: a.classification,
            debitKes: a.debitBalanceKes,
            creditKes: a.creditBalanceKes,
          })),
        totalDebitKes: fromCents(totalDebitCents),
        totalCreditKes: fromCents(totalCreditCents),
        balanced: totalDebitCents === totalCreditCents,
      },
      financialStatements: {
        totalRevenueKes: fromCents(revenueCents),
        totalExpensesKes: fromCents(expensesCents),
        netSurplusKes: `${netSurplusCents < 0 ? '-' : ''}${fromCents(Math.abs(netSurplusCents))}`,
        totalAssetsKes: fromCents(assetsCents),
        totalLiabilitiesKes: fromCents(liabilitiesCents),
        totalEquityAndSurplusKes: fromCents(equityCents + netSurplusCents),
        balanceSheetBalanced: assetsCents === liabilitiesCents + equityCents + netSurplusCents,
      },
    };
  }

  createVotehead(
    user: SyntheticUser,
    body: { name: string; description: string; priority?: number },
    correlationId: string
  ): VoteheadCategory {
    if (
      !this.hasPermission(user.role, 'finance.prepare') &&
      !this.hasPermission(user.role, 'school.write')
    ) {
      throw new DomainError(403, 'FORBIDDEN', 'Permission required to configure voteheads.');
    }
    if (!body.name?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Votehead name is required.');
    }
    const vh: VoteheadCategory = {
      id: `vh-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      name: body.name.trim(),
      description: body.description?.trim() || 'Term fee allocation votehead',
      priority: Math.max(1, Number(body.priority) || this.state.voteheads.filter((v) => v.tenantId === user.tenantId).length + 1),
      status: 'ACTIVE',
    };
    this.state.voteheads.push(vh);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'VOTEHEAD_CREATED',
      entityType: 'VOTEHEAD',
      entityId: vh.id,
      correlationId,
      reasonCode: 'FEE_STRUCTURE_CONFIG',
      beforeState: {},
      afterState: { name: vh.name, priority: vh.priority },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Created revenue votehead ${vh.name} (Priority ${vh.priority}).`,
    });
    return vh;
  }

  createFeeSchedule(
    user: SyntheticUser,
    body: { className: string; termName?: string; tuitionKes: string; mealsKes: string; activityKes: string },
    correlationId: string
  ): FeeSchedule {
    this.requirePermission(user, 'finance.prepare', correlationId, 'FEE_SCHEDULE', 'NEW');
    const tCents = toCents(body.tuitionKes || '0');
    const mCents = toCents(body.mealsKes || '0');
    const aCents = toCents(body.activityKes || '0');
    const totalCents = tCents + mCents + aCents;
    if (totalCents <= 0 || !body.className?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Class group and positive votehead totals required.');
    }
    const school = this.state.schools.find((s) => s.tenantId === user.tenantId);
    const schedule: FeeSchedule = {
      id: `fsch-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      schoolId: school?.id || 'school-1',
      academicYear: school?.activeTerm.academicYear || '2026',
      termName: body.termName?.trim() || school?.activeTerm.termName || 'Term 3 — 2026',
      className: body.className.trim(),
      version: this.state.feeSchedules.filter((f) => f.tenantId === user.tenantId).length + 1,
      status: 'APPROVED',
      lines: [
        { votehead: 'Tuition & Academic Resources', amount: fromCents(tCents), currency: 'KES' },
        { votehead: 'Meals & Kitchen Program', amount: fromCents(mCents), currency: 'KES' },
        { votehead: 'Science Lab & CBE Activity Levy', amount: fromCents(aCents), currency: 'KES' },
      ],
      totalAmount: fromCents(totalCents),
    };
    this.state.feeSchedules.unshift(schedule);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'FEE_SCHEDULE_CREATED',
      entityType: 'FEE_SCHEDULE',
      entityId: schedule.id,
      correlationId,
      reasonCode: 'TERM_FEE_STRUCTURE',
      beforeState: {},
      afterState: { className: schedule.className, totalAmount: schedule.totalAmount },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Created fee structure for ${schedule.className} (${schedule.termName}): KES ${schedule.totalAmount}.`,
    });
    return schedule;
  }

  createFeeWriteOff(
    user: SyntheticUser,
    body: { invoiceId: string; amount: string; reason: string; evidenceRef: string },
    correlationId: string
  ): FeeWriteOffRequest {
    this.requirePermission(user, 'finance.prepare', correlationId, 'FEE_WRITE_OFF', 'NEW');
    const invoice = this.state.invoices.find(
      (i) => i.id === body.invoiceId && i.tenantId === user.tenantId
    );
    if (!invoice) throw new DomainError(404, 'NOT_FOUND', 'Student invoice not found.');
    const cents = toCents(body.amount || '0');
    const balCents = toCents(invoice.balanceAmount);
    if (cents <= 0 || cents > balCents) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Write-off amount must be positive and not exceed remaining balance KES ${invoice.balanceAmount}.`
      );
    }
    if (!body.reason?.trim() || !body.evidenceRef?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Write-off reason and Board/Bursary evidence ref are required.');
    }
    const wo: FeeWriteOffRequest = {
      id: `wo-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      learnerId: invoice.learnerId,
      learnerNumber: invoice.learnerNumber,
      learnerName: invoice.learnerName,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      amount: fromCents(cents),
      currency: 'KES',
      reason: body.reason.trim(),
      evidenceRef: body.evidenceRef.trim(),
      requesterId: user.id,
      requesterName: user.fullName,
      requestedAt: new Date().toISOString(),
      status: 'PENDING_APPROVAL',
    };
    this.state.feeWriteOffs.unshift(wo);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'FEE_WRITE_OFF_REQUESTED',
      entityType: 'FEE_WRITE_OFF',
      entityId: wo.id,
      correlationId,
      reasonCode: 'BURSARY_OR_HARDSHIP_WAIVER',
      beforeState: { balance: invoice.balanceAmount },
      afterState: { requestedWriteOff: wo.amount, status: 'PENDING_APPROVAL' },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Requested fee write-off of KES ${wo.amount} on ${invoice.invoiceNo} (Ref: ${wo.evidenceRef}).`,
    });
    return wo;
  }

  decideFeeWriteOff(
    user: SyntheticUser,
    writeOffId: string,
    decision: 'APPROVED' | 'REJECTED',
    decisionNote: string,
    correlationId: string
  ): FeeWriteOffRequest {
    const wo = this.state.feeWriteOffs.find(
      (w) => w.id === writeOffId && w.tenantId === user.tenantId
    );
    if (!wo) throw new DomainError(404, 'NOT_FOUND', 'Fee write-off request not found.');
    if (wo.status !== 'PENDING_APPROVAL') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Fee write-off request already decided.');
    }
    if (wo.requesterId === user.id) {
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'SELF_APPROVAL_WRITEOFF_DENIED',
        entityType: 'FEE_WRITE_OFF',
        entityId: wo.id,
        correlationId,
        reasonCode: 'MAKER_CHECKER_VIOLATION',
        beforeState: { requesterId: wo.requesterId },
        afterState: { attemptedApproverId: user.id },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Blocked self-approval of fee write-off ${wo.id} by ${user.fullName} (SEC-005).`,
      });
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: requester cannot approve their own fee write-off request (SEC-005).'
      );
    }
    this.requirePermission(user, 'finance.approve', correlationId, 'FEE_WRITE_OFF', writeOffId);

    wo.status = decision;
    wo.approverId = user.id;
    wo.approverName = user.fullName;
    wo.decisionNote = decisionNote?.trim() || `${decision} by independent approver.`;
    wo.decidedAt = new Date().toISOString();

    if (decision === 'APPROVED') {
      const invoice = this.state.invoices.find(
        (i) => i.id === wo.invoiceId && i.tenantId === user.tenantId
      );
      if (invoice) {
        const writeOffCents = toCents(wo.amount);
        const newBalCents = Math.max(0, toCents(invoice.balanceAmount) - writeOffCents);
        const newAllocCents = toCents(invoice.totalAmount) - newBalCents;
        invoice.balanceAmount = fromCents(newBalCents);
        invoice.allocatedAmount = fromCents(newAllocCents);
        invoice.status = newBalCents === 0 ? 'PAID' : 'PARTIAL';
      }
      const jrnId = `jrn-${crypto.randomUUID().slice(0, 8)}`;
      this.state.journals.unshift({
        id: jrnId,
        tenantId: user.tenantId,
        journalNo: `SYN-JRN-WO-${Math.floor(1000 + Math.random() * 8999)}`,
        entryDate: new Date().toISOString().slice(0, 10),
        sourceType: 'FEE_WRITE_OFF',
        sourceRef: wo.invoiceNo,
        description: `Approved fee write-off on ${wo.invoiceNo} (${wo.evidenceRef}): ${wo.reason}`,
        status: 'POSTED',
        postedBy: user.fullName,
        postedAt: new Date().toISOString(),
        totalDebit: wo.amount,
        totalCredit: wo.amount,
        lines: [
          {
            accountCode: '5310',
            accountName: 'Approved Fee Waivers & Write-Offs',
            debit: wo.amount,
            credit: '0.00',
          },
          {
            accountCode: '1210',
            accountName: 'Student Fees Receivable',
            debit: '0.00',
            credit: wo.amount,
          },
        ],
      });
      wo.counterJournalId = jrnId;
    }

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `FEE_WRITE_OFF_${decision}`,
      entityType: 'FEE_WRITE_OFF',
      entityId: wo.id,
      correlationId,
      reasonCode: 'INDEPENDENT_WAIVER_DECISION',
      beforeState: { status: 'PENDING_APPROVAL' },
      afterState: { status: decision, counterJournalId: wo.counterJournalId },
      approvalId: wo.id,
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `${decision} fee write-off ${wo.id} (KES ${wo.amount}) on ${wo.invoiceNo}.`,
    });
    return wo;
  }

  togglePaymentChannel(
    user: SyntheticUser,
    channelId: string,
    correlationId: string
  ): PaymentGatewayChannel {
    if (
      !this.hasPermission(user.role, 'finance.approve') &&
      !this.hasPermission(user.role, 'school.write')
    ) {
      throw new DomainError(403, 'FORBIDDEN', 'Principal or Finance Approver permission required to toggle payment channels.');
    }
    const ch = this.state.paymentChannels.find(
      (c) => c.id === channelId && c.tenantId === user.tenantId
    );
    if (!ch) throw new DomainError(404, 'NOT_FOUND', 'Payment channel not found.');
    const prev = ch.status;
    ch.status = prev === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYMENT_CHANNEL_TOGGLED',
      entityType: 'PAYMENT_CHANNEL',
      entityId: ch.id,
      correlationId,
      reasonCode: 'CHANNEL_GOVERNANCE',
      beforeState: { status: prev },
      afterState: { status: ch.status },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `${ch.methodName} switched ${prev} -> ${ch.status}.`,
    });
    return ch;
  }

  recordSupplierPayment(
    user: SyntheticUser,
    body: {
      supplierId: string;
      bankAccountId: string;
      againstRef: string;
      reference: string;
      amountKes: string;
    },
    correlationId: string
  ): SupplierPayment {
    this.requirePermission(user, 'finance.prepare', correlationId, 'SUPPLIER_PAYMENT', 'NEW');
    const supplier = this.state.suppliers.find(
      (s) => s.id === body.supplierId && s.tenantId === user.tenantId
    );
    if (!supplier) throw new DomainError(404, 'NOT_FOUND', 'Supplier account not found.');
    const bank = this.state.bankAccounts.find(
      (b) => b.id === body.bankAccountId && b.tenantId === user.tenantId
    );
    if (!bank) throw new DomainError(404, 'NOT_FOUND', 'Bank account not found.');
    const cents = toCents(body.amountKes || '0');
    if (cents <= 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Supplier payment amount must be positive.');
    }

    const prevOwed = toCents(supplier.owedKes);
    supplier.owedKes = fromCents(Math.max(0, prevOwed - cents));
    bank.bookBalanceKes = fromCents(Math.max(0, toCents(bank.bookBalanceKes) - cents));

    const journalNo = `SYN-JRN-PAY-${Math.floor(1000 + Math.random() * 8999)}`;
    const amountStr = fromCents(cents);

    this.state.journals.unshift({
      id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      journalNo,
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: 'SUPPLIER_PAYMENT',
      sourceRef: body.reference?.trim() || supplier.name,
      description: `Supplier payment to ${supplier.name} (${body.againstRef?.trim() || 'Account Settlement'}) via ${bank.bankName}`,
      status: 'POSTED',
      postedBy: user.fullName,
      postedAt: new Date().toISOString(),
      totalDebit: amountStr,
      totalCredit: amountStr,
      lines: [
        {
          accountCode: '2010',
          accountName: 'Accounts Payable / Creditors',
          debit: amountStr,
          credit: '0.00',
        },
        {
          accountCode: bank.accountName.toLowerCase().includes('kcb') ? '1010' : '1020',
          accountName: bank.accountName,
          debit: '0.00',
          credit: amountStr,
        },
      ],
    });

    const payment: SupplierPayment = {
      id: `spay-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      paymentDate: new Date().toISOString().slice(0, 10),
      supplierId: supplier.id,
      supplierName: supplier.name,
      againstRef: body.againstRef?.trim() || 'Open Creditor Balance',
      paidFromAccount: bank.bankName,
      reference: body.reference?.trim() || `EFT-${Math.floor(100000 + Math.random() * 899999)}`,
      amountKes: amountStr,
      currency: 'KES',
      journalNo,
      recordedBy: user.fullName,
    };
    this.state.supplierPayments.unshift(payment);

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'SUPPLIER_PAYMENT_RECORDED',
      entityType: 'SUPPLIER_PAYMENT',
      entityId: payment.id,
      correlationId,
      reasonCode: 'CREDITOR_DISBURSEMENT',
      beforeState: { supplierOwed: fromCents(prevOwed) },
      afterState: { supplierOwed: supplier.owedKes, journalNo },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Paid KES ${amountStr} to ${supplier.name} (${payment.reference}, Journal ${journalNo}).`,
    });
    return payment;
  }

  createChartAccount(
    user: SyntheticUser,
    body: {
      code: string;
      accountName: string;
      classCode: ChartAccount['classCode'];
      description: string;
    },
    correlationId: string
  ): ChartAccount {
    if (
      !this.hasPermission(user.role, 'finance.prepare') &&
      !this.hasPermission(user.role, 'finance.approve')
    ) {
      throw new DomainError(403, 'FORBIDDEN', 'Finance permission required to add chart of accounts.');
    }
    const code = body.code?.trim();
    if (!code || !/^\d{4}$/.test(code) || !body.accountName?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Valid 4-digit account code and name required.');
    }
    if (this.state.chartOfAccounts.some((c) => c.tenantId === user.tenantId && c.code === code)) {
      throw new DomainError(409, 'VALIDATION_FAILED', `Account code ${code} already exists in chart.`);
    }
    const clsMap: Record<ChartAccount['classCode'], ChartAccount['classification']> = {
      '1000': 'ASSETS',
      '2000': 'LIABILITIES',
      '3000': 'EQUITY',
      '4000': 'REVENUE',
      '5000': 'EXPENSES',
    };
    const classCode = body.classCode || '5000';
    const acc: ChartAccount = {
      id: `coa-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      code,
      accountName: body.accountName.trim(),
      classCode,
      classification: clsMap[classCode] || 'EXPENSES',
      description: body.description?.trim() || 'Institutional ledger account',
      normalSide: classCode === '1000' || classCode === '5000' ? 'DEBIT' : 'CREDIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    };
    this.state.chartOfAccounts.push(acc);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'CHART_ACCOUNT_CREATED',
      entityType: 'CHART_OF_ACCOUNTS',
      entityId: acc.id,
      correlationId,
      reasonCode: 'LEDGER_STRUCTURE_EXPANSION',
      beforeState: {},
      afterState: { code: acc.code, accountName: acc.accountName, classification: acc.classification },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Added COA account ${acc.code} — ${acc.accountName} (${acc.classification}).`,
    });
    return acc;
  }

  createFixedAsset(
    user: SyntheticUser,
    body: {
      assetTag: string;
      name: string;
      category: string;
      location: string;
      acquisitionDate: string;
      purchaseCostKes: string;
      netBookValueKes: string;
      condition: FixedAsset['condition'];
    },
    correlationId: string
  ): FixedAsset {
    this.requirePermission(user, 'procurement.prepare', correlationId, 'FIXED_ASSET', 'NEW');
    if (!body.assetTag?.trim() || !body.name?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Asset tag and name are required.');
    }
    const costCents = toCents(body.purchaseCostKes || '0');
    const nbvCents = toCents(body.netBookValueKes || body.purchaseCostKes || '0');
    if (costCents <= 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Asset purchase cost must be positive.');
    }
    const asset: FixedAsset = {
      id: `fa-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      assetTag: body.assetTag.trim().toUpperCase(),
      name: body.name.trim(),
      category: body.category?.trim() || 'FACILITIES',
      location: body.location?.trim() || 'Main Campus',
      acquisitionDate: body.acquisitionDate?.trim() || new Date().toISOString().slice(0, 10),
      purchaseCostKes: fromCents(costCents),
      netBookValueKes: fromCents(nbvCents),
      condition: body.condition || 'GOOD',
      status: 'ACTIVE',
    };
    this.state.fixedAssets.unshift(asset);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'FIXED_ASSET_REGISTERED',
      entityType: 'FIXED_ASSET',
      entityId: asset.id,
      correlationId,
      reasonCode: 'CAPITAL_ASSET_CONTROL',
      beforeState: {},
      afterState: { assetTag: asset.assetTag, purchaseCostKes: asset.purchaseCostKes },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Registered fixed asset ${asset.assetTag} — ${asset.name} (KES ${asset.purchaseCostKes}).`,
    });
    return asset;
  }

  recordAssessmentBatch(
    user: SyntheticUser,
    assessmentId: string,
    entries: Array<{ learnerId: string; score: number }>,
    correlationId: string
  ): AssessmentResult[] {
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'At least one learner score entry is required.');
    }
    const saved: AssessmentResult[] = [];
    for (const item of entries) {
      saved.push(
        this.recordAssessmentMark(
          user,
          { assessmentId, learnerId: item.learnerId, score: item.score },
          correlationId
        )
      );
    }
    return saved;
  }

  approveAcademicTransition(
    user: SyntheticUser,
    batchId: string,
    correlationId: string
  ): AcademicTransitionBatch {
    if (
      !this.hasPermission(user.role, 'attendance.review') &&
      !this.hasPermission(user.role, 'school.write')
    ) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Principal or School Admin authority required to approve cohort academic transition.'
      );
    }
    const batch = this.state.academicTransitions.find(
      (b) => b.id === batchId && b.tenantId === user.tenantId
    );
    if (!batch) throw new DomainError(404, 'NOT_FOUND', 'Academic transition batch not found.');
    if (batch.status === 'COMPLETED') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Transition batch is already completed.');
    }
    if (batch.preparedBy === user.fullName) {
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker violation: preparer cannot self-approve cohort academic transition.'
      );
    }
    batch.status = 'COMPLETED';
    batch.approvedBy = user.fullName;
    batch.executedAt = new Date().toISOString();
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'ACADEMIC_TRANSITION_APPROVED',
      entityType: 'ACADEMIC_TRANSITION',
      entityId: batch.id,
      correlationId,
      reasonCode: 'ANNUAL_COHORT_PROMOTION',
      beforeState: { status: 'PENDING_APPROVAL' },
      afterState: { status: 'COMPLETED', promotedCount: batch.promotedCount },
      approvalId: batch.id,
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Approved academic transition ${batch.fromClassName} -> ${batch.toClassName} (${batch.promotedCount} learners).`,
    });
    return batch;
  }

  recordSubjectAttendanceBatch(
    user: SyntheticUser,
    body: {
      classId: string;
      subjectCode: string;
      subjectName: string;
      sessionDate: string;
      entries: Array<{ learnerId: string; status: AttendanceCode }>;
    },
    correlationId: string
  ): SubjectAttendanceRecord[] {
    if (
      !this.hasPermission(user.role, 'attendance.write') &&
      !this.hasPermission(user.role, 'attendance.review')
    ) {
      throw new DomainError(403, 'FORBIDDEN', 'Permission required to record subject attendance.');
    }
    const cls = this.state.classes.find(
      (c) => c.id === body.classId && c.tenantId === user.tenantId
    );
    if (!cls) throw new DomainError(404, 'NOT_FOUND', 'Class not found in active tenant.');
    if (user.role === 'TEACHER' && !user.assignedClassIds.includes(cls.id)) {
      throw new DomainError(403, 'FORBIDDEN', `Teacher is not assigned to ${cls.name}.`);
    }
    if (!Array.isArray(body.entries) || body.entries.length === 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Subject attendance entries required.');
    }

    const recorded: SubjectAttendanceRecord[] = [];
    for (const entry of body.entries) {
      const learner = this.state.learners.find(
        (l) => l.id === entry.learnerId && l.tenantId === user.tenantId
      );
      if (!learner) continue;
      const existing = this.state.subjectAttendance.find(
        (s) =>
          s.tenantId === user.tenantId &&
          s.classId === cls.id &&
          s.subjectCode === body.subjectCode &&
          s.sessionDate === body.sessionDate &&
          s.learnerId === learner.id
      );
      if (existing) {
        existing.status = entry.status;
        existing.recordedBy = user.fullName;
        existing.recordedAt = new Date().toISOString();
        recorded.push(existing);
      } else {
        const rec: SubjectAttendanceRecord = {
          id: `subatt-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: user.tenantId,
          classId: cls.id,
          className: cls.name,
          subjectCode: body.subjectCode,
          subjectName: body.subjectName,
          sessionDate: body.sessionDate || '2026-11-28',
          learnerId: learner.id,
          learnerNumber: learner.learnerNumber,
          learnerName: `${learner.firstName} ${learner.lastName}`,
          status: entry.status,
          recordedBy: user.fullName,
          recordedAt: new Date().toISOString(),
        };
        this.state.subjectAttendance.unshift(rec);
        recorded.push(rec);
      }
    }

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'SUBJECT_ATTENDANCE_RECORDED',
      entityType: 'SUBJECT_ATTENDANCE',
      entityId: `${cls.id}:${body.subjectCode}`,
      correlationId,
      reasonCode: 'LESSON_ROLL_CALL',
      beforeState: {},
      afterState: { subjectCode: body.subjectCode, count: recorded.length },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Recorded ${body.subjectName} (${body.subjectCode}) attendance for ${cls.name} (${recorded.length} learner(s)).`,
    });
    return recorded;
  }

  getDataPrivacyAudit(tenantId: string): DataPrivacyAuditSummary {
    const tenant = this.state.tenants.find((t) => t.id === tenantId);
    const tenantLearners = this.state.learners.filter((l) => l.tenantId === tenantId);

    // Runtime scanner verifying zero raw child names, unmasked phones, GPS coords, or biometric markers leak into automated payloads
    const containsProhibitedChildData = (payload: string): boolean => {
      const lower = payload.toLowerCase();
      if (/\+254\s?7\d{2}\s?\d{3}\s?\d{3}/.test(payload)) return true;
      if (/\b(latitude|longitude|gps_lat|gps_lng|biometric_template|facial_hash)\b/.test(lower)) {
        return true;
      }
      for (const l of tenantLearners) {
        const fullName = `${l.firstName} ${l.lastName}`.toLowerCase();
        if (fullName.length > 3 && lower.includes(fullName)) return true;
        if (l.learnerNumber && lower.includes(l.learnerNumber.toLowerCase())) return true;
      }
      return false;
    };

    const decisions: DataPrivacyDecisionRecord[] = [];

    // 1. Governed AI Advisory drafts (AI-001..005)
    const aiItems = this.state.aiSuggestions.filter((a) => a.tenantId === tenantId);
    for (const s of aiItems) {
      const hasLeak = containsProhibitedChildData(s.minimisedPayloadPreview);
      decisions.push({
        id: `dpa-ai-${s.id}`,
        occurredAt: s.requestedAt,
        category: 'AI_ADVISORY',
        engineName: `Gemini PII-Minimised Advisory (${s.model})`,
        legalBasisOrPolicy: 'AI-005 / ODPC DPA §30 (Data Minimisation)',
        dataProcessedScope: `Tenant aggregate metrics & operational totals only (${s.useCase}, piiRedacted: true)`,
        prohibitedDataExcluded: !hasLeak,
        exclusionGuarantee: 'Zero learner names, IDs, GPS, biometrics, or guardian contacts sent to model',
        outcome:
          s.status === 'PENDING_HUMAN_REVIEW'
            ? 'ADVISORY_DRAFT_QUEUED'
            : `ADVISORY_${s.status}`,
        humanControl:
          s.status === 'PENDING_HUMAN_REVIEW'
            ? 'Human review mandatory before any operational action'
            : `Reviewed (${s.status}) by ${s.reviewerName || 'Approver'}`,
        referenceId: s.id,
        sanitisedPayloadPreview: s.minimisedPayloadPreview,
      });
    }

    // 2. Consent-gated Guardian Communications (COM-003, COM-005)
    const deliveries = this.state.messageDeliveries.filter((m) => m.tenantId === tenantId);
    for (const m of deliveries) {
      const maskedTarget = m.recipientMasked.split('(')[0]?.trim() || 'MASKED_RECIPIENT';
      const sanitisedPreview = JSON.stringify({
        templateCode: m.templateCode,
        channel: m.channel,
        purpose: m.purpose,
        recipientMasked: maskedTarget,
        consentVerified: m.consentVerified,
        status: m.status,
        childNameAndBalancesMasked: true,
      });
      decisions.push({
        id: `dpa-com-${m.id}`,
        occurredAt: m.dispatchedAt,
        category: 'CONSENT_GATEKEEPER',
        engineName: 'Guardian Consent Gatekeeper',
        legalBasisOrPolicy: 'COM-003 / ODPC DPA §32 (Purpose Limitation)',
        dataProcessedScope: `Template ${m.templateCode} · ${m.purpose} · Masked target ${maskedTarget}`,
        prohibitedDataExcluded: !containsProhibitedChildData(sanitisedPreview),
        exclusionGuarantee: 'Child full names, fee balances, and unmasked phone numbers stripped from logs',
        outcome: m.status,
        humanControl: m.consentVerified
          ? 'Verified guardian purpose-consent enforced'
          : 'Auto-suppressed; requires verified guardian opt-in for this purpose',
        referenceId: m.id,
        sanitisedPayloadPreview: sanitisedPreview,
      });
    }

    // 3. Payment Callback Signature Verifier & Idempotency (FIN-002, SEC-006)
    const webhooks = this.state.webhookInbox.filter((w) => w.tenantId === tenantId);
    for (const w of webhooks) {
      const safeRef = containsProhibitedChildData(w.merchantReference)
        ? '[REDACTED_REF]'
        : w.merchantReference;
      const sanitisedPreview = JSON.stringify({
        providerCode: w.providerCode,
        eventType: w.eventType,
        amountKes: w.amount,
        verificationMethod: w.verificationMethod,
        verified: w.verified,
        processStatus: w.processStatus,
        merchantReference: safeRef,
      });
      decisions.push({
        id: `dpa-wh-${w.id}`,
        occurredAt: w.receivedAt,
        category: 'PAYMENT_WEBHOOK',
        engineName: 'EMP Callback Signature & Idempotency Verifier',
        legalBasisOrPolicy: 'FIN-002 / SEC-006 (CBK Non-Custodial Verification)',
        dataProcessedScope: `${w.providerCode} · ${w.eventType} · KES ${w.amount} · Ref ${safeRef}`,
        prohibitedDataExcluded: !containsProhibitedChildData(sanitisedPreview),
        exclusionGuarantee: 'Non-custodial settlement ref only; zero learner profile lookup on unverified callbacks',
        outcome: w.processStatus,
        humanControl:
          w.processStatus === 'QUARANTINED_INVALID_SIG'
            ? 'Auto-quarantined with zero receipt; linked SOC incident opened for review'
            : 'Deterministic receipt posting; ambiguous refs routed to Bursar suspense',
        referenceId: w.providerEventId,
        sanitisedPayloadPreview: sanitisedPreview,
      });
    }

    // 4. Deterministic CBE Rubric Grading Engine (aggregated by Assessment — zero individual learner rows exposed)
    const tenantAssessments = this.state.assessments.filter((a) => a.tenantId === tenantId);
    const tenantResults = this.state.assessmentResults.filter((r) => r.tenantId === tenantId);
    for (const asm of tenantAssessments) {
      const matched = tenantResults.filter((r) => r.assessmentId === asm.id);
      if (matched.length === 0) continue;
      const latestAt = matched
        .map((m) => m.recordedAt)
        .sort()
        .reverse()[0];
      const sanitisedPreview = JSON.stringify({
        assessmentId: asm.id,
        className: asm.className,
        subjectCode: asm.subjectCode,
        rulesVersion: asm.rulesVersion,
        evaluatedScoreCount: matched.length,
        aiBehavioralProfiling: false,
        individualLearnerNamesOmitted: true,
      });
      decisions.push({
        id: `dpa-cbe-${asm.id}`,
        occurredAt: latestAt,
        category: 'DETERMINISTIC_GRADING',
        engineName: 'CBE Deterministic Rubric Evaluator',
        legalBasisOrPolicy: `ACA-005 / ${asm.rulesVersion} (No Automated Profiling)`,
        dataProcessedScope: `${asm.className} · ${asm.subjectName} (${asm.subjectCode}) · ${matched.length} anonymized score band(s)`,
        prohibitedDataExcluded: true,
        exclusionGuarantee: 'Deterministic mark thresholds only; zero ML profiling or individual PII in audit projection',
        outcome: 'DETERMINISTIC_BANDS_APPLIED',
        humanControl: `Teacher-entered marks; publication controlled by Principal/Admin (${asm.status})`,
        referenceId: asm.id,
        sanitisedPayloadPreview: sanitisedPreview,
      });
    }

    // 5. System & Policy Guardrail Events from append-only audit trail (excluding duplicates of AI/Consent rows)
    const policyEvents = this.state.auditEvents.filter(
      (e) =>
        e.tenantId === tenantId &&
        e.action !== 'AI_SUGGESTION_GENERATED' &&
        e.action !== 'MESSAGE_SUPPRESSED_CONSENT' &&
        (e.actorType === 'SYSTEM' ||
          e.action.includes('DENIED') ||
          e.action.includes('QUARANTINED') ||
          e.action.startsWith('DAILY_CLOSE_'))
    );
    for (const evt of policyEvents) {
      const safeSummary = containsProhibitedChildData(evt.summary)
        ? `${evt.action} on ${evt.entityType} (${evt.reasonCode}) — child identifiers redacted.`
        : evt.summary;
      const sanitisedPreview = JSON.stringify({
        action: evt.action,
        actorType: evt.actorType,
        actorRole: evt.actorRole,
        entityType: evt.entityType,
        reasonCode: evt.reasonCode,
        policyVersion: evt.policyVersion,
        beforeHash: evt.beforeHash,
        afterHash: evt.afterHash,
      });
      decisions.push({
        id: `dpa-pol-${evt.id}`,
        occurredAt: evt.occurredAt,
        category: 'POLICY_GUARDRAIL',
        engineName: evt.action.includes('DAILY_CLOSE')
          ? 'DSFC Non-Forced-Zero Close Verifier'
          : 'RBAC & Maker-Checker Policy Guard',
        legalBasisOrPolicy: `${evt.policyVersion} (${evt.reasonCode})`,
        dataProcessedScope: safeSummary,
        prohibitedDataExcluded: !containsProhibitedChildData(safeSummary),
        exclusionGuarantee: 'Cryptographic state hashes & role claims only; zero learner biometrics or GPS',
        outcome: evt.action,
        humanControl: evt.action.includes('DENIED')
          ? 'Blocked automatically by server-side RBAC / Segregation of Duties'
          : 'Human preparer & independent approver sign-off enforced',
        referenceId: evt.correlationId,
        sanitisedPayloadPreview: sanitisedPreview,
      });
    }

    decisions.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    const aiLeakCount = aiItems.filter((s) =>
      containsProhibitedChildData(s.minimisedPayloadPreview)
    ).length;

    const exclusionMatrix: DataPrivacyExclusionCheck[] = [
      {
        code: 'EXC-001',
        label: 'Continuous Child GPS Tracking',
        regulation: 'Children Act 2022 · LEG-002',
        prohibitedField: 'Real-time geolocation / coordinates',
        recordsProcessedCount: 0,
        enforced: true,
        mechanism: 'Supervised boarding/arrival checkpoint counts only; GPS fields excluded from schema.',
      },
      {
        code: 'EXC-002',
        label: 'Biometrics & Facial Recognition',
        regulation: 'ODPC DPA 2019 §35 · LEG-001',
        prohibitedField: 'Facial vectors / fingerprint templates',
        recordsProcessedCount: 0,
        enforced: true,
        mechanism: 'Teacher-submitted class registers and OIDC staff auth; zero biometric capture.',
      },
      {
        code: 'EXC-003',
        label: 'Raw Learner PII in External AI',
        regulation: 'ODPC DPA 2019 §30 · AI-005',
        prohibitedField: 'Child names, admission IDs, phone numbers',
        recordsProcessedCount: aiLeakCount,
        enforced: aiLeakCount === 0,
        mechanism: 'Server-side redactor supplies only aggregate totals & piiRedacted: true.',
      },
      {
        code: 'EXC-004',
        label: 'Automated Punitive Absence Inference',
        regulation: 'Safeguarding · LPA-004',
        prohibitedField: 'Unmarked register -> truancy label',
        recordsProcessedCount: 0,
        enforced: true,
        mechanism: 'Unmarked sessions isolated as MISSING_REGISTER; never inferred as learner absence.',
      },
      {
        code: 'EXC-005',
        label: 'Autonomous Financial or Status Approvals',
        regulation: 'ODPC §35 Automated Decisions · AI-003',
        prohibitedField: 'AI-approved refunds, closes, or exclusions',
        recordsProcessedCount: 0,
        enforced: true,
        mechanism: 'AI locked to DRAFT advisory; human maker-checker required for all state mutations.',
      },
    ];

    const categoryCounts = {
      AI_ADVISORY: decisions.filter((d) => d.category === 'AI_ADVISORY').length,
      CONSENT_GATEKEEPER: decisions.filter((d) => d.category === 'CONSENT_GATEKEEPER').length,
      PAYMENT_WEBHOOK: decisions.filter((d) => d.category === 'PAYMENT_WEBHOOK').length,
      DETERMINISTIC_GRADING: decisions.filter((d) => d.category === 'DETERMINISTIC_GRADING').length,
      POLICY_GUARDRAIL: decisions.filter((d) => d.category === 'POLICY_GUARDRAIL').length,
    };

    const prohibitedExposureCount =
      exclusionMatrix.reduce((acc, item) => acc + item.recordsProcessedCount, 0) +
      decisions.filter((d) => !d.prohibitedDataExcluded).length;

    const humanReviewRequiredCount = decisions.filter(
      (d) =>
        d.outcome === 'ADVISORY_DRAFT_QUEUED' ||
        d.outcome === 'QUARANTINED_INVALID_SIG' ||
        d.outcome === 'PENDING_PROCESSING'
    ).length;

    const suppressedOrQuarantinedCount = decisions.filter(
      (d) =>
        d.outcome === 'SUPPRESSED_NO_CONSENT' ||
        d.outcome === 'QUARANTINED_INVALID_SIG' ||
        d.outcome.includes('DENIED')
    ).length;

    return {
      generatedAt: new Date().toISOString(),
      tenantName: tenant?.name ?? 'Active School Tenant',
      complianceStatus:
        prohibitedExposureCount === 0 ? 'ZERO_PROHIBITED_PROCESSING' : 'ALERT_REVIEW_REQUIRED',
      totalAutomatedDecisions: decisions.length,
      prohibitedExposureCount,
      humanReviewRequiredCount,
      suppressedOrQuarantinedCount,
      categoryCounts,
      exclusionMatrix,
      decisions,
    };
  }

  // Timetable, Homework/LMS, Calendar & Official Notice Board
  getAcademicsOpsOverview(user: SyntheticUser, correlationId: string) {
    this.requirePermission(user, 'school.read', correlationId, 'ACADEMICS_OPS', 'OVERVIEW');
    const tId = user.tenantId;
    return {
      classes: this.state.classes.filter((c) => c.tenantId === tId),
      teachers: this.state.staff.filter((s) => s.tenantId === tId),
      subjects: EXAM_SUBJECTS,
      timetableSlots: this.state.timetableSlots.filter((t) => t.tenantId === tId),
      homeworkAssignments: this.state.homeworkAssignments.filter((h) => h.tenantId === tId),
      calendarEvents: this.state.calendarEvents.filter((c) => c.tenantId === tId),
      noticeBoardPosts: this.state.noticeBoardPosts.filter((n) => n.tenantId === tId),
    };
  }

  createTimetableSlot(
    user: SyntheticUser,
    body: {
      classId: string;
      dayOfWeek: TimetableDay;
      periodSlot: string;
      subjectCode: string;
      teacherId: string;
      room: string;
    },
    correlationId: string
  ): TimetableSlot {
    const canEdit =
      this.hasPermission(user.role, 'exam.write') ||
      this.hasPermission(user.role, 'school.write');
    if (!canEdit) {
      this.requirePermission(user, 'school.write', correlationId, 'TIMETABLE', 'CREATE');
    }
    const cls = this.state.classes.find(
      (c) => c.id === body.classId && c.tenantId === user.tenantId
    );
    if (!cls) throw new DomainError(404, 'NOT_FOUND', 'Class not found.');
    const teacher = this.state.staff.find(
      (s) => s.id === body.teacherId && s.tenantId === user.tenantId
    );
    if (!teacher) throw new DomainError(404, 'NOT_FOUND', 'Teacher/staff record not found.');
    const subjectMeta = EXAM_SUBJECTS.find((s) => s.code === body.subjectCode) ?? {
      code: body.subjectCode,
      name: body.subjectCode,
    };

    const classClash = this.state.timetableSlots.find(
      (s) =>
        s.tenantId === user.tenantId &&
        s.classId === cls.id &&
        s.dayOfWeek === body.dayOfWeek &&
        s.periodSlot === body.periodSlot
    );
    if (classClash) {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Timetable clash: ${cls.name} already has ${classClash.subjectName} on ${body.dayOfWeek} (${body.periodSlot}).`
      );
    }

    const teacherClash = this.state.timetableSlots.find(
      (s) =>
        s.tenantId === user.tenantId &&
        s.teacherId === teacher.id &&
        s.dayOfWeek === body.dayOfWeek &&
        s.periodSlot === body.periodSlot
    );
    if (teacherClash) {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Teacher clash: ${teacher.fullName} is already teaching ${teacherClash.className} on ${body.dayOfWeek} (${body.periodSlot}).`
      );
    }

    const slot: TimetableSlot = {
      id: `tt-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      classId: cls.id,
      className: cls.name,
      dayOfWeek: body.dayOfWeek,
      periodSlot: body.periodSlot,
      subjectCode: subjectMeta.code,
      subjectName: subjectMeta.name,
      teacherId: teacher.id,
      teacherName: teacher.fullName,
      room: body.room.trim() || 'Room TBD',
    };
    this.state.timetableSlots.push(slot);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'TIMETABLE_SLOT_CREATED',
      entityType: 'TIMETABLE_SLOT',
      entityId: slot.id,
      correlationId,
      reasonCode: 'ACADEMIC_SCHEDULING',
      beforeState: {},
      afterState: { className: slot.className, day: slot.dayOfWeek, period: slot.periodSlot },
      sensitivityClass: 'PUBLIC_OPS',
      summary: `Scheduled ${slot.subjectName} for ${slot.className} (${slot.dayOfWeek} ${slot.periodSlot}) with ${slot.teacherName}.`,
    });
    return slot;
  }

  createHomeworkAssignment(
    user: SyntheticUser,
    body: {
      classId: string;
      subjectCode: string;
      title: string;
      instructions: string;
      dueDate: string;
      resourceType: HomeworkAssignment['resourceType'];
    },
    correlationId: string
  ): HomeworkAssignment {
    const canPublish =
      this.hasPermission(user.role, 'exam.write') ||
      this.hasPermission(user.role, 'attendance.write') ||
      this.hasPermission(user.role, 'school.write');
    if (!canPublish) {
      this.requirePermission(user, 'exam.write', correlationId, 'HOMEWORK', 'CREATE');
    }
    const cls = this.state.classes.find(
      (c) => c.id === body.classId && c.tenantId === user.tenantId
    );
    if (!cls) throw new DomainError(404, 'NOT_FOUND', 'Class not found.');
    if (!body.title?.trim() || !body.instructions?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Title and instructions are required.');
    }
    const subjectMeta = EXAM_SUBJECTS.find((s) => s.code === body.subjectCode) ?? {
      code: body.subjectCode,
      name: body.subjectCode,
    };
    const item: HomeworkAssignment = {
      id: `hw-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      classId: cls.id,
      className: cls.name,
      subjectCode: subjectMeta.code,
      subjectName: subjectMeta.name,
      title: body.title.trim(),
      instructions: body.instructions.trim(),
      dueDate: body.dueDate || '2026-12-18',
      resourceType: body.resourceType || 'HOMEWORK',
      createdBy: user.fullName,
      createdAt: new Date().toISOString(),
      submissionCount: 0,
      cohortCount: Math.max(cls.learnerCount, 30),
    };
    this.state.homeworkAssignments.unshift(item);
    return item;
  }

  createCalendarEvent(
    user: SyntheticUser,
    body: {
      title: string;
      category: CalendarEvent['category'];
      startDate: string;
      endDate: string;
      audience: CalendarEvent['audience'];
      location: string;
      description: string;
    },
    correlationId: string
  ): CalendarEvent {
    this.requirePermission(user, 'school.write', correlationId, 'CALENDAR_EVENT', 'CREATE');
    if (!body.title?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Event title is required.');
    }
    const ev: CalendarEvent = {
      id: `cal-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      title: body.title.trim(),
      category: body.category || 'ACADEMIC',
      startDate: body.startDate || '2026-12-15',
      endDate: body.endDate || body.startDate || '2026-12-15',
      audience: body.audience || 'ALL_SCHOOL',
      location: body.location?.trim() || 'Main Campus',
      description: body.description?.trim() || '',
    };
    this.state.calendarEvents.unshift(ev);
    return ev;
  }

  createNoticePost(
    user: SyntheticUser,
    body: {
      title: string;
      body: string;
      audience: NoticeBoardPost['audience'];
      priority: NoticeBoardPost['priority'];
    },
    correlationId: string
  ): NoticeBoardPost {
    const canPost =
      this.hasPermission(user.role, 'school.write') ||
      this.hasPermission(user.role, 'comms.send');
    if (!canPost) {
      this.requirePermission(user, 'school.write', correlationId, 'NOTICE_BOARD', 'CREATE');
    }
    if (!body.title?.trim() || !body.body?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Notice title and body are required.');
    }
    const post: NoticeBoardPost = {
      id: `not-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      title: body.title.trim(),
      body: body.body.trim(),
      audience: body.audience || 'ALL',
      priority: body.priority || 'NORMAL',
      postedBy: user.fullName,
      postedAt: new Date().toISOString(),
    };
    this.state.noticeBoardPosts.unshift(post);
    return post;
  }

  // Campus Life: Library, Hostel/Boarding, Discipline & Co-Curricular Clubs
  getCampusLifeOverview(user: SyntheticUser, correlationId: string) {
    this.requirePermission(user, 'school.read', correlationId, 'CAMPUS_LIFE', 'OVERVIEW');
    const tId = user.tenantId;
    const canLearners = this.hasPermission(user.role, 'learner.read');
    return {
      libraryBooks: this.state.libraryBooks.filter((b) => b.tenantId === tId),
      bookLoans: this.state.bookLoans.filter((l) => l.tenantId === tId),
      hostelDormitories: this.state.hostelDormitories.filter((d) => d.tenantId === tId),
      boardingAllocations: this.state.boardingAllocations.filter((a) => a.tenantId === tId),
      disciplineRecords: this.state.disciplineRecords.filter((r) => r.tenantId === tId),
      clubSocieties: this.state.clubSocieties.filter((c) => c.tenantId === tId),
      learners: canLearners ? this.listLearners(user, correlationId) : [],
      staff: this.state.staff.filter((s) => s.tenantId === tId),
    };
  }

  addLibraryBook(
    user: SyntheticUser,
    body: {
      isbn: string;
      title: string;
      author: string;
      category: string;
      shelfCode: string;
      totalCopies: number;
    },
    correlationId: string
  ): LibraryBook {
    const canWrite =
      this.hasPermission(user.role, 'school.write') ||
      this.hasPermission(user.role, 'procurement.prepare');
    if (!canWrite) {
      this.requirePermission(user, 'school.write', correlationId, 'LIBRARY_BOOK', 'CREATE');
    }
    const copies = Math.max(1, Number(body.totalCopies || 1));
    const book: LibraryBook = {
      id: `lib-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      isbn: body.isbn.trim() || '978-9966-00-000-0',
      title: body.title.trim(),
      author: body.author.trim() || 'Unknown Author',
      category: body.category.trim() || 'General',
      shelfCode: body.shelfCode.trim() || 'G-01',
      totalCopies: copies,
      availableCopies: copies,
    };
    this.state.libraryBooks.unshift(book);
    return book;
  }

  issueBookLoan(
    user: SyntheticUser,
    body: {
      bookId: string;
      learnerId: string;
      dueDate: string;
    },
    correlationId: string
  ): BookLoan {
    const canIssue =
      this.hasPermission(user.role, 'learner.write') ||
      this.hasPermission(user.role, 'attendance.write') ||
      this.hasPermission(user.role, 'school.write');
    if (!canIssue) {
      this.requirePermission(user, 'learner.write', correlationId, 'BOOK_LOAN', 'ISSUE');
    }
    const book = this.state.libraryBooks.find(
      (b) => b.id === body.bookId && b.tenantId === user.tenantId
    );
    if (!book) throw new DomainError(404, 'NOT_FOUND', 'Library title not found.');
    if (book.availableCopies <= 0) {
      throw new DomainError(409, 'VERSION_CONFLICT', `No available copies left for "${book.title}".`);
    }
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    book.availableCopies -= 1;
    const loan: BookLoan = {
      id: `loan-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      bookId: book.id,
      bookTitle: book.title,
      isbn: book.isbn,
      borrowerType: 'LEARNER',
      borrowerId: learner.id,
      borrowerName: `${learner.firstName} ${learner.lastName}`,
      issuedDate: new Date().toISOString().slice(0, 10),
      dueDate: body.dueDate || '2026-12-24',
      status: 'BORROWED',
      issuedBy: user.fullName,
    };
    this.state.bookLoans.unshift(loan);
    return loan;
  }

  returnBookLoan(user: SyntheticUser, loanId: string, correlationId: string): BookLoan {
    const canReturn =
      this.hasPermission(user.role, 'learner.write') ||
      this.hasPermission(user.role, 'attendance.write') ||
      this.hasPermission(user.role, 'school.write');
    if (!canReturn) {
      this.requirePermission(user, 'learner.write', correlationId, 'BOOK_LOAN', 'RETURN');
    }
    const loan = this.state.bookLoans.find(
      (l) => l.id === loanId && l.tenantId === user.tenantId
    );
    if (!loan) throw new DomainError(404, 'NOT_FOUND', 'Book loan record not found.');
    if (loan.status === 'RETURNED') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Book already marked returned.');
    }
    loan.status = 'RETURNED';
    loan.returnedDate = new Date().toISOString().slice(0, 10);
    const book = this.state.libraryBooks.find((b) => b.id === loan.bookId);
    if (book && book.availableCopies < book.totalCopies) {
      book.availableCopies += 1;
    }
    return loan;
  }

  allocateBoardingBed(
    user: SyntheticUser,
    body: {
      dormitoryId: string;
      learnerId: string;
      bedNumber: string;
    },
    correlationId: string
  ): BoardingAllocation {
    this.requirePermission(user, 'learner.write', correlationId, 'BOARDING', 'ALLOCATE');
    const dorm = this.state.hostelDormitories.find(
      (d) => d.id === body.dormitoryId && d.tenantId === user.tenantId
    );
    if (!dorm) throw new DomainError(404, 'NOT_FOUND', 'Dormitory not found.');
    if (dorm.occupiedBeds >= dorm.bedCapacity) {
      throw new DomainError(409, 'VERSION_CONFLICT', `${dorm.name} is at full bed capacity.`);
    }
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    const existing = this.state.boardingAllocations.find(
      (a) =>
        a.tenantId === user.tenantId &&
        a.learnerId === learner.id &&
        a.boardingStatus !== 'CHECKED_OUT'
    );
    if (existing) {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `${learner.firstName} ${learner.lastName} already holds bed ${existing.bedNumber} in ${existing.dormitoryName}.`
      );
    }
    dorm.occupiedBeds += 1;
    const alloc: BoardingAllocation = {
      id: `brd-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      dormitoryId: dorm.id,
      dormitoryName: dorm.name,
      bedNumber: body.bedNumber.trim() || `BED-${dorm.occupiedBeds}`,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      className: learner.className,
      boardingStatus: 'RESIDENT',
    };
    this.state.boardingAllocations.unshift(alloc);
    return alloc;
  }

  recordBoardingExeat(
    user: SyntheticUser,
    allocationId: string,
    body: {
      boardingStatus: BoardingAllocation['boardingStatus'];
      note?: string;
      returnDate?: string;
    },
    correlationId: string
  ): BoardingAllocation {
    this.requirePermission(user, 'learner.write', correlationId, 'BOARDING_EXEAT', allocationId);
    const alloc = this.state.boardingAllocations.find(
      (a) => a.id === allocationId && a.tenantId === user.tenantId
    );
    if (!alloc) throw new DomainError(404, 'NOT_FOUND', 'Boarding allocation not found.');
    const prevStatus = alloc.boardingStatus;
    alloc.boardingStatus = body.boardingStatus;
    if (body.note) alloc.lastExeatNote = body.note.trim();
    if (body.returnDate) alloc.exeatReturnDate = body.returnDate;
    if (prevStatus !== 'CHECKED_OUT' && body.boardingStatus === 'CHECKED_OUT') {
      const dorm = this.state.hostelDormitories.find((d) => d.id === alloc.dormitoryId);
      if (dorm && dorm.occupiedBeds > 0) dorm.occupiedBeds -= 1;
    }
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'BOARDING_STATUS_UPDATED',
      entityType: 'BOARDING_ALLOCATION',
      entityId: alloc.id,
      correlationId,
      reasonCode: 'HOSTEL_MOVEMENT_CONTROL',
      beforeState: { status: prevStatus },
      afterState: { status: alloc.boardingStatus },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Updated boarding movement for ${alloc.learnerNumber} to ${alloc.boardingStatus}.`,
    });
    return alloc;
  }

  createDisciplineRecord(
    user: SyntheticUser,
    body: {
      learnerId: string;
      category: DisciplineRecord['category'];
      severity: DisciplineRecord['severity'];
      description: string;
      actionTaken: string;
      guardianNotified: boolean;
    },
    correlationId: string
  ): DisciplineRecord {
    const canRecord =
      this.hasPermission(user.role, 'attendance.write') ||
      this.hasPermission(user.role, 'attendance.review') ||
      this.hasPermission(user.role, 'learner.write');
    if (!canRecord) {
      this.requirePermission(user, 'attendance.review', correlationId, 'DISCIPLINE', 'CREATE');
    }
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    const rec: DisciplineRecord = {
      id: `dsc-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      className: learner.className,
      incidentDate: new Date().toISOString().slice(0, 10),
      category: body.category || 'CONDUCT',
      severity: body.severity || 'LOW',
      description: body.description.trim(),
      actionTaken: body.actionTaken.trim(),
      status: 'OPEN',
      recordedBy: user.fullName,
      guardianNotified: Boolean(body.guardianNotified),
    };
    this.state.disciplineRecords.unshift(rec);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'DISCIPLINE_RECORD_CREATED',
      entityType: 'DISCIPLINE_RECORD',
      entityId: rec.id,
      correlationId,
      reasonCode: 'PASTORAL_SAFEGUARDING_LOG',
      beforeState: {},
      afterState: { severity: rec.severity, category: rec.category },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Logged ${rec.severity} pastoral/conduct case (${rec.category}) for ${rec.learnerNumber}.`,
    });
    return rec;
  }

  updateDisciplineStatus(
    user: SyntheticUser,
    recordId: string,
    status: DisciplineRecord['status'],
    correlationId: string
  ): DisciplineRecord {
    this.requirePermission(user, 'attendance.review', correlationId, 'DISCIPLINE', recordId);
    const rec = this.state.disciplineRecords.find(
      (d) => d.id === recordId && d.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Discipline record not found.');
    rec.status = status;
    return rec;
  }

  createClubSociety(
    user: SyntheticUser,
    body: {
      name: string;
      category: ClubSociety['category'];
      patronName: string;
      meetingSchedule: string;
    },
    correlationId: string
  ): ClubSociety {
    this.requirePermission(user, 'school.write', correlationId, 'CLUB_SOCIETY', 'CREATE');
    const club: ClubSociety = {
      id: `clb-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      name: body.name.trim(),
      category: body.category || 'STEM',
      patronName: body.patronName.trim() || user.fullName,
      meetingSchedule: body.meetingSchedule.trim() || 'Fridays · 15:30 EAT',
      memberLearnerIds: [],
      memberCount: 0,
    };
    this.state.clubSocieties.unshift(club);
    return club;
  }

  enrollLearnerInClub(
    user: SyntheticUser,
    clubId: string,
    learnerId: string,
    correlationId: string
  ): ClubSociety {
    const canWrite =
      this.hasPermission(user.role, 'learner.write') ||
      this.hasPermission(user.role, 'school.write') ||
      this.hasPermission(user.role, 'exam.write');
    if (!canWrite) {
      this.requirePermission(user, 'learner.write', correlationId, 'CLUB_ENROLMENT', clubId);
    }
    const club = this.state.clubSocieties.find(
      (c) => c.id === clubId && c.tenantId === user.tenantId
    );
    if (!club) throw new DomainError(404, 'NOT_FOUND', 'Club not found.');
    const learner = this.state.learners.find(
      (l) => l.id === learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    if (!club.memberLearnerIds.includes(learner.id)) {
      club.memberLearnerIds.push(learner.id);
      club.memberCount = club.memberLearnerIds.length;
    }
    return club;
  }

  // Kenya Statutory Payroll (PAYE, NSSF, SHIF 2.75%, Affordable Housing Levy 1.5%)
  getPayrollOverview(user: SyntheticUser, correlationId: string) {
    const canRead =
      this.hasPermission(user.role, 'hr.read') &&
      (this.hasPermission(user.role, 'finance.prepare') ||
        this.hasPermission(user.role, 'finance.approve') ||
        this.hasPermission(user.role, 'hr.approve') ||
        user.role === 'DPO_AUDITOR');
    if (!canRead) {
      this.requirePermission(user, 'finance.approve', correlationId, 'PAYROLL', 'READ');
    }
    return {
      runs: this.state.payrollRuns.filter((r) => r.tenantId === user.tenantId),
      staff: this.state.staff.filter((s) => s.tenantId === user.tenantId),
    };
  }

  preparePayrollRun(
    user: SyntheticUser,
    body: { monthLabel: string },
    correlationId: string
  ): PayrollRun {
    const canPrepare =
      this.hasPermission(user.role, 'finance.prepare') ||
      this.hasPermission(user.role, 'hr.write') ||
      this.hasPermission(user.role, 'school.write');
    if (!canPrepare) {
      this.requirePermission(user, 'finance.prepare', correlationId, 'PAYROLL_RUN', 'PREPARE');
    }
    const staffList = this.state.staff.filter((s) => s.tenantId === user.tenantId);
    let totalGross = 0;
    let totalDed = 0;
    let totalNet = 0;

    const baseSalaryByDesignation = (designation: string): { basic: number; allow: number } => {
      const d = designation.toLowerCase();
      if (d.includes('bursar')) return { basic: 105000, allow: 20000 };
      if (d.includes('senior') || d.includes('teacher')) return { basic: 85000, allow: 15000 };
      if (d.includes('driver')) return { basic: 42000, allow: 8000 };
      return { basic: 55000, allow: 10000 };
    };

    const computePaye = (taxableKes: number): number => {
      let tax = 0;
      let rem = taxableKes;
      const b1 = Math.min(rem, 24000);
      tax += b1 * 0.1;
      rem -= b1;
      if (rem > 0) {
        const b2 = Math.min(rem, 8333);
        tax += b2 * 0.25;
        rem -= b2;
      }
      if (rem > 0) {
        const b3 = Math.min(rem, 467667);
        tax += b3 * 0.3;
        rem -= b3;
      }
      if (rem > 0) {
        tax += rem * 0.325;
      }
      return Math.max(0, Math.round((tax - 2400) * 100) / 100);
    };

    const payslips: PayrollPayslip[] = staffList.map((st) => {
      const { basic, allow } = baseSalaryByDesignation(st.designation);
      const gross = basic + allow;
      const nssf = Math.min(2160, Math.round(gross * 0.06));
      const shif = Math.round(gross * 0.0275 * 100) / 100;
      const housingLevy = Math.round(gross * 0.015 * 100) / 100;
      const taxable = Math.max(0, gross - nssf - shif - housingLevy);
      const paye = computePaye(taxable);
      const deductions = nssf + shif + housingLevy + paye;
      const net = Math.max(0, Math.round((gross - deductions) * 100) / 100);

      totalGross += gross;
      totalDed += deductions;
      totalNet += net;

      return {
        staffId: st.id,
        staffNo: st.staffNo,
        fullName: st.fullName,
        designation: st.designation,
        basicSalaryKes: basic.toFixed(2),
        allowancesKes: allow.toFixed(2),
        grossPayKes: gross.toFixed(2),
        nssfKes: nssf.toFixed(2),
        shifKes: shif.toFixed(2),
        housingLevyKes: housingLevy.toFixed(2),
        payeKes: paye.toFixed(2),
        netPayKes: net.toFixed(2),
      };
    });

    const run: PayrollRun = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      monthLabel: body.monthLabel.trim() || 'December 2026',
      totalGrossKes: totalGross.toFixed(2),
      totalDeductionsKes: totalDed.toFixed(2),
      totalNetKes: totalNet.toFixed(2),
      staffCount: payslips.length,
      status: 'DRAFT',
      preparedById: user.id,
      preparedByName: `${user.fullName} (${user.roleLabel})`,
      preparedAt: new Date().toISOString(),
      payslips,
    };
    this.state.payrollRuns.unshift(run);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYROLL_RUN_PREPARED',
      entityType: 'PAYROLL_RUN',
      entityId: run.id,
      correlationId,
      reasonCode: 'KENYA_STATUTORY_PAYROLL',
      beforeState: {},
      afterState: { monthLabel: run.monthLabel, totalNetKes: run.totalNetKes },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Prepared Kenya statutory payroll run for ${run.monthLabel} (${run.staffCount} staff).`,
    });
    return run;
  }

  approvePayrollRun(user: SyntheticUser, runId: string, correlationId: string): PayrollRun {
    const run = this.state.payrollRuns.find(
      (r) => r.id === runId && r.tenantId === user.tenantId
    );
    if (!run) throw new DomainError(404, 'NOT_FOUND', 'Payroll run not found.');
    if (run.preparedById === user.id) {
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Maker-checker policy blocks approving a payroll run you prepared (SEC-005).'
      );
    }
    const canApprove =
      this.hasPermission(user.role, 'finance.approve') ||
      this.hasPermission(user.role, 'hr.approve');
    if (!canApprove) {
      this.requirePermission(user, 'finance.approve', correlationId, 'PAYROLL_RUN', runId);
    }
    run.status = 'APPROVED_PAID';
    run.approvedByName = `${user.fullName} (${user.roleLabel})`;
    run.approvedAt = new Date().toISOString();
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYROLL_RUN_APPROVED',
      entityType: 'PAYROLL_RUN',
      entityId: run.id,
      correlationId,
      reasonCode: 'DUAL_CONTROL_DISBURSEMENT',
      beforeState: { status: 'DRAFT' },
      afterState: { status: 'APPROVED_PAID', totalNetKes: run.totalNetKes },
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: `Approved statutory payroll ${run.monthLabel} (Net KES ${run.totalNetKes}).`,
    });
    return run;
  }

  // Admissions Bulk CSV Import & Student Clearance / Exiting
  getAdmissionsAndClearance(user: SyntheticUser, correlationId: string) {
    this.requirePermission(user, 'learner.read', correlationId, 'CLEARANCE', 'OVERVIEW');
    const tId = user.tenantId;
    return {
      learners: this.listLearners(user, correlationId),
      classes: this.state.classes.filter((c) => c.tenantId === tId),
      clearances: this.state.clearanceRecords.filter((c) => c.tenantId === tId),
    };
  }

  bulkImportLearners(
    user: SyntheticUser,
    body: { csvText: string; defaultClassId: string },
    correlationId: string
  ) {
    this.requirePermission(user, 'learner.write', correlationId, 'LEARNER_BULK_IMPORT', 'CSV');
    const cls = this.state.classes.find(
      (c) => c.id === body.defaultClassId && c.tenantId === user.tenantId
    );
    if (!cls) throw new DomainError(404, 'NOT_FOUND', 'Target class not found.');
    const lines = String(body.csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'CSV input is empty.');
    }
    const created: Learner[] = [];
    for (const line of lines) {
      if (line.toLowerCase().startsWith('firstname,')) continue;
      const [firstNameRaw, lastNameRaw, genderRaw, guardianNameRaw, evidenceRefRaw] = line
        .split(',')
        .map((s) => s.trim());
      if (!firstNameRaw || !lastNameRaw) continue;
      const lrn = this.createLearner(
        user,
        {
          firstName: firstNameRaw,
          lastName: lastNameRaw,
          gender: genderRaw?.toUpperCase() === 'MALE' ? 'MALE' : 'FEMALE',
          classId: cls.id,
          guardianName: guardianNameRaw || 'Pending Guardian KYC',
          guardianRelation: 'Parent',
          evidenceRef: evidenceRefRaw || 'BULK-CSV-2026',
        },
        correlationId
      );
      created.push(lrn);
    }
    if (created.length === 0) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'No valid learner rows parsed. Use: firstName,lastName,MALE|FEMALE,guardianName,evidenceRef'
      );
    }
    return { importedCount: created.length, learners: created };
  }

  createClearanceRecord(
    user: SyntheticUser,
    body: {
      learnerId: string;
      exitType: ClearanceRecord['exitType'];
      reason: string;
    },
    correlationId: string
  ): ClearanceRecord {
    this.requirePermission(user, 'learner.write', correlationId, 'LEARNER_CLEARANCE', body.learnerId);
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    const hasBalance = this.state.invoices.some(
      (inv) =>
        inv.tenantId === user.tenantId &&
        inv.learnerId === learner.id &&
        Number(inv.balanceAmount) > 0
    );
    const hasActiveBookLoan = this.state.bookLoans.some(
      (b) =>
        b.tenantId === user.tenantId &&
        b.borrowerId === learner.id &&
        b.status !== 'RETURNED'
    );
    const hasActiveBed = this.state.boardingAllocations.some(
      (b) =>
        b.tenantId === user.tenantId &&
        b.learnerId === learner.id &&
        b.boardingStatus !== 'CHECKED_OUT'
    );
    const rec: ClearanceRecord = {
      id: `clr-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      className: learner.className,
      exitType: body.exitType || 'TRANSFER',
      reason: body.reason.trim() || 'Parent-requested transfer clearance',
      financeCleared: !hasBalance,
      libraryCleared: !hasActiveBookLoan,
      boardingCleared: !hasActiveBed,
      storesCleared: true,
      status: 'IN_PROGRESS',
      requestedAt: new Date().toISOString(),
    };
    this.state.clearanceRecords.unshift(rec);
    return rec;
  }

  updateClearanceSignoff(
    user: SyntheticUser,
    clearanceId: string,
    department: 'financeCleared' | 'libraryCleared' | 'boardingCleared' | 'storesCleared',
    correlationId: string
  ): ClearanceRecord {
    this.requirePermission(user, 'learner.write', correlationId, 'LEARNER_CLEARANCE', clearanceId);
    const rec = this.state.clearanceRecords.find(
      (c) => c.id === clearanceId && c.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Clearance record not found.');
    rec[department] = true;
    if (rec.financeCleared && rec.libraryCleared && rec.boardingCleared && rec.storesCleared) {
      rec.status = 'CLEARED';
      rec.completedAt = new Date().toISOString();
      rec.certificateRef = `CERT-${rec.exitType.slice(0, 3)}-${rec.learnerNumber.slice(-4)}`;
      const learner = this.state.learners.find((l) => l.id === rec.learnerId);
      if (learner) {
        learner.enrolmentStatus =
          rec.exitType === 'GRADUATION'
            ? 'COMPLETED'
            : rec.exitType === 'WITHDRAWAL'
              ? 'WITHDRAWN'
              : 'TRANSFERRED';
      }
      this.appendAudit({
        tenantId: user.tenantId,
        actorType: 'USER',
        actorId: user.id,
        actorRole: user.role,
        action: 'LEARNER_EXIT_CLEARED',
        entityType: 'LEARNER_CLEARANCE',
        entityId: rec.id,
        correlationId,
        reasonCode: 'ALL_DEPARTMENTS_CLEARED',
        beforeState: { status: 'IN_PROGRESS' },
        afterState: { status: 'CLEARED', certificateRef: rec.certificateRef },
        sensitivityClass: 'CHILD_SENSITIVE',
        summary: `Completed exit clearance (${rec.exitType}) for ${rec.learnerNumber} (${rec.certificateRef}).`,
      });
    }
    return rec;
  }

  // ---------------------------------------------------------------------------
  // Student Welfare -> Boarding Management -> Exeat Management (Bounded Module)
  // ---------------------------------------------------------------------------
  private hashExeatToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
  }

  private computeIsExeatOverdue(req: ExeatRequestRecord): boolean {
    if (req.movementStatus !== 'CHECKED_OUT' || req.returnedAt) return false;
    return Date.now() > Date.parse(req.expectedReturnAt);
  }

  private issueActiveGatePassForRequest(req: ExeatRequestRecord, issuerName: string): void {
    for (const p of req.gatePasses) {
      if (p.status === 'ACTIVE') p.status = 'SUPERSEDED';
    }
    const rawToken = `EXPASS-${req.referenceCode.slice(-6)}-${crypto
      .randomBytes(6)
      .toString('hex')
      .toUpperCase()}`;
    const now = new Date();
    const validFrom = new Date(
      Math.min(now.getTime(), Date.parse(req.expectedDepartureAt) - 3_600_000)
    ).toISOString();
    const validUntil = new Date(
      Math.max(Date.parse(req.departureWindowEndAt), now.getTime() + 3_600_000)
    ).toISOString();

    req.gatePasses.unshift({
      id: `ex-pass-${crypto.randomUUID().slice(0, 8)}`,
      requestVersion: req.requestVersion,
      passReference: `PASS-${req.referenceCode}-V${req.requestVersion}`,
      opaqueQrToken: rawToken,
      tokenHash: this.hashExeatToken(rawToken),
      status: 'ACTIVE',
      validFrom,
      validUntil,
      issuedByName: issuerName,
      issuedAt: now.toISOString(),
    });
  }

  private sanitizeExeatForViewer(
    req: ExeatRequestRecord,
    viewerRole: RoleCode
  ): ExeatRequestRecord & { isOverdue: boolean; sensitiveReasonRestricted?: boolean } {
    const canViewSensitiveMedical =
      viewerRole === 'PRINCIPAL' ||
      viewerRole === 'SCHOOL_ADMIN' ||
      viewerRole === 'TEACHER' ||
      viewerRole === 'SERVICE_DESK' ||
      viewerRole === 'DPO_AUDITOR';
    const isOverdue = this.computeIsExeatOverdue(req);
    const hasSensitive = Boolean(req.sensitiveReasonNote);
    return {
      ...req,
      isOverdue,
      sensitiveReasonNote: canViewSensitiveMedical ? req.sensitiveReasonNote : undefined,
      sensitiveReasonRestricted: hasSensitive && !canViewSensitiveMedical,
    };
  }

  getExeatOverview(user: SyntheticUser, _correlationId: string) {
    const policies = this.state.exeatPolicies.filter((p) => p.tenantId === user.tenantId);
    const rawRequests = this.state.exeatRequests.filter((r) => r.tenantId === user.tenantId);
    const filteredRequests =
      user.role === 'PARENT'
        ? rawRequests.filter((r) => user.linkedLearnerIds?.includes(r.learnerId))
        : rawRequests;

    // Ensure any newly overdue CHECKED_OUT exeat opens a tracked escalation
    for (const req of rawRequests) {
      if (this.computeIsExeatOverdue(req)) {
        const hasOpen = this.state.exeatOverdueEscalations.some(
          (e) => e.tenantId === user.tenantId && e.exeatRequestId === req.id && e.status !== 'RESOLVED'
        );
        if (!hasOpen) {
          this.state.exeatOverdueEscalations.unshift({
            id: `ex-esc-${crypto.randomUUID().slice(0, 8)}`,
            tenantId: user.tenantId,
            exeatRequestId: req.id,
            referenceCode: req.referenceCode,
            learnerName: req.learnerName,
            className: req.className,
            dormitoryName: req.dormitoryName,
            expectedReturnAt: req.expectedReturnAt,
            assignedOfficerName: 'Boarding Master on Duty',
            escalationLevel: 1,
            status: 'OPEN',
            detectedAt: new Date().toISOString(),
          });
        }
      }
    }

    const requests = filteredRequests.map((r) => this.sanitizeExeatForViewer(r, user.role));
    const todayKey = new Date().toISOString().slice(0, 10);

    const metrics = {
      currentlyOut: rawRequests.filter((r) => r.movementStatus === 'CHECKED_OUT').length,
      dueBackToday: rawRequests.filter(
        (r) =>
          r.movementStatus === 'CHECKED_OUT' &&
          r.expectedReturnAt.slice(0, 10) === todayKey
      ).length,
      overdue: rawRequests.filter((r) => this.computeIsExeatOverdue(r)).length,
      pendingApprovals: rawRequests.filter((r) => r.authorizationStatus === 'PENDING_APPROVAL')
        .length,
      pendingGuardianConfirmation: rawRequests.filter(
        (r) => r.authorizationStatus === 'PENDING_GUARDIAN_CONFIRMATION'
      ).length,
      emergencyPendingReview: rawRequests.filter(
        (r) => r.isEmergency && r.emergencyReviewStatus === 'PENDING_REVIEW'
      ).length,
    };

    const escalations = this.state.exeatOverdueEscalations.filter((e) => {
      if (e.tenantId !== user.tenantId) return false;
      if (user.role === 'PARENT') {
        const req = rawRequests.find((r) => r.id === e.exeatRequestId);
        return req ? Boolean(user.linkedLearnerIds?.includes(req.learnerId)) : false;
      }
      return true;
    });

    const boarders = this.state.boardingAllocations.filter((b) => b.tenantId === user.tenantId);
    const reconciliation = boarders.map((b) => {
      const activeReq = rawRequests.find(
        (r) =>
          r.learnerId === b.learnerId &&
          (r.movementStatus === 'CHECKED_OUT' ||
            (r.movementStatus === 'NOT_DEPARTED' &&
              (r.authorizationStatus === 'APPROVED' ||
                r.authorizationStatus === 'EMERGENCY_AUTHORIZED')))
      );
      let accountabilityStatus: 'RESIDENT' | 'ON_APPROVED_EXEAT' | 'CHECKED_OUT' | 'EMERGENCY_OUT' =
        'RESIDENT';
      if (activeReq?.movementStatus === 'CHECKED_OUT') {
        accountabilityStatus = activeReq.isEmergency ? 'EMERGENCY_OUT' : 'CHECKED_OUT';
      } else if (activeReq) {
        accountabilityStatus = 'ON_APPROVED_EXEAT';
      }
      return {
        learnerId: b.learnerId,
        learnerNumber: b.learnerNumber,
        learnerName: b.learnerName,
        className: b.className,
        dormitoryName: b.dormitoryName,
        bedNumber: b.bedNumber,
        accountabilityStatus,
        isOverdue: activeReq ? this.computeIsExeatOverdue(activeReq) : false,
        activeExeatRef: activeReq?.referenceCode,
        expectedReturnAt: activeReq?.expectedReturnAt,
      };
    });

    const learners = this.state.learners.filter((l) => {
      if (l.tenantId !== user.tenantId) return false;
      if (user.role === 'PARENT') return Boolean(user.linkedLearnerIds?.includes(l.id));
      return true;
    });

    return {
      metrics,
      policies,
      requests,
      escalations,
      reconciliation,
      learners,
      staff: this.state.staff.filter((s) => s.tenantId === user.tenantId),
    };
  }

  createExeatRequest(
    user: SyntheticUser,
    body: {
      learnerId: string;
      category: ExeatCategory;
      destinationSummary: string;
      expectedDepartureAt: string;
      departureWindowEndAt?: string;
      expectedReturnAt: string;
      authorizedCollectorName?: string;
      authorizedCollectorRelationship?: string;
      authorizedCollectorIdLast4?: string;
      sensitiveReasonNote?: string;
      submitImmediately?: boolean;
    },
    correlationId: string
  ) {
    if (user.role === 'PARENT') {
      if (!user.linkedLearnerIds?.includes(body.learnerId)) {
        throw new DomainError(
          403,
          'FORBIDDEN',
          'Guardians can only prepare exeat requests for verified linked learners.'
        );
      }
    } else if (
      user.role !== 'PRINCIPAL' &&
      user.role !== 'SCHOOL_ADMIN' &&
      user.role !== 'TEACHER' &&
      user.role !== 'SERVICE_DESK'
    ) {
      throw new DomainError(403, 'FORBIDDEN', 'Role not authorized to initiate exeat requests.');
    }

    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    if (learner.enrolmentStatus !== 'ACTIVE') {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        `Cannot open exeat for learner with enrolment status ${learner.enrolmentStatus}.`
      );
    }

    const depMs = Date.parse(body.expectedDepartureAt);
    const retMs = Date.parse(body.expectedReturnAt);
    if (!Number.isFinite(depMs) || !Number.isFinite(retMs) || retMs <= depMs) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'expectedReturnAt must be strictly after expectedDepartureAt.'
      );
    }

    const category = body.category || 'WEEKEND_HOME_VISIT';
    const policy =
      this.state.exeatPolicies.find(
        (p) => p.tenantId === user.tenantId && p.category === category
      ) ||
      this.state.exeatPolicies.find((p) => p.tenantId === user.tenantId);
    if (!policy) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'No active Exeat policy configured.');
    }

    const alloc = this.state.boardingAllocations.find(
      (b) => b.tenantId === user.tenantId && b.learnerId === learner.id
    );
    const submitImmediately = body.submitImmediately !== false;
    const seq = 128 + this.state.exeatRequests.length;
    const refCode = `EX-2026-${String(seq).padStart(6, '0')}`;
    const nowIso = new Date().toISOString();
    const depEndIso = body.departureWindowEndAt
      ? new Date(body.departureWindowEndAt).toISOString()
      : new Date(depMs + policy.passValidityMinutes * 60_000).toISOString();

    const rec: ExeatRequestRecord = {
      id: `ex-req-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      referenceCode: refCode,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      className: learner.className,
      dormitoryName: alloc?.dormitoryName || 'Day / General Welfare',
      bedNumber: alloc?.bedNumber || 'N/A',
      requesterUserId: user.id,
      requesterName: user.fullName,
      category,
      requestVersion: 1,
      destinationSummary: body.destinationSummary.trim() || 'Authorized Guardian Residence',
      expectedDepartureAt: new Date(depMs).toISOString(),
      departureWindowEndAt: depEndIso,
      expectedReturnAt: new Date(retMs).toISOString(),
      guardianConfirmationRequired: policy.guardianConfirmationRequired,
      collectorVerificationRequired: policy.collectorVerificationRequired,
      authorizedCollectorName: body.authorizedCollectorName?.trim() || undefined,
      authorizedCollectorRelationship: body.authorizedCollectorRelationship?.trim() || undefined,
      authorizedCollectorIdLast4: body.authorizedCollectorIdLast4?.trim().slice(-4) || undefined,
      authorizationStatus: submitImmediately ? 'PENDING_APPROVAL' : 'DRAFT',
      movementStatus: 'NOT_DEPARTED',
      sensitiveReasonNote: body.sensitiveReasonNote?.trim() || undefined,
      isEmergency: false,
      emergencyReviewStatus: 'NOT_APPLICABLE',
      approvalSteps: policy.approvalRoute.map((step, idx) => ({
        id: `ex-step-${crypto.randomUUID().slice(0, 8)}`,
        stepOrder: idx + 1,
        requestVersion: 1,
        requiredRoleCode: step.roleCode,
        requiredRoleLabel: step.roleLabel,
        requesterUserId: user.id,
        decision: 'PENDING',
      })),
      notifications: [],
      guardianAcknowledgements: [],
      gatePasses: [],
      movementEvents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.exeatRequests.unshift(rec);
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_REQUEST_CREATED',
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: rec.category,
      beforeState: {},
      afterState: {
        referenceCode: rec.referenceCode,
        requestVersion: rec.requestVersion,
        authorizationStatus: rec.authorizationStatus,
      },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Created Exeat request ${rec.referenceCode} (${rec.category}) for ${rec.learnerNumber}.`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  updateExeatSchedule(
    user: SyntheticUser,
    requestId: string,
    body: {
      expectedDepartureAt?: string;
      expectedReturnAt?: string;
      destinationSummary?: string;
    },
    correlationId: string
  ) {
    if (user.role === 'PARENT' || user.role === 'QUEUE_ATTENDANT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only authorized school staff may edit exeat schedules.');
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (rec.movementStatus !== 'NOT_DEPARTED') {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        'Cannot alter departure or return schedule after physical gate checkout.'
      );
    }

    const nextDep = body.expectedDepartureAt
      ? new Date(body.expectedDepartureAt).toISOString()
      : rec.expectedDepartureAt;
    const nextRet = body.expectedReturnAt
      ? new Date(body.expectedReturnAt).toISOString()
      : rec.expectedReturnAt;
    if (Date.parse(nextRet) <= Date.parse(nextDep)) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'Return timestamp must remain strictly after departure timestamp.'
      );
    }

    const prevVersion = rec.requestVersion;
    const nextVersion = prevVersion + 1;
    const policy = this.state.exeatPolicies.find(
      (p) => p.tenantId === user.tenantId && p.category === rec.category
    );
    const route = policy?.approvalRoute || [
      { roleCode: 'TEACHER' as RoleCode, roleLabel: 'Class Teacher / Boarding Master' },
      { roleCode: 'PRINCIPAL' as RoleCode, roleLabel: 'Principal / Deputy Principal' },
    ];

    rec.requestVersion = nextVersion;
    rec.expectedDepartureAt = nextDep;
    rec.departureWindowEndAt = new Date(Date.parse(nextDep) + 6 * 3_600_000).toISOString();
    rec.expectedReturnAt = nextRet;
    if (body.destinationSummary?.trim()) {
      rec.destinationSummary = body.destinationSummary.trim();
    }

    for (const step of rec.approvalSteps) {
      if (step.decision === 'PENDING' || step.decision === 'APPROVED') {
        step.decision = 'SUPERSEDED';
      }
    }
    for (const pass of rec.gatePasses) {
      if (pass.status === 'ACTIVE') {
        pass.status = 'SUPERSEDED';
      }
    }

    rec.approvalSteps.push(
      ...route.map((s, idx) => ({
        id: `ex-step-${crypto.randomUUID().slice(0, 8)}`,
        stepOrder: idx + 1,
        requestVersion: nextVersion,
        requiredRoleCode: s.roleCode,
        requiredRoleLabel: s.roleLabel,
        requesterUserId: rec.requesterUserId,
        decision: 'PENDING' as const,
      }))
    );
    rec.authorizationStatus = 'PENDING_APPROVAL';
    rec.updatedAt = new Date().toISOString();

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_MATERIAL_SCHEDULE_CHANGED',
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: 'VERSION_INVALIDATED_FOR_REAPPROVAL',
      beforeState: { requestVersion: prevVersion },
      afterState: { requestVersion: nextVersion, authorizationStatus: rec.authorizationStatus },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Material schedule edit on ${rec.referenceCode} bumped v${prevVersion} -> v${nextVersion}; prior approvals and active passes superseded.`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  decideExeatApprovalStep(
    user: SyntheticUser,
    requestId: string,
    stepOrder: number,
    body: { decision: 'APPROVED' | 'REJECTED'; requestVersion: number; note?: string },
    correlationId: string
  ) {
    if (user.role === 'PARENT' || user.role === 'QUEUE_ATTENDANT') {
      throw new DomainError(403, 'FORBIDDEN', 'Role cannot decide school staff approval steps.');
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (rec.authorizationStatus === 'DRAFT') {
      rec.authorizationStatus = 'PENDING_APPROVAL';
    }
    if (rec.authorizationStatus !== 'PENDING_APPROVAL') {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Cannot process staff approval while status is ${rec.authorizationStatus}.`
      );
    }
    if (Number(body.requestVersion) !== rec.requestVersion) {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Stale requestVersion ${body.requestVersion}; current version is ${rec.requestVersion}.`
      );
    }
    if (user.id === rec.requesterUserId) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Maker-Checker Safeguard: Requester cannot approve their own exeat request.'
      );
    }

    const activeSteps = rec.approvalSteps.filter((s) => s.requestVersion === rec.requestVersion);
    const step = activeSteps.find((s) => s.stepOrder === stepOrder);
    if (!step || step.decision !== 'PENDING') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Target approval step is not pending.');
    }
    const priorPending = activeSteps.some(
      (s) => s.stepOrder < stepOrder && s.decision === 'PENDING'
    );
    if (priorPending) {
      throw new DomainError(
        409,
        'APPROVAL_REQUIRED',
        'Earlier approval stage must complete before this stage.'
      );
    }

    if (step.requiredRoleCode === 'PRINCIPAL' && user.role !== 'PRINCIPAL' && user.role !== 'SCHOOL_ADMIN') {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Principal or School Admin role is required for final leadership approval stage.'
      );
    }

    const policy = this.state.exeatPolicies.find(
      (p) => p.tenantId === user.tenantId && p.category === rec.category
    );
    const requireDistinct = policy?.requireDistinctApprovers !== false;
    if (body.decision === 'APPROVED' && requireDistinct && activeSteps.length >= 2) {
      const priorApprovers = activeSteps
        .filter((s) => s.decision === 'APPROVED' && s.approverUserId)
        .map((s) => s.approverUserId);
      const remainingAfter = activeSteps.filter(
        (s) => s.stepOrder > stepOrder && s.decision === 'PENDING'
      ).length;
      if (
        remainingAfter === 0 &&
        priorApprovers.length > 0 &&
        priorApprovers.every((id) => id === user.id)
      ) {
        throw new DomainError(
          403,
          'FORBIDDEN',
          'Safeguarding Control: The same officer cannot approve every stage on a multi-stage exeat.'
        );
      }
    }

    const nowIso = new Date().toISOString();
    step.decision = body.decision;
    step.approverUserId = user.id;
    step.approverName = user.fullName;
    step.decisionNote = body.note?.trim() || undefined;
    step.decidedAt = nowIso;

    if (body.decision === 'REJECTED') {
      for (const other of activeSteps) {
        if (other.decision === 'PENDING') other.decision = 'SKIPPED';
      }
      rec.authorizationStatus = 'REJECTED';
    } else {
      const allDone = activeSteps.every((s) => s.decision === 'APPROVED');
      if (allDone) {
        if (rec.guardianConfirmationRequired) {
          rec.authorizationStatus = 'PENDING_GUARDIAN_CONFIRMATION';
          rec.notifications.unshift({
            id: `ex-not-${crypto.randomUUID().slice(0, 8)}`,
            requestVersion: rec.requestVersion,
            channel: 'SMS',
            purposeCode: 'BOARDING_EXEAT',
            consentVerified: true,
            deliveryStatus: 'DELIVERED',
            providerMessageRef: `AT-DELIV-${Math.floor(100000 + Math.random() * 899999)}`,
            deliveryReceiptAt: nowIso,
            payloadSummary: `Exeat ${rec.referenceCode} (v${rec.requestVersion}) awaits your authenticated confirmation in the Parent Portal.`,
          });
        } else {
          rec.authorizationStatus = 'APPROVED';
          this.issueActiveGatePassForRequest(rec, user.fullName);
        }
      }
    }
    rec.updatedAt = nowIso;

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `EXEAT_STEP_${body.decision}`,
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: `STEP_${stepOrder}_V${rec.requestVersion}`,
      beforeState: { stepOrder, decision: 'PENDING' },
      afterState: { stepOrder, decision: body.decision, authorizationStatus: rec.authorizationStatus },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `${user.fullName} recorded ${body.decision} on step ${stepOrder} of ${rec.referenceCode} (v${rec.requestVersion}).`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  confirmExeatByGuardian(
    user: SyntheticUser,
    requestId: string,
    body: { decision: 'CONFIRMED' | 'DECLINED'; requestVersion: number; collectorConfirmed?: boolean },
    correlationId: string
  ) {
    if (user.role !== 'PARENT') {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Guardian Confirmation Control: Only an authenticated Guardian (PARENT persona) may confirm or decline an exeat.'
      );
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (!user.linkedLearnerIds?.includes(rec.learnerId)) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Custody Control: Guardian is not linked to this learner.'
      );
    }
    const learner = this.state.learners.find((l) => l.id === rec.learnerId);
    const verifiedGuardian = learner?.guardians.find((g) => g.authorityStatus === 'VERIFIED');
    if (!verifiedGuardian) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Guardian custody authority is not VERIFIED on learner record.'
      );
    }
    if (Number(body.requestVersion) !== rec.requestVersion) {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Guardian confirmation targets stale v${body.requestVersion}; current request is v${rec.requestVersion}.`
      );
    }
    if (rec.authorizationStatus !== 'PENDING_GUARDIAN_CONFIRMATION') {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Request is in ${rec.authorizationStatus}, not awaiting guardian confirmation.`
      );
    }

    const nowIso = new Date().toISOString();
    rec.guardianAcknowledgements.unshift({
      id: `ex-ack-${crypto.randomUUID().slice(0, 8)}`,
      requestVersion: rec.requestVersion,
      guardianId: verifiedGuardian.guardianId,
      guardianName: verifiedGuardian.fullName,
      custodyAuthorityStatus: 'VERIFIED',
      verificationChannel: 'Authenticated Guardian OIDC Portal Session',
      decision: body.decision,
      collectorConfirmed: Boolean(body.collectorConfirmed),
      acknowledgedAt: nowIso,
    });

    if (body.decision === 'CONFIRMED') {
      rec.authorizationStatus = 'APPROVED';
      this.issueActiveGatePassForRequest(rec, 'SchoolOS Exeat Authority');
    } else {
      rec.authorizationStatus = 'REJECTED';
    }
    rec.updatedAt = nowIso;

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: `EXEAT_GUARDIAN_${body.decision}`,
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: 'AUTHENTICATED_GUARDIAN_ACK',
      beforeState: { authorizationStatus: 'PENDING_GUARDIAN_CONFIRMATION' },
      afterState: {
        authorizationStatus: rec.authorizationStatus,
        requestVersion: rec.requestVersion,
      },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Verified guardian ${verifiedGuardian.fullName} ${body.decision} ${rec.referenceCode} (v${rec.requestVersion}).`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  revokeExeatBeforeDeparture(
    user: SyntheticUser,
    requestId: string,
    body: { reason?: string },
    correlationId: string
  ) {
    if (user.role !== 'PRINCIPAL' && user.role !== 'SCHOOL_ADMIN' && user.role !== 'TEACHER') {
      throw new DomainError(403, 'FORBIDDEN', 'Only authorized staff can revoke an approved exeat.');
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (rec.movementStatus !== 'NOT_DEPARTED') {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        'Cannot revoke before departure because student has already checked out.'
      );
    }

    const nowIso = new Date().toISOString();
    rec.authorizationStatus = 'REVOKED_BEFORE_DEPARTURE';
    rec.revokedAt = nowIso;
    rec.revokedReason = body.reason?.trim() || 'Revoked prior to physical gate departure';
    for (const pass of rec.gatePasses) {
      if (pass.status === 'ACTIVE') {
        pass.status = 'REVOKED';
        pass.revokedAt = nowIso;
      }
    }
    rec.updatedAt = nowIso;

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_REVOKED_BEFORE_DEPARTURE',
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: 'PRE_DEPARTURE_REVOCATION',
      beforeState: { authorizationStatus: 'APPROVED' },
      afterState: { authorizationStatus: 'REVOKED_BEFORE_DEPARTURE' },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Revoked ${rec.referenceCode} prior to departure; active gate pass invalidated.`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  verifyGatePass(
    user: SyntheticUser,
    body: { qrToken?: string; passReference?: string; studentIdScanOnly?: boolean },
    _correlationId: string
  ) {
    if (user.role === 'PARENT') {
      throw new DomainError(403, 'FORBIDDEN', 'Parent accounts cannot operate the Gate Console.');
    }
    if (body.studentIdScanOnly) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'GATE_AUTHORIZATION_REQUIRED: A student ID scan alone never authorizes departure.'
      );
    }
    const rawToken = body.qrToken?.trim();
    const passRef = body.passReference?.trim().toUpperCase();
    if (!rawToken && !passRef) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'Scan an opaque QR pass token or enter a valid Exeat / Pass reference.'
      );
    }

    const tokenHash = rawToken ? this.hashExeatToken(rawToken) : null;
    const tenantRequests = this.state.exeatRequests.filter((r) => r.tenantId === user.tenantId);

    for (const req of tenantRequests) {
      const matchedPass = req.gatePasses.find(
        (p) =>
          (tokenHash && p.tokenHash === tokenHash) ||
          (passRef &&
            (p.passReference.toUpperCase() === passRef ||
              req.referenceCode.toUpperCase() === passRef))
      );
      if (matchedPass || (passRef && req.referenceCode.toUpperCase() === passRef)) {
        const activeOrLatestPass = matchedPass || req.gatePasses[0] || null;
        return {
          found: true,
          exeatRequestId: req.id,
          referenceCode: req.referenceCode,
          requestVersion: req.requestVersion,
          learnerId: req.learnerId,
          learnerNumber: req.learnerNumber,
          learnerName: req.learnerName,
          className: req.className,
          category: req.category,
          authorizationStatus: req.authorizationStatus,
          movementStatus: req.movementStatus,
          isOverdue: this.computeIsExeatOverdue(req),
          expectedReturnAt: req.expectedReturnAt,
          guardianConfirmationStatus: req.guardianConfirmationRequired
            ? req.guardianAcknowledgements.some(
                (a) => a.requestVersion === req.requestVersion && a.decision === 'CONFIRMED'
              )
              ? 'VERIFIED'
              : 'PENDING'
            : 'NOT_REQUIRED',
          collectorVerificationRequired: req.collectorVerificationRequired,
          authorizedCollectorSummary: req.authorizedCollectorName
            ? `${req.authorizedCollectorName} (${req.authorizedCollectorRelationship || 'Guardian'}${
                req.authorizedCollectorIdLast4 ? ` · ID ****${req.authorizedCollectorIdLast4}` : ''
              })`
            : undefined,
          pass: activeOrLatestPass
            ? {
                passReference: activeOrLatestPass.passReference,
                status: activeOrLatestPass.status,
                validFrom: activeOrLatestPass.validFrom,
                validUntil: activeOrLatestPass.validUntil,
                requestVersion: activeOrLatestPass.requestVersion,
              }
            : null,
          canCheckout:
            (req.authorizationStatus === 'APPROVED' ||
              req.authorizationStatus === 'EMERGENCY_AUTHORIZED') &&
            req.movementStatus === 'NOT_DEPARTED' &&
            activeOrLatestPass?.status === 'ACTIVE' &&
            activeOrLatestPass.requestVersion === req.requestVersion &&
            Date.now() <= Date.parse(activeOrLatestPass.validUntil),
          canCheckin: req.movementStatus === 'CHECKED_OUT',
        };
      }
    }

    throw new DomainError(
      404,
      'NOT_FOUND',
      'No matching gate pass or exeat authorization found for this tenant.'
    );
  }

  checkoutAtGate(
    user: SyntheticUser,
    body: {
      qrToken?: string;
      passReference?: string;
      confirmedLearnerId: string;
      collectorVerified?: boolean;
      collectorVerificationNote?: string;
      idempotencyKey: string;
    },
    correlationId: string
  ) {
    if (user.role === 'PARENT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only gate or authorized school officers can record departures.');
    }
    const idemKey = body.idempotencyKey?.trim();
    if (!idemKey) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Idempotency-Key is required for gate checkout.');
    }

    const scopedKey = `EXEAT_CHECKOUT:${user.tenantId}:${idemKey}`;
    const payloadHash = sha256Short(body);
    const existingIdem = this.idempotencyMap.get(scopedKey);
    if (existingIdem) {
      if (existingIdem.payloadHash !== payloadHash) {
        throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with different payload.');
      }
      return { ...(existingIdem.responseBody as Record<string, unknown>), idempotentReplay: true };
    }

    const tokenHash = body.qrToken ? this.hashExeatToken(body.qrToken) : null;
    const passRef = body.passReference?.trim().toUpperCase();
    const rec = this.state.exeatRequests.find(
      (r) =>
        r.tenantId === user.tenantId &&
        r.gatePasses.some(
          (p) =>
            (tokenHash && p.tokenHash === tokenHash) ||
            (passRef &&
              (p.passReference.toUpperCase() === passRef ||
                r.referenceCode.toUpperCase() === passRef))
        )
    );
    if (!rec) {
      throw new DomainError(404, 'NOT_FOUND', 'Gate pass not recognized for this school tenant.');
    }
    if (rec.movementStatus !== 'NOT_DEPARTED') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Student has already checked out on this exeat.');
    }
    if (
      rec.authorizationStatus !== 'APPROVED' &&
      rec.authorizationStatus !== 'EMERGENCY_AUTHORIZED'
    ) {
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        `Checkout blocked: exeat authorization status is ${rec.authorizationStatus}.`
      );
    }

    const pass = rec.gatePasses.find(
      (p) =>
        (tokenHash && p.tokenHash === tokenHash) ||
        (passRef &&
          (p.passReference.toUpperCase() === passRef ||
            rec.referenceCode.toUpperCase() === passRef))
    )!;
    if (pass.status === 'REVOKED') {
      throw new DomainError(403, 'FORBIDDEN', 'Gate pass has been revoked before departure.');
    }
    if (pass.status === 'REDEEMED') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Gate pass has already been redeemed.');
    }
    if (pass.status !== 'ACTIVE' || pass.requestVersion !== rec.requestVersion) {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Gate pass is superseded or inactive.');
    }
    if (Date.now() > Date.parse(pass.validUntil)) {
      pass.status = 'EXPIRED';
      throw new DomainError(403, 'FORBIDDEN', 'Gate pass validity window has expired.');
    }
    if (body.confirmedLearnerId !== rec.learnerId) {
      throw new DomainError(409, 'VALIDATION_FAILED', 'Confirmed student identity does not match pass.');
    }
    if (rec.collectorVerificationRequired && !body.collectorVerified) {
      throw new DomainError(
        403,
        'APPROVAL_REQUIRED',
        'Authorized collector verification must be confirmed before checkout.'
      );
    }

    const nowIso = new Date().toISOString();
    pass.status = 'REDEEMED';
    pass.redeemedAt = nowIso;
    pass.redeemedByName = user.fullName;

    rec.movementStatus = 'CHECKED_OUT';
    rec.checkedOutAt = nowIso;
    rec.updatedAt = nowIso;
    rec.movementEvents.push({
      id: `ex-mov-${crypto.randomUUID().slice(0, 8)}`,
      eventType: 'STUDENT_CHECKED_OUT',
      captureMode: body.qrToken ? 'QR_GATE' : 'MANUAL_PASS_REF',
      idempotencyKey: idemKey,
      recordedById: user.id,
      recordedByName: user.fullName,
      collectorVerified: Boolean(body.collectorVerified),
      collectorVerificationNote: body.collectorVerificationNote?.trim() || undefined,
      occurredAt: nowIso,
    });

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_STUDENT_CHECKED_OUT',
      entityType: 'EXEAT_MOVEMENT',
      entityId: rec.id,
      correlationId,
      reasonCode: 'GATE_PASS_REDEEMED',
      beforeState: { movementStatus: 'NOT_DEPARTED' },
      afterState: { movementStatus: 'CHECKED_OUT', passReference: pass.passReference },
      sensitivityClass: 'SECURITY_AUDIT',
      summary: `Gate checkout completed for ${rec.referenceCode} (${rec.learnerNumber}) via ${pass.passReference}.`,
    });

    this.state.outboxEvents.unshift({
      id: `out-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      eventType: 'EXEAT_CHECKED_OUT',
      aggregateType: 'EXEAT_REQUEST',
      aggregateId: rec.id,
      correlationId,
      occurredAt: nowIso,
      published: true,
    });

    const responseBody = {
      idempotentReplay: false,
      request: this.sanitizeExeatForViewer(rec, user.role),
    };
    this.idempotencyMap.set(scopedKey, { payloadHash, statusCode: 201, responseBody });
    return responseBody;
  }

  checkinAtGate(
    user: SyntheticUser,
    body: { exeatRequestId: string; confirmedLearnerId: string; idempotencyKey?: string },
    correlationId: string
  ) {
    if (user.role === 'PARENT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only gate or authorized school officers can record returns.');
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === body.exeatRequestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (rec.movementStatus !== 'CHECKED_OUT') {
      throw new DomainError(
        409,
        'VERSION_CONFLICT',
        `Cannot record gate return when movementStatus is ${rec.movementStatus}.`
      );
    }
    if (body.confirmedLearnerId !== rec.learnerId) {
      throw new DomainError(409, 'VALIDATION_FAILED', 'Confirmed learner does not match exeat record.');
    }

    const nowIso = new Date().toISOString();
    rec.movementStatus = 'RETURNED';
    rec.returnedAt = nowIso;
    rec.updatedAt = nowIso;
    rec.movementEvents.push({
      id: `ex-mov-${crypto.randomUUID().slice(0, 8)}`,
      eventType: 'STUDENT_RETURNED',
      captureMode: 'QR_GATE',
      idempotencyKey: body.idempotencyKey?.trim() || `checkin-${crypto.randomUUID().slice(0, 8)}`,
      recordedById: user.id,
      recordedByName: user.fullName,
      collectorVerified: true,
      occurredAt: nowIso,
    });

    for (const esc of this.state.exeatOverdueEscalations) {
      if (esc.tenantId === user.tenantId && esc.exeatRequestId === rec.id && esc.status !== 'RESOLVED') {
        esc.status = 'RESOLVED';
        esc.resolvedAt = nowIso;
        esc.resolvedByName = user.fullName;
        esc.resolutionNote = 'Resolved by verified gate check-in event.';
      }
    }

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_STUDENT_RETURNED',
      entityType: 'EXEAT_MOVEMENT',
      entityId: rec.id,
      correlationId,
      reasonCode: 'GATE_RETURN_VERIFIED',
      beforeState: { movementStatus: 'CHECKED_OUT' },
      afterState: { movementStatus: 'RETURNED', returnedAt: nowIso },
      sensitivityClass: 'SECURITY_AUDIT',
      summary: `Gate check-in verified for ${rec.referenceCode} (${rec.learnerNumber}).`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  recordDualControlReturnCorrection(
    user: SyntheticUser,
    requestId: string,
    body: { secondaryAuthorizerUserId: string; evidenceRef: string },
    correlationId: string
  ) {
    if (user.role !== 'PRINCIPAL' && user.role !== 'SCHOOL_ADMIN') {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Dual-control return correction requires Principal or School Admin.'
      );
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec) throw new DomainError(404, 'NOT_FOUND', 'Exeat request not found.');
    if (rec.movementStatus !== 'CHECKED_OUT') {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Only CHECKED_OUT requests can receive return corrections.');
    }
    if (!body.secondaryAuthorizerUserId || body.secondaryAuthorizerUserId === user.id) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Dual Control Required: Secondary authorizer must be a different staff member.'
      );
    }
    const secondary = this.state.users.find(
      (u) => u.id === body.secondaryAuthorizerUserId && u.tenantId === user.tenantId && u.role !== 'PARENT'
    );
    if (!secondary) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Valid secondary staff authorizer required.');
    }
    if (!body.evidenceRef?.trim()) {
      throw new DomainError(400, 'VALIDATION_FAILED', 'Documented evidence reference is required.');
    }

    const checkoutEvent = rec.movementEvents.find((e) => e.eventType === 'STUDENT_CHECKED_OUT');
    const nowIso = new Date().toISOString();
    rec.movementStatus = 'RETURNED';
    rec.returnedAt = nowIso;
    rec.updatedAt = nowIso;
    rec.movementEvents.push({
      id: `ex-mov-${crypto.randomUUID().slice(0, 8)}`,
      eventType: 'RETURN_CORRECTION',
      captureMode: 'DUAL_CONTROL_CORRECTION',
      idempotencyKey: `corr-${crypto.randomUUID().slice(0, 8)}`,
      recordedById: user.id,
      recordedByName: user.fullName,
      secondaryAuthorizerId: secondary.id,
      secondaryAuthorizerName: secondary.fullName,
      collectorVerified: false,
      supersedesEventId: checkoutEvent?.id,
      evidenceRef: body.evidenceRef.trim(),
      occurredAt: nowIso,
    });

    for (const esc of this.state.exeatOverdueEscalations) {
      if (esc.tenantId === user.tenantId && esc.exeatRequestId === rec.id && esc.status !== 'RESOLVED') {
        esc.status = 'RESOLVED';
        esc.resolvedAt = nowIso;
        esc.resolvedByName = `${user.fullName} + ${secondary.fullName}`;
        esc.resolutionNote = `Dual-control compensating return correction (${body.evidenceRef.trim()}).`;
      }
    }

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_RETURN_CORRECTION_RECORDED',
      entityType: 'EXEAT_MOVEMENT',
      entityId: rec.id,
      correlationId,
      reasonCode: 'DUAL_CONTROL_CORRECTION',
      beforeState: { movementStatus: 'CHECKED_OUT' },
      afterState: { movementStatus: 'RETURNED', secondaryAuthorizer: secondary.id },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Dual-control return correction recorded on ${rec.referenceCode} (${body.evidenceRef.trim()}).`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  createEmergencyRelease(
    user: SyntheticUser,
    body: {
      learnerId: string;
      emergencyReasonCode: string;
      destinationSummary: string;
      expectedReturnAt: string;
      escortName: string;
      sensitiveMedicalNote?: string;
    },
    correlationId: string
  ) {
    if (user.role === 'PARENT' || user.role === 'QUEUE_ATTENDANT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only designated school officers may authorize emergency release.');
    }
    const learner = this.state.learners.find(
      (l) => l.id === body.learnerId && l.tenantId === user.tenantId
    );
    if (!learner) throw new DomainError(404, 'NOT_FOUND', 'Learner not found.');
    if (!body.emergencyReasonCode?.trim() || !body.escortName?.trim()) {
      throw new DomainError(
        400,
        'VALIDATION_FAILED',
        'Documented emergency reason code and escort name are mandatory for break-glass release.'
      );
    }

    const alloc = this.state.boardingAllocations.find(
      (b) => b.tenantId === user.tenantId && b.learnerId === learner.id
    );
    const nowIso = new Date().toISOString();
    const seq = 128 + this.state.exeatRequests.length;
    const refCode = `EX-EMG-${String(seq).padStart(4, '0')}`;

    const rec: ExeatRequestRecord = {
      id: `ex-req-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      referenceCode: refCode,
      learnerId: learner.id,
      learnerNumber: learner.learnerNumber,
      learnerName: `${learner.firstName} ${learner.lastName}`,
      className: learner.className,
      dormitoryName: alloc?.dormitoryName || 'Day / General Welfare',
      bedNumber: alloc?.bedNumber || 'N/A',
      requesterUserId: user.id,
      requesterName: user.fullName,
      category: 'EMERGENCY',
      requestVersion: 1,
      destinationSummary: body.destinationSummary.trim() || 'Emergency Referral Hospital',
      expectedDepartureAt: nowIso,
      departureWindowEndAt: new Date(Date.now() + 3 * 3_600_000).toISOString(),
      expectedReturnAt: new Date(body.expectedReturnAt).toISOString(),
      guardianConfirmationRequired: false,
      collectorVerificationRequired: true,
      authorizedCollectorName: body.escortName.trim(),
      authorizedCollectorRelationship: 'Designated Emergency Escort',
      authorizationStatus: 'EMERGENCY_AUTHORIZED',
      movementStatus: 'NOT_DEPARTED',
      sensitiveReasonNote: body.sensitiveMedicalNote?.trim() || undefined,
      isEmergency: true,
      emergencyReasonCode: body.emergencyReasonCode.trim(),
      emergencyOfficerId: user.id,
      emergencyOfficerName: user.fullName,
      emergencyReviewStatus: 'PENDING_REVIEW',
      approvalSteps: [],
      notifications: [
        {
          id: `ex-not-${crypto.randomUUID().slice(0, 8)}`,
          requestVersion: 1,
          channel: 'SMS',
          purposeCode: 'TRANSPORT_SAFETY',
          consentVerified: true,
          deliveryStatus: 'DELIVERED',
          providerMessageRef: `AT-EMG-${Math.floor(10000 + Math.random() * 89999)}`,
          deliveryReceiptAt: nowIso,
          payloadSummary: `Urgent safeguarding notice: Emergency release ${refCode} authorized. Boarding office contacting guardian directly.`,
        },
      ],
      guardianAcknowledgements: [],
      gatePasses: [],
      movementEvents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.issueActiveGatePassForRequest(rec, `${user.fullName} (Emergency Break-Glass)`);
    this.state.exeatRequests.unshift(rec);

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_EMERGENCY_RELEASE_AUTHORIZED',
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: rec.emergencyReasonCode!,
      beforeState: {},
      afterState: {
        authorizationStatus: 'EMERGENCY_AUTHORIZED',
        emergencyReviewStatus: 'PENDING_REVIEW',
      },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `Emergency break-glass release ${rec.referenceCode} authorized by ${user.fullName}; post-event review pending.`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  reviewEmergencyRelease(user: SyntheticUser, requestId: string, correlationId: string) {
    if (user.role !== 'PRINCIPAL' && user.role !== 'SCHOOL_ADMIN') {
      throw new DomainError(403, 'FORBIDDEN', 'Principal or School Admin must review emergency releases.');
    }
    const rec = this.state.exeatRequests.find(
      (r) => r.id === requestId && r.tenantId === user.tenantId
    );
    if (!rec || !rec.isEmergency) throw new DomainError(404, 'NOT_FOUND', 'Emergency exeat not found.');
    if (rec.emergencyOfficerId === user.id) {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Independent post-event review must be completed by an officer other than the break-glass authorizer.'
      );
    }
    rec.emergencyReviewStatus = 'REVIEWED';
    rec.emergencyReviewedByName = user.fullName;
    rec.updatedAt = new Date().toISOString();

    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_EMERGENCY_REVIEW_COMPLETED',
      entityType: 'EXEAT_REQUEST',
      entityId: rec.id,
      correlationId,
      reasonCode: 'POST_EVENT_REVIEW_SIGN_OFF',
      beforeState: { emergencyReviewStatus: 'PENDING_REVIEW' },
      afterState: { emergencyReviewStatus: 'REVIEWED' },
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: `${user.fullName} completed independent review of emergency release ${rec.referenceCode}.`,
    });

    return this.sanitizeExeatForViewer(rec, user.role);
  }

  acknowledgeOverdueEscalation(user: SyntheticUser, escalationId: string, correlationId: string) {
    if (user.role === 'PARENT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only staff officers can acknowledge overdue escalations.');
    }
    const esc = this.state.exeatOverdueEscalations.find(
      (e) => e.id === escalationId && e.tenantId === user.tenantId
    );
    if (!esc) throw new DomainError(404, 'NOT_FOUND', 'Escalation not found.');
    if (esc.status === 'RESOLVED') return esc;
    esc.status = 'ACKNOWLEDGED';
    esc.acknowledgedAt = new Date().toISOString();
    esc.acknowledgedByName = user.fullName;
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_OVERDUE_ACKNOWLEDGED',
      entityType: 'EXEAT_ESCALATION',
      entityId: esc.id,
      correlationId,
      reasonCode: 'OVERDUE_FOLLOWUP',
      beforeState: { status: 'OPEN' },
      afterState: { status: 'ACKNOWLEDGED' },
      sensitivityClass: 'SECURITY_AUDIT',
      summary: `Overdue escalation for ${esc.referenceCode} acknowledged by ${user.fullName}.`,
    });
    return esc;
  }

  resolveOverdueEscalation(
    user: SyntheticUser,
    escalationId: string,
    body: { resolutionNote: string },
    correlationId: string
  ) {
    if (user.role === 'PARENT') {
      throw new DomainError(403, 'FORBIDDEN', 'Only staff officers can resolve overdue escalations.');
    }
    const esc = this.state.exeatOverdueEscalations.find(
      (e) => e.id === escalationId && e.tenantId === user.tenantId
    );
    if (!esc) throw new DomainError(404, 'NOT_FOUND', 'Escalation not found.');
    const req = this.state.exeatRequests.find(
      (r) => r.id === esc.exeatRequestId && r.tenantId === user.tenantId
    );
    if (req && req.movementStatus === 'CHECKED_OUT' && Date.now() > Date.parse(req.expectedReturnAt)) {
      throw new DomainError(
        409,
        'APPROVAL_REQUIRED',
        'Cannot dismiss an overdue alert while the student remains CHECKED_OUT. Record Gate Check-In or Dual-Control Return Correction first.'
      );
    }
    esc.status = 'RESOLVED';
    esc.resolvedAt = new Date().toISOString();
    esc.resolvedByName = user.fullName;
    esc.resolutionNote = body.resolutionNote?.trim() || 'Resolved after verified return.';
    this.appendAudit({
      tenantId: user.tenantId,
      actorType: 'USER',
      actorId: user.id,
      actorRole: user.role,
      action: 'EXEAT_OVERDUE_RESOLVED',
      entityType: 'EXEAT_ESCALATION',
      entityId: esc.id,
      correlationId,
      reasonCode: 'OVERDUE_CLOSED',
      beforeState: { status: esc.status },
      afterState: { status: 'RESOLVED' },
      sensitivityClass: 'SECURITY_AUDIT',
      summary: `Overdue escalation for ${esc.referenceCode} resolved by ${user.fullName}.`,
    });
    return esc;
  }
}

export const store = new SchoolOsStore();
