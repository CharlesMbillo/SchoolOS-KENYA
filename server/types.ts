export type RoleCode =
  | 'PRINCIPAL'
  | 'SCHOOL_ADMIN'
  | 'BURSAR'
  | 'FINANCE_APPROVER'
  | 'TEACHER'
  | 'SERVICE_DESK'
  | 'DPO_AUDITOR'
  | 'QUEUE_ATTENDANT'
  | 'PARENT';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  status: 'ACTIVE' | 'SUSPENDED';
}

export interface School {
  id: string;
  tenantId: string;
  schoolCode: string;
  name: string;
  level: string;
  county: string;
  status: 'ACTIVE' | 'ARCHIVED';
  campuses: Campus[];
  activeTerm: {
    academicYear: string;
    termName: string;
    startDate: string;
    endDate: string;
  };
}

export interface Campus {
  id: string;
  tenantId: string;
  schoolId: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface SyntheticUser {
  id: string;
  tenantId: string;
  oidcSubject: string;
  email: string;
  fullName: string;
  role: RoleCode;
  roleLabel: string;
  schoolIds: string[];
  assignedClassIds: string[];
  assignedServicePointIds: string[];
  linkedLearnerIds?: string[];
  status: 'ACTIVE' | 'DEACTIVATED';
}

export interface GuardianLink {
  guardianId: string;
  fullName: string;
  relationship: string;
  authorityStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'REVOKED';
  evidenceRef: string;
  maskedPhone: string;
  consentPurpose: string;
}

export interface Learner {
  id: string;
  tenantId: string;
  schoolId: string;
  learnerNumber: string;
  firstName: string;
  lastName: string;
  gender: 'MALE' | 'FEMALE';
  classId: string;
  className: string;
  enrolmentStatus: 'APPLICANT' | 'ACTIVE' | 'TRANSFERRED' | 'WITHDRAWN' | 'COMPLETED';
  enrolmentEffectiveDate: string;
  guardians: GuardianLink[];
}

export interface SchoolClass {
  id: string;
  tenantId: string;
  schoolId: string;
  code: string;
  name: string;
  stream: string;
  assignedTeacherId: string;
  assignedTeacherName: string;
  learnerCount: number;
}

export type AttendanceCode =
  | 'PRESENT'
  | 'LATE'
  | 'AUTHORISED_ABSENCE'
  | 'EARLY_DEPARTURE';

export interface AttendanceEventRecord {
  id: string;
  registerId: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  code: AttendanceCode;
  actorId: string;
  actorName: string;
  recordedAt: string;
  revision: number;
  note?: string;
}

export interface AttendanceRegister {
  id: string;
  tenantId: string;
  schoolId: string;
  classId: string;
  className: string;
  sessionDate: string;
  sessionCode: 'MORNING' | 'AFTERNOON';
  status: 'MISSING_REGISTER' | 'OPEN' | 'SUBMITTED_LOCKED';
  assignedTeacherId: string;
  assignedTeacherName: string;
  submittedBy?: string;
  submittedAt?: string;
  events: AttendanceEventRecord[];
}

export interface AttendanceException {
  id: string;
  tenantId: string;
  registerId: string;
  className: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  exceptionType: 'MISSING_REGISTER_FOLLOWUP' | 'LOCKED_REGISTER_AMENDMENT' | 'EARLY_DEPARTURE_CHECK';
  reason: string;
  evidenceRef: string;
  ownerId: string;
  ownerName: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  openedAt: string;
}

export interface FeeSchedule {
  id: string;
  tenantId: string;
  schoolId: string;
  academicYear: string;
  termName: string;
  className: string;
  version: number;
  status: 'APPROVED' | 'DRAFT';
  lines: Array<{ votehead: string; amount: string; currency: 'KES' }>;
  totalAmount: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  schoolId: string;
  invoiceNo: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  termLabel: string;
  totalAmount: string;
  allocatedAmount: string;
  balanceAmount: string;
  currency: 'KES';
  status: 'ISSUED' | 'PARTIAL' | 'PAID';
  issuedAt: string;
  voteheads: Array<{ votehead: string; amount: string; allocated: string }>;
}

export interface PaymentIntent {
  id: string;
  tenantId: string;
  schoolId: string;
  invoiceId: string;
  clientReference: string;
  channelCode: string;
  idempotencyKey: string;
  amount: string;
  currency: 'KES';
  status: 'CREATED' | 'SENT' | 'PENDING_PROVIDER' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';
  providerReference: string | null;
  createdAt: string;
}

export interface WebhookInboxItem {
  id: string;
  tenantId: string;
  providerCode: string;
  providerEventId: string;
  providerTransactionRef: string;
  eventType: string;
  merchantReference: string;
  amount: string;
  currency: 'KES';
  verified: boolean;
  verificationMethod: string;
  processStatus: 'PROCESSED' | 'PENDING_PROCESSING' | 'QUARANTINED_INVALID_SIG' | 'DUPLICATE_IGNORED';
  receivedAt: string;
}

export interface Receipt {
  id: string;
  tenantId: string;
  schoolId: string;
  receiptNo: string;
  providerCode: string;
  providerTransactionRef: string;
  payerHint: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  currency: 'KES';
  receiptStatus: 'CREATED' | 'VERIFIED' | 'VOIDED_BY_APPROVED_REVERSAL';
  allocationStatus: 'UNALLOCATED' | 'PARTIAL' | 'FULL' | 'REVERSED';
  settlementStatus: 'NOT_EXPECTED' | 'PENDING' | 'PARTIAL' | 'MATCHED' | 'DISPUTED';
  ledgerStatus: 'NOT_POSTED' | 'POSTED' | 'REVERSED';
  suspenseReason?: string;
  suspenseOwner?: string;
  receivedAt: string;
  allocations: Array<{
    id: string;
    invoiceId: string;
    invoiceNo: string;
    votehead: string;
    amount: string;
    allocatedBy: string;
    allocatedAt: string;
  }>;
}

export interface SettlementLine {
  id: string;
  tenantId: string;
  batchRef: string;
  valueDate: string;
  providerCode: string;
  providerTransactionRef: string;
  amount: string;
  feeAmount: string;
  currency: 'KES';
  matchStatus: 'MATCHED' | 'UNMATCHED_PROVIDER_ONLY' | 'BANK_ONLY' | 'DISPUTED';
  note: string;
}

export interface JournalEntry {
  id: string;
  tenantId: string;
  journalNo: string;
  entryDate: string;
  sourceType:
    | 'RECEIPT_ALLOCATION'
    | 'INVOICE_ISSUANCE'
    | 'APPROVED_REFUND'
    | 'SETTLEMENT_FEE'
    | 'FEE_WRITE_OFF'
    | 'SUPPLIER_PAYMENT';
  sourceRef: string;
  description: string;
  status: 'POSTED' | 'REVERSED';
  postedBy: string;
  postedAt: string;
  totalDebit: string;
  totalCredit: string;
  lines: Array<{
    accountCode: string;
    accountName: string;
    debit: string;
    credit: string;
  }>;
}

export interface RefundRequest {
  id: string;
  tenantId: string;
  sourceReceiptId: string;
  sourceReceiptNo: string;
  amount: string;
  currency: 'KES';
  reason: string;
  evidenceRef: string;
  requesterId: string;
  requesterName: string;
  requestedAt: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  approverId?: string;
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
  counterJournalId?: string;
}

export interface DailyCloseCheck {
  checkNo: number;
  label: string;
  status: 'PASS' | 'REVIEW' | 'EXCEPTION' | 'RECORDED';
  metricValue: string;
  owner: string;
  note: string;
}

export interface DailyCloseException {
  id: string;
  category: string;
  amount: string;
  owner: string;
  ageHours: number;
  reason: string;
  nextAction: string;
  policyPermitsCarryForward: boolean;
  status: 'OPEN' | 'ACCEPTED_EXCEPTION';
  linkedIncidentNo?: string;
}

export interface DailyCloseRun {
  id: string;
  tenantId: string;
  schoolId: string;
  schoolName: string;
  closeDate: string;
  cutoffTime: string;
  timezone: string;
  version: number;
  state: 'OPEN' | 'IN_PROGRESS' | 'REVIEW_REQUIRED' | 'READY_FOR_APPROVAL' | 'CLOSED';
  preparerId: string;
  preparerName: string;
  approverId?: string;
  approverName?: string;
  signedAt?: string;
  snapshotHash: string;
  summary: {
    providerConfirmedTotal: string;
    settlementMatchedTotal: string;
    unmatchedVarianceTotal: string;
    unallocatedReceiptsTotal: string;
    callbackInboxPendingCount: number;
    postedJournalsBalanced: boolean;
    bankStatementImported: boolean;
  };
  checks: DailyCloseCheck[];
  exceptions: DailyCloseException[];
}

export interface ServicePoint {
  id: string;
  tenantId: string;
  campusName: string;
  code: string;
  name: string;
  serviceType: 'BURSAR_DESK' | 'ADMISSIONS' | 'RECORDS';
  attendantName: string;
}

export interface QueueTicket {
  id: string;
  tenantId: string;
  servicePointId: string;
  servicePointName: string;
  tokenNumber: string;
  businessDate: string;
  state: 'WAITING' | 'CALLED' | 'SERVING' | 'COMPLETED' | 'TRANSFERRED' | 'DEFERRED' | 'CANCELLED';
  priority: 'STANDARD' | 'ACCESSIBILITY_PRIORITY' | 'APPOINTMENT';
  priorityReason?: string;
  disposition?: string;
  staffInternalNote: string;
  issuedAt: string;
  calledAt?: string;
  completedAt?: string;
}

export interface ServiceCatalogueItem {
  id: string;
  tenantId: string;
  serviceCode: string;
  name: string;
  ownerTeam: string;
  businessHours: string;
  supportTier: 'TIER_1' | 'TIER_2';
  targetResponseMins: number;
  escalationPath: string;
  healthStatus: 'HEALTHY' | 'DEGRADED' | 'INCIDENT';
}

export interface SocIncident {
  id: string;
  tenantId: string;
  incidentNo: string;
  title: string;
  serviceCode: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4';
  status: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';
  ownerName: string;
  slaRemainingMins: number;
  slaState: 'ON_TRACK' | 'PAUSED' | 'BREACHED';
  sourceAlertId?: string;
  openedAt: string;
  timeline: Array<{
    timestamp: string;
    actor: string;
    action: string;
    detail: string;
  }>;
}

export interface SocChangeRequest {
  id: string;
  tenantId: string;
  changeNo: string;
  title: string;
  affectedService: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  testEvidence: string;
  rollbackPlan: string;
  maintenanceWindow: string;
  requesterId: string;
  requesterName: string;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'DEPLOYED_VERIFIED';
  approverId?: string;
  approverName?: string;
  decisionAt?: string;
}

export interface GrcRisk {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  domain: string;
  owner: string;
  likelihood: 'LOW' | 'MEDIUM' | 'HIGH';
  impact: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  treatment: string;
  status: 'OPEN' | 'MITIGATING' | 'CONTROLLED';
  overdue: boolean;
}

export interface GrcControl {
  id: string;
  tenantId: string;
  code: string;
  objective: string;
  owner: string;
  frequency: string;
  lastTestResult: 'PASS' | 'FAIL' | 'PENDING';
  evidenceRef: string;
  testedAt: string;
}

export interface RegulatoryGate {
  code: string;
  title: string;
  authority: string;
  requiredEvidence: string;
  status: 'VERIFIED_SYNTHETIC' | 'PENDING_SCHOOL_VALIDATION';
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  actorType: 'USER' | 'SYSTEM' | 'AI_ADVISORY';
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  occurredAt: string;
  correlationId: string;
  reasonCode: string;
  beforeHash: string;
  afterHash: string;
  approvalId?: string;
  policyVersion: string;
  sensitivityClass: 'PUBLIC_OPS' | 'FINANCE_RESTRICTED' | 'CHILD_SENSITIVE' | 'SECURITY_AUDIT';
  summary: string;
}

export interface OutboxEvent {
  id: string;
  tenantId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  correlationId: string;
  occurredAt: string;
  published: boolean;
}

export interface AiSuggestion {
  id: string;
  tenantId: string;
  useCase: 'DSFC_VARIANCE_EXPLANATION' | 'SOC_INCIDENT_TRIAGE' | 'MANAGEMENT_COMMENTARY';
  model: string;
  promptVersion: string;
  inputRefs: string[];
  minimisedPayloadPreview: string;
  advisoryText: string;
  uncertaintyNote: string;
  status: 'PENDING_HUMAN_REVIEW' | 'ACCEPTED' | 'REJECTED';
  requestedBy: string;
  requestedAt: string;
  reviewerId?: string;
  reviewerName?: string;
  reviewNote?: string;
  reviewedAt?: string;
}

export interface Assessment {
  id: string;
  tenantId: string;
  schoolId: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  termLabel: string;
  title: string;
  maxScore: number;
  rulesVersion: string;
  status: 'OPEN' | 'PUBLISHED';
}

export interface AssessmentResult {
  id: string;
  tenantId: string;
  assessmentId: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  score: number;
  grade: string;
  cbcLevel: string;
  recordedBy: string;
  recordedAt: string;
}

export interface StaffRecord {
  id: string;
  tenantId: string;
  staffNo: string;
  fullName: string;
  department: string;
  designation: string;
  contractType: 'PERMANENT' | 'TERM_CONTRACT';
  leaveBalanceDays: number;
  status: 'ACTIVE' | 'ON_LEAVE';
}

export interface LeaveRequest {
  id: string;
  tenantId: string;
  staffId: string;
  staffName: string;
  leaveType: 'ANNUAL' | 'SICK' | 'COMPASSIONATE' | 'STUDY';
  startDate: string;
  endDate: string;
  daysRequested: number;
  reason: string;
  requesterId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approverName?: string;
  decidedAt?: string;
}

export interface TransportRoute {
  id: string;
  tenantId: string;
  routeCode: string;
  name: string;
  vehicleReg: string;
  driverName: string;
  capacity: number;
  assignedLearners: number;
  inspectionExpiry: string;
  status: 'ACTIVE' | 'MAINTENANCE';
}

export interface TripEvent {
  id: string;
  tenantId: string;
  routeId: string;
  routeName: string;
  eventType: 'MORNING_BOARDING' | 'SCHOOL_ARRIVAL' | 'AFTERNOON_DROPOFF';
  learnerCount: number;
  supervisorName: string;
  recordedAt: string;
  note: string;
}

export interface MessageTemplate {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  channel: 'SMS' | 'EMAIL' | 'PUSH';
  version: number;
  purpose: string;
  approvedBy: string;
  bodyPreview: string;
}

export interface MessageDelivery {
  id: string;
  tenantId: string;
  templateCode: string;
  channel: 'SMS' | 'EMAIL' | 'PUSH';
  purpose: string;
  recipientMasked: string;
  consentVerified: boolean;
  status: 'DELIVERED' | 'SUPPRESSED_NO_CONSENT' | 'FAILED_RETRYING';
  dispatchedAt: string;
  providerNote: string;
}

export interface TenantSettings {
  tenantId: string;
  academicYear: string;
  termName: string;
  termStartDate: string;
  termEndDate: string;
  dsfcCutoffTime: string;
  carryForwardMaxHours: number;
  gradingRulesVersion: string;
  aiDefaultEnabled: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  tenantId: string;
  sku: string;
  name: string;
  category: 'ACADEMIC' | 'CATERING' | 'LAB_SCIENCE' | 'FACILITIES' | 'TRANSPORT';
  unit: string;
  quantityOnHand: number;
  reorderLevel: number;
  unitCostKes: string;
  storeLocation: string;
  lastUpdatedAt: string;
  lastUpdatedBy: string;
}

export interface PurchaseRequisition {
  id: string;
  tenantId: string;
  poNumber: string;
  title: string;
  vendorName: string;
  category: string;
  estimatedAmountKes: string;
  currency: 'KES';
  justification: string;
  requesterId: string;
  requesterName: string;
  requestedAt: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  approverId?: string;
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
}

export interface VoteheadCategory {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  priority: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface FeeWriteOffRequest {
  id: string;
  tenantId: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  invoiceId: string;
  invoiceNo: string;
  amount: string;
  currency: 'KES';
  reason: string;
  evidenceRef: string;
  requesterId: string;
  requesterName: string;
  requestedAt: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  approverId?: string;
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
  counterJournalId?: string;
}

export interface BankAccount {
  id: string;
  tenantId: string;
  accountName: string;
  bankName: string;
  accountNumberMasked: string;
  currency: 'KES';
  bookBalanceKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PaymentGatewayChannel {
  id: string;
  tenantId: string;
  methodName: string;
  channelCode: string;
  channelType: string;
  description: string;
  providerEngine: string;
  status: 'ACTIVE' | 'DISABLED';
  isDefault: boolean;
}

export interface SupplierAccount {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  contactMasked: string;
  owedKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface SupplierPayment {
  id: string;
  tenantId: string;
  paymentDate: string;
  supplierId: string;
  supplierName: string;
  againstRef: string;
  paidFromAccount: string;
  reference: string;
  amountKes: string;
  currency: 'KES';
  journalNo: string;
  recordedBy: string;
}

export interface ChartAccount {
  id: string;
  tenantId: string;
  code: string;
  accountName: string;
  classCode: '1000' | '2000' | '3000' | '4000' | '5000';
  classification: 'ASSETS' | 'LIABILITIES' | 'EQUITY' | 'REVENUE' | 'EXPENSES';
  description: string;
  normalSide: 'DEBIT' | 'CREDIT';
  openingBalanceKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface FixedAsset {
  id: string;
  tenantId: string;
  assetTag: string;
  name: string;
  category: string;
  location: string;
  acquisitionDate: string;
  purchaseCostKes: string;
  netBookValueKes: string;
  condition: 'EXCELLENT' | 'GOOD' | 'NEEDS_SERVICE';
  status: 'ACTIVE' | 'DISPOSED';
}

export interface SubjectAttendanceRecord {
  id: string;
  tenantId: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  sessionDate: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  status: AttendanceCode;
  recordedBy: string;
  recordedAt: string;
}

export interface AcademicTransitionBatch {
  id: string;
  tenantId: string;
  fromClassName: string;
  toClassName: string;
  academicYear: string;
  learnerCount: number;
  promotedCount: number;
  status: 'PENDING_APPROVAL' | 'COMPLETED';
  preparedBy: string;
  approvedBy?: string;
  executedAt?: string;
}

export type DataPrivacyDecisionCategory =
  | 'AI_ADVISORY'
  | 'CONSENT_GATEKEEPER'
  | 'PAYMENT_WEBHOOK'
  | 'DETERMINISTIC_GRADING'
  | 'POLICY_GUARDRAIL';

export interface DataPrivacyExclusionCheck {
  code: string;
  label: string;
  regulation: string;
  prohibitedField: string;
  recordsProcessedCount: number;
  enforced: boolean;
  mechanism: string;
}

export interface DataPrivacyDecisionRecord {
  id: string;
  occurredAt: string;
  category: DataPrivacyDecisionCategory;
  engineName: string;
  legalBasisOrPolicy: string;
  dataProcessedScope: string;
  prohibitedDataExcluded: boolean;
  exclusionGuarantee: string;
  outcome: string;
  humanControl: string;
  referenceId: string;
  sanitisedPayloadPreview: string;
}

export interface DataPrivacyAuditSummary {
  generatedAt: string;
  tenantName: string;
  complianceStatus: 'ZERO_PROHIBITED_PROCESSING' | 'ALERT_REVIEW_REQUIRED';
  totalAutomatedDecisions: number;
  prohibitedExposureCount: number;
  humanReviewRequiredCount: number;
  suppressedOrQuarantinedCount: number;
  categoryCounts: {
    AI_ADVISORY: number;
    CONSENT_GATEKEEPER: number;
    PAYMENT_WEBHOOK: number;
    DETERMINISTIC_GRADING: number;
    POLICY_GUARDRAIL: number;
  };
  exclusionMatrix: DataPrivacyExclusionCheck[];
  decisions: DataPrivacyDecisionRecord[];
}

export interface TermAttendanceDayRecord {
  tenantId: string;
  classId: string;
  className: string;
  classCode: string;
  sessionDate: string;
  termWeek: number;
  weekday: string;
  registerStatus: 'SUBMITTED_LOCKED' | 'OPEN' | 'MISSING_REGISTER';
  presentCount: number;
  lateCount: number;
  authorisedAbsenceCount: number;
  earlyDepartureCount: number;
  recordedCount: number;
  cohortSize: number;
  absenteeismRatePct: number | null;
  contextNote?: string;
}

export type TimetableDay = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI';

export interface TimetableSlot {
  id: string;
  tenantId: string;
  classId: string;
  className: string;
  dayOfWeek: TimetableDay;
  periodSlot: string;
  subjectCode: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  room: string;
}

export interface HomeworkAssignment {
  id: string;
  tenantId: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  title: string;
  instructions: string;
  dueDate: string;
  resourceType: 'HOMEWORK' | 'REVISION_NOTES' | 'PRACTICAL_PROJECT';
  createdBy: string;
  createdAt: string;
  submissionCount: number;
  cohortCount: number;
}

export interface CalendarEvent {
  id: string;
  tenantId: string;
  title: string;
  category: 'ACADEMIC' | 'EXAMS' | 'CO_CURRICULAR' | 'PARENTS_DAY' | 'TERM_DATE';
  startDate: string;
  endDate: string;
  audience: 'ALL_SCHOOL' | 'STAFF' | 'PARENTS';
  location: string;
  description: string;
}

export interface NoticeBoardPost {
  id: string;
  tenantId: string;
  title: string;
  body: string;
  audience: 'ALL' | 'PARENTS' | 'STAFF';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  postedBy: string;
  postedAt: string;
}

export interface LibraryBook {
  id: string;
  tenantId: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  shelfCode: string;
  totalCopies: number;
  availableCopies: number;
}

export interface BookLoan {
  id: string;
  tenantId: string;
  bookId: string;
  bookTitle: string;
  isbn: string;
  borrowerType: 'LEARNER' | 'STAFF';
  borrowerId: string;
  borrowerName: string;
  issuedDate: string;
  dueDate: string;
  returnedDate?: string;
  status: 'BORROWED' | 'RETURNED' | 'OVERDUE';
  issuedBy: string;
}

export interface HostelDormitory {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  genderSection: 'BOYS' | 'GIRLS';
  matronOrPatron: string;
  bedCapacity: number;
  occupiedBeds: number;
}

export interface BoardingAllocation {
  id: string;
  tenantId: string;
  dormitoryId: string;
  dormitoryName: string;
  bedNumber: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  className: string;
  boardingStatus: 'RESIDENT' | 'ON_EXEAT' | 'CHECKED_OUT';
  lastExeatNote?: string;
  exeatReturnDate?: string;
}

export interface DisciplineRecord {
  id: string;
  tenantId: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  className: string;
  incidentDate: string;
  category: 'CONDUCT' | 'UNIFORM' | 'ABSENTEEISM' | 'BULLYING' | 'ACADEMIC_HONESTY';
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  description: string;
  actionTaken: string;
  status: 'OPEN' | 'COUNSELLING' | 'RESOLVED';
  recordedBy: string;
  guardianNotified: boolean;
}

export interface ClubSociety {
  id: string;
  tenantId: string;
  name: string;
  category: 'STEM' | 'SPORTS' | 'ARTS_CULTURE' | 'LEADERSHIP';
  patronName: string;
  meetingSchedule: string;
  memberLearnerIds: string[];
  memberCount: number;
}

export interface PayrollPayslip {
  staffId: string;
  staffNo: string;
  fullName: string;
  designation: string;
  basicSalaryKes: string;
  allowancesKes: string;
  grossPayKes: string;
  nssfKes: string;
  shifKes: string;
  housingLevyKes: string;
  payeKes: string;
  netPayKes: string;
}

export interface PayrollRun {
  id: string;
  tenantId: string;
  monthLabel: string;
  totalGrossKes: string;
  totalDeductionsKes: string;
  totalNetKes: string;
  staffCount: number;
  status: 'DRAFT' | 'APPROVED_PAID';
  preparedById: string;
  preparedByName: string;
  preparedAt: string;
  approvedByName?: string;
  approvedAt?: string;
  payslips: PayrollPayslip[];
}

export interface ClearanceRecord {
  id: string;
  tenantId: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  className: string;
  exitType: 'TRANSFER' | 'GRADUATION' | 'WITHDRAWAL';
  reason: string;
  financeCleared: boolean;
  libraryCleared: boolean;
  boardingCleared: boolean;
  storesCleared: boolean;
  status: 'IN_PROGRESS' | 'CLEARED';
  certificateRef?: string;
  requestedAt: string;
  completedAt?: string;
}

export type ExeatCategory =
  | 'MEDICAL'
  | 'WEEKEND_HOME_VISIT'
  | 'OFFICIAL_ASSIGNMENT'
  | 'EMERGENCY';

export type ExeatAuthorizationStatus =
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

export type ExeatMovementStatus = 'NOT_DEPARTED' | 'CHECKED_OUT' | 'RETURNED';

export interface ExeatPolicyRule {
  id: string;
  tenantId: string;
  category: ExeatCategory;
  categoryLabel: string;
  policyVersion: number;
  approvalRoute: Array<{ roleCode: RoleCode; roleLabel: string }>;
  requireDistinctApprovers: boolean;
  guardianConfirmationRequired: boolean;
  collectorVerificationRequired: boolean;
  passValidityMinutes: number;
  overdueGraceMinutes: number;
}

export interface ExeatApprovalStep {
  id: string;
  stepOrder: number;
  requestVersion: number;
  requiredRoleCode: RoleCode;
  requiredRoleLabel: string;
  requesterUserId: string;
  approverUserId?: string;
  approverName?: string;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED' | 'SKIPPED';
  decisionNote?: string;
  decidedAt?: string;
}

export interface ExeatNotificationLog {
  id: string;
  requestVersion: number;
  channel: 'SMS' | 'WHATSAPP' | 'EMAIL';
  purposeCode: 'TRANSPORT_SAFETY' | 'BOARDING_EXEAT';
  consentVerified: boolean;
  deliveryStatus: 'QUEUED' | 'SENT' | 'DELIVERED' | 'SUPPRESSED_NO_CONSENT' | 'FAILED';
  providerMessageRef?: string;
  deliveryReceiptAt?: string;
  payloadSummary: string;
}

export interface ExeatGuardianAck {
  id: string;
  requestVersion: number;
  guardianId: string;
  guardianName: string;
  custodyAuthorityStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'REVOKED';
  verificationChannel: string;
  decision: 'CONFIRMED' | 'DECLINED';
  collectorConfirmed: boolean;
  acknowledgedAt: string;
}

export interface ExeatGatePass {
  id: string;
  requestVersion: number;
  passReference: string;
  opaqueQrToken: string;
  tokenHash: string;
  status: 'ACTIVE' | 'REDEEMED' | 'REVOKED' | 'EXPIRED' | 'SUPERSEDED';
  validFrom: string;
  validUntil: string;
  issuedByName: string;
  issuedAt: string;
  redeemedAt?: string;
  redeemedByName?: string;
  revokedAt?: string;
}

export interface ExeatMovementEvent {
  id: string;
  eventType:
    | 'STUDENT_CHECKED_OUT'
    | 'STUDENT_RETURNED'
    | 'RETURN_CORRECTION'
    | 'OUTAGE_CHECKOUT_RECONCILED';
  captureMode:
    | 'QR_GATE'
    | 'MANUAL_PASS_REF'
    | 'DUAL_CONTROL_CORRECTION'
    | 'OUTAGE_PAPER_RECONCILIATION';
  idempotencyKey: string;
  recordedById: string;
  recordedByName: string;
  secondaryAuthorizerId?: string;
  secondaryAuthorizerName?: string;
  collectorVerified: boolean;
  collectorVerificationNote?: string;
  supersedesEventId?: string;
  evidenceRef?: string;
  occurredAt: string;
}

export interface ExeatOverdueEscalation {
  id: string;
  tenantId: string;
  exeatRequestId: string;
  referenceCode: string;
  learnerName: string;
  className: string;
  dormitoryName: string;
  expectedReturnAt: string;
  assignedOfficerName: string;
  escalationLevel: number;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'ESCALATED' | 'RESOLVED';
  detectedAt: string;
  acknowledgedAt?: string;
  acknowledgedByName?: string;
  resolvedAt?: string;
  resolvedByName?: string;
  resolutionNote?: string;
}

export interface ExeatRequestRecord {
  id: string;
  tenantId: string;
  referenceCode: string;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  className: string;
  dormitoryName: string;
  bedNumber: string;
  requesterUserId: string;
  requesterName: string;
  category: ExeatCategory;
  requestVersion: number;
  destinationSummary: string;
  expectedDepartureAt: string;
  departureWindowEndAt: string;
  expectedReturnAt: string;
  guardianConfirmationRequired: boolean;
  collectorVerificationRequired: boolean;
  authorizedCollectorName?: string;
  authorizedCollectorRelationship?: string;
  authorizedCollectorIdLast4?: string;
  authorizationStatus: ExeatAuthorizationStatus;
  movementStatus: ExeatMovementStatus;
  sensitiveReasonNote?: string;
  isEmergency: boolean;
  emergencyReasonCode?: string;
  emergencyOfficerId?: string;
  emergencyOfficerName?: string;
  emergencyReviewStatus: 'NOT_APPLICABLE' | 'PENDING_REVIEW' | 'REVIEWED';
  emergencyReviewedByName?: string;
  checkedOutAt?: string;
  returnedAt?: string;
  revokedAt?: string;
  revokedReason?: string;
  approvalSteps: ExeatApprovalStep[];
  notifications: ExeatNotificationLog[];
  guardianAcknowledgements: ExeatGuardianAck[];
  gatePasses: ExeatGatePass[];
  movementEvents: ExeatMovementEvent[];
  createdAt: string;
  updatedAt: string;
}

