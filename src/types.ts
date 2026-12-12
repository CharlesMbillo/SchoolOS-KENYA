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

export interface PersonaOption {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  role: RoleCode;
  roleLabel: string;
  assignedClassIds: string[];
  linkedLearnerIds?: string[];
}

export interface AuthSession {
  token: string;
  user: PersonaOption & {
    schoolIds: string[];
    assignedServicePointIds: string[];
  };
  tenant: Tenant;
}

export interface ApiErrorShape {
  code: string;
  message: string;
  correlationId: string;
  details?: unknown[];
}

export interface School {
  id: string;
  tenantId: string;
  schoolCode: string;
  name: string;
  level: string;
  county: string;
  status: 'ACTIVE' | 'ARCHIVED';
  campuses: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
  }>;
  activeTerm: {
    academicYear: string;
    termName: string;
    startDate: string;
    endDate: string;
  };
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
  guardians: Array<{
    guardianId: string;
    fullName: string;
    relationship: string;
    authorityStatus: string;
    evidenceRef: string;
    maskedPhone: string;
    consentPurpose: string;
  }>;
}

export interface SchoolClass {
  id: string;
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

export interface AttendanceRegister {
  id: string;
  classId: string;
  className: string;
  sessionDate: string;
  sessionCode: 'MORNING' | 'AFTERNOON';
  status: 'MISSING_REGISTER' | 'OPEN' | 'SUBMITTED_LOCKED';
  assignedTeacherId: string;
  assignedTeacherName: string;
  submittedBy?: string;
  submittedAt?: string;
  events: Array<{
    id: string;
    learnerId: string;
    learnerNumber: string;
    learnerName: string;
    code: AttendanceCode;
    actorName: string;
    recordedAt: string;
    revision: number;
    note?: string;
  }>;
}

export interface AttendanceException {
  id: string;
  registerId: string;
  className: string;
  learnerNumber: string;
  learnerName: string;
  exceptionType: string;
  reason: string;
  evidenceRef: string;
  ownerName: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  openedAt: string;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  learnerNumber: string;
  learnerName: string;
  termLabel: string;
  totalAmount: string;
  allocatedAmount: string;
  balanceAmount: string;
  currency: 'KES';
  status: 'ISSUED' | 'PARTIAL' | 'PAID';
  voteheads: Array<{ votehead: string; amount: string; allocated: string }>;
}

export interface PaymentIntent {
  id: string;
  invoiceId: string;
  clientReference: string;
  channelCode: string;
  idempotencyKey: string;
  amount: string;
  currency: 'KES';
  status: string;
  providerReference: string | null;
  createdAt: string;
}

export interface WebhookInboxItem {
  id: string;
  providerCode: string;
  providerEventId: string;
  providerTransactionRef: string;
  eventType: string;
  merchantReference: string;
  amount: string;
  currency: 'KES';
  verified: boolean;
  processStatus: string;
  receivedAt: string;
}

export interface Receipt {
  id: string;
  receiptNo: string;
  providerCode: string;
  providerTransactionRef: string;
  payerHint: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  currency: 'KES';
  receiptStatus: string;
  allocationStatus: string;
  settlementStatus: string;
  ledgerStatus: string;
  suspenseReason?: string;
  suspenseOwner?: string;
  receivedAt: string;
  allocations: Array<{
    id: string;
    invoiceNo: string;
    votehead: string;
    amount: string;
    allocatedBy: string;
    allocatedAt: string;
  }>;
}

export interface SettlementLine {
  id: string;
  batchRef: string;
  valueDate: string;
  providerCode: string;
  providerTransactionRef: string;
  amount: string;
  matchStatus: string;
  note: string;
}

export interface JournalEntry {
  id: string;
  journalNo: string;
  entryDate: string;
  sourceType: string;
  sourceRef: string;
  description: string;
  status: string;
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
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
}

export interface DailyCloseRun {
  id: string;
  schoolName: string;
  closeDate: string;
  cutoffTime: string;
  timezone: string;
  version: number;
  state: string;
  preparerId: string;
  preparerName: string;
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
  checks: Array<{
    checkNo: number;
    label: string;
    status: 'PASS' | 'REVIEW' | 'EXCEPTION' | 'RECORDED';
    metricValue: string;
    owner: string;
    note: string;
  }>;
  exceptions: Array<{
    id: string;
    category: string;
    amount: string;
    owner: string;
    ageHours: number;
    reason: string;
    nextAction: string;
    policyPermitsCarryForward: boolean;
    status: string;
    linkedIncidentNo?: string;
  }>;
}

export interface ServicePoint {
  id: string;
  campusName: string;
  code: string;
  name: string;
  serviceType: string;
  attendantName: string;
}

export interface QueueTicket {
  id: string;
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

export interface PublicQueueEntry {
  id: string;
  tokenNumber: string;
  servicePointName: string;
  state: string;
  calledAt: string | null;
}

export interface ServiceCatalogueItem {
  id: string;
  serviceCode: string;
  name: string;
  ownerTeam: string;
  businessHours: string;
  supportTier: string;
  targetResponseMins: number;
  escalationPath: string;
  healthStatus: 'HEALTHY' | 'DEGRADED' | 'INCIDENT';
}

export interface SocIncident {
  id: string;
  incidentNo: string;
  title: string;
  serviceCode: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4';
  status: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';
  ownerName: string;
  slaRemainingMins: number;
  slaState: string;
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
  approverName?: string;
  decisionAt?: string;
}

export interface OutboxEvent {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  correlationId: string;
  occurredAt: string;
  published: boolean;
}

export interface GrcRisk {
  id: string;
  code: string;
  title: string;
  domain: string;
  owner: string;
  likelihood: string;
  impact: string;
  treatment: string;
  status: string;
  overdue: boolean;
}

export interface GrcControl {
  id: string;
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
  actorType: string;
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
  sensitivityClass: string;
  summary: string;
}

export interface AiSuggestion {
  id: string;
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
  reviewerName?: string;
  reviewNote?: string;
  reviewedAt?: string;
}

export interface Assessment {
  id: string;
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
  staffNo: string;
  fullName: string;
  department: string;
  designation: string;
  contractType: string;
  leaveBalanceDays: number;
  status: string;
}

export interface LeaveRequest {
  id: string;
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
  routeCode: string;
  name: string;
  vehicleReg: string;
  driverName: string;
  capacity: number;
  assignedLearners: number;
  inspectionExpiry: string;
  status: string;
}

export interface TripEvent {
  id: string;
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
  code: string;
  title: string;
  channel: string;
  version: number;
  purpose: string;
  approvedBy: string;
  bodyPreview: string;
}

export interface MessageDelivery {
  id: string;
  templateCode: string;
  channel: string;
  purpose: string;
  recipientMasked: string;
  consentVerified: boolean;
  status: string;
  dispatchedAt: string;
  providerNote: string;
}

export interface DashboardSummary {
  activeSchool?: School;
  stats: {
    activeLearners: number | null;
    verifiedGuardians: number | null;
    activeStaff: number | null;
    feeCollectedTerm: string | null;
    classCount: number;
    assessmentCount: number | null;
    paymentTransactionCount: number | null;
    systemUsersCount: number;
    securityRolesCount: number;
    missingRegisters: number;
    openIncidents: number;
    activeTransportRoutes: number;
    dsfcState: string;
    providerConfirmedTotal: string | null;
    unmatchedVarianceTotal: string | null;
    outstandingInvoiceCount: number | null;
  };
  genderBreakdown: {
    male: number;
    female: number;
  } | null;
  classEnrollment: Array<{
    classId: string;
    className: string;
    count: number;
  }> | null;
  financeOverview: {
    totalConfirmed: string;
    totalRefundsApproved: string;
    unmatchedVariance: string;
    transactionCount: number;
    outstandingBalance: string;
  } | null;
  recentPayments: Array<{
    id: string;
    receiptNo: string;
    payerHint: string;
    providerCode: string;
    amount: string;
    allocationStatus: string;
    receivedAt: string;
  }> | null;
  pendingApprovals: {
    refundRequests: number;
    socChanges: number;
    leaveRequests: number;
    aiSuggestions: number;
    procurementRequisitions?: number;
  };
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

export interface AccessOverviewPayload {
  users: Array<
    PersonaOption & {
      schoolIds: string[];
      assignedServicePointIds: string[];
      status: string;
    }
  >;
  roleMatrix: Array<{
    role: RoleCode;
    permissions: string[];
  }>;
  guardianVerifications: Array<{
    learnerId: string;
    learnerNumber: string;
    learnerName: string;
    className: string;
    guardianId: string;
    fullName: string;
    relationship: string;
    authorityStatus: string;
    evidenceRef: string;
    maskedPhone: string;
    consentPurpose: string;
  }> | null;
  totalRoles: number;
}

export interface ReportsOverviewPayload {
  generatedAt: string;
  tenantName: string;
  permissions: {
    canLearners: boolean;
    canFinance: boolean;
    canExams: boolean;
    canHr: boolean;
    canTransport: boolean;
    canComms: boolean;
  };
  students: Learner[] | null;
  staff: StaffRecord[] | null;
  leaveRequests: LeaveRequest[] | null;
  receipts: Receipt[] | null;
  invoices: Invoice[] | null;
  assessments: Assessment[] | null;
  results: AssessmentResult[] | null;
  transportRoutes: TransportRoute[] | null;
  tripEvents: TripEvent[] | null;
  deliveries: MessageDelivery[] | null;
}

export interface VirtualAssistantReply {
  mode: 'DIRECT_QUERY' | 'GOVERNED_GEMINI_AI';
  title: string;
  answer: string;
  uncertaintyNote?: string;
  model?: string;
  sources: string[];
  correlationId: string;
  aiMode: boolean;
}

export interface InventoryItem {
  id: string;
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
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
}

export interface ParentPortalPayload {
  guardianName: string;
  linkedLearnerIds: string[];
  learners: Learner[];
  invoices: Invoice[];
  receipts: Array<{
    id: string;
    receiptNo: string;
    providerCode: string;
    amount: string;
    allocatedAmount: string;
    receiptStatus: string;
    receivedAt: string;
    allocations: Array<{
      id: string;
      invoiceNo: string;
      votehead: string;
      amount: string;
      allocatedBy: string;
      allocatedAt: string;
    }>;
  }>;
  attendanceHistory: Array<{
    id: string;
    sessionDate: string;
    sessionCode: string;
    className: string;
    learnerId: string;
    learnerName: string;
    code: AttendanceCode;
    recordedAt: string;
  }>;
  results: Array<
    AssessmentResult & {
      assessmentTitle: string;
      subjectName: string;
      termLabel: string;
      maxScore: number;
    }
  >;
  deliveries: MessageDelivery[];
  servicePoints: ServicePoint[];
  queueTickets: Array<{
    id: string;
    tokenNumber: string;
    servicePointName: string;
    state: string;
    priority: string;
    issuedAt: string;
  }>;
  transportRoutes: Array<{
    id: string;
    routeCode: string;
    name: string;
    vehicleReg: string;
    status: string;
  }>;
  homework?: HomeworkAssignment[];
  timetable?: TimetableSlot[];
  notices?: NoticeBoardPost[];
  calendarEvents?: CalendarEvent[];
  bookLoans?: BookLoan[];
  boarding?: BoardingAllocation[];
  disciplineRecords?: DisciplineRecord[];
  clubs?: ClubSociety[];
}

export interface FeeSchedule {
  id: string;
  schoolId: string;
  academicYear: string;
  termName: string;
  className: string;
  version: number;
  status: string;
  lines: Array<{ votehead: string; amount: string; currency: 'KES' }>;
  totalAmount: string;
}

export interface VoteheadCategory {
  id: string;
  name: string;
  description: string;
  priority: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface FeeWriteOffRequest {
  id: string;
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
  approverName?: string;
  decisionNote?: string;
  decidedAt?: string;
  counterJournalId?: string;
}

export interface BankAccount {
  id: string;
  accountName: string;
  bankName: string;
  accountNumberMasked: string;
  currency: 'KES';
  bookBalanceKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PaymentGatewayChannel {
  id: string;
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
  name: string;
  category: string;
  contactMasked: string;
  owedKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface SupplierPayment {
  id: string;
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
  code: string;
  accountName: string;
  classCode: '1000' | '2000' | '3000' | '4000' | '5000';
  classification: 'ASSETS' | 'LIABILITIES' | 'EQUITY' | 'REVENUE' | 'EXPENSES';
  description: string;
  normalSide: 'DEBIT' | 'CREDIT';
  openingBalanceKes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface BookkeepingAccountRow extends ChartAccount {
  debitMovementKes: string;
  creditMovementKes: string;
  balanceKes: string;
  debitBalanceKes: string;
  creditBalanceKes: string;
}

export interface BookkeepingSummary {
  classTotals: {
    ASSETS: string;
    LIABILITIES: string;
    EQUITY: string;
    REVENUE: string;
    EXPENSES: string;
  };
  accounts: BookkeepingAccountRow[];
  trialBalance: {
    rows: Array<{
      code: string;
      accountName: string;
      classification: string;
      debitKes: string;
      creditKes: string;
    }>;
    totalDebitKes: string;
    totalCreditKes: string;
    balanced: boolean;
  };
  financialStatements: {
    totalRevenueKes: string;
    totalExpensesKes: string;
    netSurplusKes: string;
    totalAssetsKes: string;
    totalLiabilitiesKes: string;
    totalEquityAndSurplusKes: string;
    balanceSheetBalanced: boolean;
  };
}

export interface FixedAsset {
  id: string;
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
  title: string;
  body: string;
  audience: 'ALL' | 'PARENTS' | 'STAFF';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  postedBy: string;
  postedAt: string;
}

export interface LibraryBook {
  id: string;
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
  code: string;
  name: string;
  genderSection: 'BOYS' | 'GIRLS';
  matronOrPatron: string;
  bedCapacity: number;
  occupiedBeds: number;
}

export interface BoardingAllocation {
  id: string;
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
  category: ExeatCategory;
  categoryLabel: string;
  policyVersion: number;
  approvalRoute: Array<{ roleCode: string; roleLabel: string }>;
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
  requiredRoleCode: string;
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

export interface ExeatRequestItem {
  id: string;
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
  isOverdue: boolean;
  sensitiveReasonNote?: string;
  sensitiveReasonRestricted?: boolean;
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

export interface ExeatOverviewPayload {
  metrics: {
    currentlyOut: number;
    dueBackToday: number;
    overdue: number;
    pendingApprovals: number;
    pendingGuardianConfirmation: number;
    emergencyPendingReview: number;
  };
  policies: ExeatPolicyRule[];
  requests: ExeatRequestItem[];
  escalations: ExeatOverdueEscalation[];
  reconciliation: Array<{
    learnerId: string;
    learnerNumber: string;
    learnerName: string;
    className: string;
    dormitoryName: string;
    bedNumber: string;
    accountabilityStatus: 'RESIDENT' | 'ON_APPROVED_EXEAT' | 'CHECKED_OUT' | 'EMERGENCY_OUT';
    isOverdue: boolean;
    activeExeatRef?: string;
    expectedReturnAt?: string;
  }>;
  learners: Learner[];
  staff: StaffRecord[];
}


