import crypto from 'node:crypto';
import type {
  AttendanceException,
  AttendanceRegister,
  AuditEvent,
  DailyCloseRun,
  FeeSchedule,
  GrcControl,
  GrcRisk,
  Invoice,
  JournalEntry,
  Learner,
  OutboxEvent,
  PaymentIntent,
  QueueTicket,
  Receipt,
  RefundRequest,
  RegulatoryGate,
  School,
  SchoolClass,
  ServiceCatalogueItem,
  ServicePoint,
  SettlementLine,
  SocChangeRequest,
  SocIncident,
  SyntheticUser,
  Tenant,
  WebhookInboxItem,
  AiSuggestion,
  Assessment,
  AssessmentResult,
  StaffRecord,
  LeaveRequest,
  TransportRoute,
  TripEvent,
  MessageTemplate,
  MessageDelivery,
  TenantSettings,
  InventoryItem,
  PurchaseRequisition,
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
  TermAttendanceDayRecord,
} from './types.ts';

export function sha256Short(input: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(input))
    .digest('hex')
    .slice(0, 16);
}

export interface SeedState {
  tenants: Tenant[];
  schools: School[];
  users: SyntheticUser[];
  classes: SchoolClass[];
  learners: Learner[];
  registers: AttendanceRegister[];
  attendanceExceptions: AttendanceException[];
  feeSchedules: FeeSchedule[];
  invoices: Invoice[];
  paymentIntents: PaymentIntent[];
  webhookInbox: WebhookInboxItem[];
  receipts: Receipt[];
  settlementLines: SettlementLine[];
  journals: JournalEntry[];
  refundRequests: RefundRequest[];
  dailyCloses: DailyCloseRun[];
  servicePoints: ServicePoint[];
  queueTickets: QueueTicket[];
  serviceCatalogue: ServiceCatalogueItem[];
  incidents: SocIncident[];
  changes: SocChangeRequest[];
  risks: GrcRisk[];
  controls: GrcControl[];
  regulatoryGates: RegulatoryGate[];
  auditEvents: AuditEvent[];
  outboxEvents: OutboxEvent[];
  aiSuggestions: AiSuggestion[];
  assessments: Assessment[];
  assessmentResults: AssessmentResult[];
  staff: StaffRecord[];
  leaveRequests: LeaveRequest[];
  transportRoutes: TransportRoute[];
  tripEvents: TripEvent[];
  messageTemplates: MessageTemplate[];
  messageDeliveries: MessageDelivery[];
  tenantSettings: TenantSettings[];
  inventoryItems: InventoryItem[];
  purchaseRequisitions: PurchaseRequisition[];
  voteheads: VoteheadCategory[];
  feeWriteOffs: FeeWriteOffRequest[];
  bankAccounts: BankAccount[];
  paymentChannels: PaymentGatewayChannel[];
  suppliers: SupplierAccount[];
  supplierPayments: SupplierPayment[];
  chartOfAccounts: ChartAccount[];
  fixedAssets: FixedAsset[];
  subjectAttendance: SubjectAttendanceRecord[];
  academicTransitions: AcademicTransitionBatch[];
  termAttendanceDays: TermAttendanceDayRecord[];
}

export const TENANT_A_ID = '6b8b8d7e-2c0e-4b4c-ae70-7e2b6fbc0101';
export const TENANT_B_ID = '9a4c1d2e-5f7b-4810-9c22-1d3e4f5a6b02';

export function createSyntheticSeed(): SeedState {
  const tenants: Tenant[] = [
    {
      id: TENANT_A_ID,
      slug: 'acacia-ridge',
      name: 'Acacia Ridge Academy Group',
      timezone: 'Africa/Nairobi',
      status: 'ACTIVE',
    },
    {
      id: TENANT_B_ID,
      slug: 'coastline-prep',
      name: 'Coastline Preparatory Trust',
      timezone: 'Africa/Nairobi',
      status: 'ACTIVE',
    },
  ];

  const schools: School[] = [
    {
      id: '11111111-1111-4111-8111-111111110101',
      tenantId: TENANT_A_ID,
      schoolCode: 'ARA-NRB-01',
      name: 'Acacia Ridge Senior School',
      level: 'Secondary (CBE / 8-4-4 Transition)',
      county: 'Nairobi County',
      status: 'ACTIVE',
      campuses: [
        {
          id: 'c101',
          tenantId: TENANT_A_ID,
          schoolId: '11111111-1111-4111-8111-111111110101',
          code: 'KAREN-MAIN',
          name: 'Karen Main Campus',
          status: 'ACTIVE',
        },
        {
          id: 'c102',
          tenantId: TENANT_A_ID,
          schoolId: '11111111-1111-4111-8111-111111110101',
          code: 'LANGATA-SCI',
          name: 'Langata Science Annex',
          status: 'ACTIVE',
        },
      ],
      activeTerm: {
        academicYear: '2026',
        termName: 'Term 3 — 2026',
        startDate: '2026-09-01',
        endDate: '2026-11-27',
      },
    },
    {
      id: '22222222-2222-4222-8222-222222220201',
      tenantId: TENANT_B_ID,
      schoolCode: 'CPT-MBA-01',
      name: 'Coastline Preparatory Mombasa',
      level: 'Junior & Senior School',
      county: 'Mombasa County',
      status: 'ACTIVE',
      campuses: [
        {
          id: 'c201',
          tenantId: TENANT_B_ID,
          schoolId: '22222222-2222-4222-8222-222222220201',
          code: 'NYALI-MAIN',
          name: 'Nyali Coastal Campus',
          status: 'ACTIVE',
        },
      ],
      activeTerm: {
        academicYear: '2026',
        termName: 'Term 3 — 2026',
        startDate: '2026-09-01',
        endDate: '2026-11-27',
      },
    },
  ];

  const users: SyntheticUser[] = [
    {
      id: 'u-a-principal',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-principal',
      email: 'principal.syn@acacia-ridge.example.ke',
      fullName: 'Dr. Grace Wanjiku (Principal)',
      role: 'PRINCIPAL',
      roleLabel: 'Principal / Head Teacher',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-a-bur', 'sp-a-adm'],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-bursar',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-bursar',
      email: 'bursar.syn@acacia-ridge.example.ke',
      fullName: 'Samuel Ochieng (Bursar)',
      role: 'BURSAR',
      roleLabel: 'Bursar (Finance Preparer)',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-a-bur'],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-approver',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-finapp',
      email: 'approver.syn@acacia-ridge.example.ke',
      fullName: 'Miriam Mutua (Finance Approver)',
      role: 'FINANCE_APPROVER',
      roleLabel: 'Independent Finance Approver',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: [],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-teacher',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-teacher',
      email: 'kamau.syn@acacia-ridge.example.ke',
      fullName: 'Peter Kamau (Class Teacher — Grade 8 East)',
      role: 'TEACHER',
      roleLabel: 'Class Teacher',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: ['cls-a-g8e'],
      assignedServicePointIds: [],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-soc',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-soc',
      email: 'soc.syn@acacia-ridge.example.ke',
      fullName: 'Faith Chebet (Service Desk / SOC)',
      role: 'SERVICE_DESK',
      roleLabel: 'Service Desk Agent',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-a-bur', 'sp-a-adm'],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-dpo',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-dpo',
      email: 'dpo.syn@acacia-ridge.example.ke',
      fullName: 'Daniel Kiprop (DPO & Audit Reviewer)',
      role: 'DPO_AUDITOR',
      roleLabel: 'DPO / Security Reviewer',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: [],
      status: 'ACTIVE',
    },
    {
      id: 'u-b-principal',
      tenantId: TENANT_B_ID,
      oidcSubject: 'oidc|syn-cpt-principal',
      email: 'principal.syn@coastline-prep.example.ke',
      fullName: 'Hassan Mwangi (Principal — Coastline)',
      role: 'PRINCIPAL',
      roleLabel: 'Principal / Head Teacher',
      schoolIds: ['22222222-2222-4222-8222-222222220201'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-b-bur'],
      status: 'ACTIVE',
    },
    {
      id: 'u-b-bursar',
      tenantId: TENANT_B_ID,
      oidcSubject: 'oidc|syn-cpt-bursar',
      email: 'bursar.syn@coastline-prep.example.ke',
      fullName: 'Amina Salim (Bursar — Coastline)',
      role: 'BURSAR',
      roleLabel: 'Bursar (Finance Preparer)',
      schoolIds: ['22222222-2222-4222-8222-222222220201'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-b-bur'],
      status: 'ACTIVE',
    },
    {
      id: 'u-a-parent',
      tenantId: TENANT_A_ID,
      oidcSubject: 'oidc|syn-ara-parent-01',
      email: 'wambui.guardian@acacia-ridge.example.ke',
      fullName: 'Wambui Kariuki (Verified Guardian)',
      role: 'PARENT',
      roleLabel: 'Parent / Verified Guardian',
      schoolIds: ['11111111-1111-4111-8111-111111110101'],
      assignedClassIds: [],
      assignedServicePointIds: ['sp-a-bur', 'sp-a-adm'],
      linkedLearnerIds: ['lrn-a-001'],
      status: 'ACTIVE',
    },
  ];

  const classes: SchoolClass[] = [
    {
      id: 'cls-a-g8e',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      code: 'G8-E',
      name: 'Grade 8 East',
      stream: 'East',
      assignedTeacherId: 'u-a-teacher',
      assignedTeacherName: 'Peter Kamau',
      learnerCount: 3,
    },
    {
      id: 'cls-a-g9w',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      code: 'G9-W',
      name: 'Grade 9 West',
      stream: 'West',
      assignedTeacherId: 'u-a-other-teacher',
      assignedTeacherName: 'Beatrice Njoroge',
      learnerCount: 2,
    },
    {
      id: 'cls-a-g7c',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      code: 'G7-C',
      name: 'Grade 7 Central',
      stream: 'Central',
      assignedTeacherId: 'u-a-other-teacher',
      assignedTeacherName: 'Beatrice Njoroge',
      learnerCount: 2,
    },
    {
      id: 'cls-b-g7n',
      tenantId: TENANT_B_ID,
      schoolId: '22222222-2222-4222-8222-222222220201',
      code: 'G7-N',
      name: 'Grade 7 North',
      stream: 'North',
      assignedTeacherId: 'u-b-teacher',
      assignedTeacherName: 'Josephine Bakari',
      learnerCount: 2,
    },
    ...Array.from({ length: 9 }, (_, index): SchoolClass => {
      const gradeNumber = index + 1;
      return {
        id: `cls-a-g${gradeNumber}`,
        tenantId: TENANT_A_ID,
        schoolId: '11111111-1111-4111-8111-111111110101',
        code: `G${gradeNumber}`,
        name: `Grade ${gradeNumber}`,
        stream: 'Main',
        assignedTeacherId: '',
        assignedTeacherName: 'Unassigned',
        learnerCount: 0,
      };
    }),
    {
      id: 'cls-a-pg',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      code: 'PG',
      name: 'Playgroup',
      stream: 'Main',
      assignedTeacherId: '',
      assignedTeacherName: 'Unassigned',
      learnerCount: 0,
    },
  ];

  const learners: Learner[] = [
    {
      id: 'lrn-a-001',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0101',
      firstName: 'Amani',
      lastName: 'Kariuki',
      gender: 'FEMALE',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-12',
      guardians: [
        {
          guardianId: 'grd-a-001',
          fullName: 'Wambui Kariuki',
          relationship: 'Mother',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-011',
          maskedPhone: '+254 7** *** 104',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-a-002',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0102',
      firstName: 'Brian',
      lastName: 'Otieno',
      gender: 'MALE',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-12',
      guardians: [
        {
          guardianId: 'grd-a-002',
          fullName: 'George Otieno',
          relationship: 'Father',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-019',
          maskedPhone: '+254 7** *** 288',
          consentPurpose: 'Academic, Transport & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-a-003',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0103',
      firstName: 'Zuri',
      lastName: 'Mwenda',
      gender: 'FEMALE',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-14',
      guardians: [
        {
          guardianId: 'grd-a-003',
          fullName: 'Esther Mwenda',
          relationship: 'Legal Guardian',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-034',
          maskedPhone: '+254 7** *** 419',
          consentPurpose: 'Fee Notices Only',
        },
      ],
    },
    {
      id: 'lrn-a-004',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0201',
      firstName: 'Kevin',
      lastName: 'Kiplagat',
      gender: 'MALE',
      classId: 'cls-a-g9w',
      className: 'Grade 9 West',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-12',
      guardians: [
        {
          guardianId: 'grd-a-004',
          fullName: 'Rose Kiplagat',
          relationship: 'Mother',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-041',
          maskedPhone: '+254 7** *** 512',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-a-005',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0202',
      firstName: 'Neema',
      lastName: 'Mutiso',
      gender: 'FEMALE',
      classId: 'cls-a-g9w',
      className: 'Grade 9 West',
      enrolmentStatus: 'TRANSFERRED',
      enrolmentEffectiveDate: '2026-09-10',
      guardians: [
        {
          guardianId: 'grd-a-005',
          fullName: 'David Mutiso',
          relationship: 'Father',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-052',
          maskedPhone: '+254 7** *** 630',
          consentPurpose: 'Records Transfer',
        },
      ],
    },
    {
      id: 'lrn-a-006',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0203',
      firstName: 'Makena',
      lastName: 'Gitonga',
      gender: 'FEMALE',
      classId: 'cls-a-g9w',
      className: 'Grade 9 West',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-14',
      guardians: [
        {
          guardianId: 'grd-a-006',
          fullName: 'Jane Gitonga',
          relationship: 'Mother',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-061',
          maskedPhone: '+254 7** *** 715',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-a-007',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0301',
      firstName: 'Baraka',
      lastName: 'Ndwiga',
      gender: 'MALE',
      classId: 'cls-a-g7c',
      className: 'Grade 7 Central',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-09-02',
      guardians: [
        {
          guardianId: 'grd-a-007',
          fullName: 'Mercy Ndwiga',
          relationship: 'Legal Guardian',
          authorityStatus: 'PENDING_VERIFICATION',
          evidenceRef: 'PENDING-COURT-CERT-07',
          maskedPhone: '+254 7** *** 823',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-a-008',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      learnerNumber: 'SYN-ARA-2026-0302',
      firstName: 'Imani',
      lastName: 'Kilonzo',
      gender: 'FEMALE',
      classId: 'cls-a-g7c',
      className: 'Grade 7 Central',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-09-02',
      guardians: [
        {
          guardianId: 'grd-a-008',
          fullName: 'Paul Kilonzo',
          relationship: 'Father',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'AUTH-EVD-2026-079',
          maskedPhone: '+254 7** *** 844',
          consentPurpose: 'Academic, Transport & Fee Notices',
        },
      ],
    },
    {
      id: 'lrn-b-001',
      tenantId: TENANT_B_ID,
      schoolId: '22222222-2222-4222-8222-222222220201',
      learnerNumber: 'SYN-CPT-2026-0001',
      firstName: 'Tariq',
      lastName: 'Juma',
      gender: 'MALE',
      classId: 'cls-b-g7n',
      className: 'Grade 7 North',
      enrolmentStatus: 'ACTIVE',
      enrolmentEffectiveDate: '2026-01-15',
      guardians: [
        {
          guardianId: 'grd-b-001',
          fullName: 'Halima Juma',
          relationship: 'Mother',
          authorityStatus: 'VERIFIED',
          evidenceRef: 'CPT-AUTH-009',
          maskedPhone: '+254 7** *** 901',
          consentPurpose: 'Academic & Fee Notices',
        },
      ],
    },
  ];

  const registers: AttendanceRegister[] = [
    {
      id: 'reg-a-g8e-am',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      sessionDate: '2026-11-28',
      sessionCode: 'MORNING',
      status: 'SUBMITTED_LOCKED',
      assignedTeacherId: 'u-a-teacher',
      assignedTeacherName: 'Peter Kamau',
      submittedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      submittedAt: '2026-11-28T05:10:00Z',
      events: [
        {
          id: 'att-ev-1',
          registerId: 'reg-a-g8e-am',
          learnerId: 'lrn-a-001',
          learnerNumber: 'SYN-ARA-2026-0101',
          learnerName: 'Amani Kariuki',
          code: 'PRESENT',
          actorId: 'u-a-teacher',
          actorName: 'Peter Kamau',
          recordedAt: '2026-11-28T05:06:00Z',
          revision: 1,
        },
        {
          id: 'att-ev-2',
          registerId: 'reg-a-g8e-am',
          learnerId: 'lrn-a-002',
          learnerNumber: 'SYN-ARA-2026-0102',
          learnerName: 'Brian Otieno',
          code: 'LATE',
          actorId: 'u-a-teacher',
          actorName: 'Peter Kamau',
          recordedAt: '2026-11-28T05:07:00Z',
          revision: 1,
          note: 'Arrived 08:12 EAT with route bus B2.',
        },
        {
          id: 'att-ev-3',
          registerId: 'reg-a-g8e-am',
          learnerId: 'lrn-a-003',
          learnerNumber: 'SYN-ARA-2026-0103',
          learnerName: 'Zuri Mwenda',
          code: 'AUTHORISED_ABSENCE',
          actorId: 'u-a-teacher',
          actorName: 'Peter Kamau',
          recordedAt: '2026-11-28T05:08:00Z',
          revision: 1,
          note: 'Medical clinic note submitted by verified guardian.',
        },
      ],
    },
    {
      id: 'reg-a-g9w-am',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      classId: 'cls-a-g9w',
      className: 'Grade 9 West',
      sessionDate: '2026-11-28',
      sessionCode: 'MORNING',
      status: 'MISSING_REGISTER',
      assignedTeacherId: 'u-a-other-teacher',
      assignedTeacherName: 'Beatrice Njoroge',
      events: [],
    },
    {
      id: 'reg-b-g7n-am',
      tenantId: TENANT_B_ID,
      schoolId: '22222222-2222-4222-8222-222222220201',
      classId: 'cls-b-g7n',
      className: 'Grade 7 North',
      sessionDate: '2026-11-28',
      sessionCode: 'MORNING',
      status: 'SUBMITTED_LOCKED',
      assignedTeacherId: 'u-b-teacher',
      assignedTeacherName: 'Josephine Bakari',
      submittedBy: 'Josephine Bakari',
      submittedAt: '2026-11-28T05:15:00Z',
      events: [
        {
          id: 'att-ev-b1',
          registerId: 'reg-b-g7n-am',
          learnerId: 'lrn-b-001',
          learnerNumber: 'SYN-CPT-2026-0001',
          learnerName: 'Tariq Juma',
          code: 'PRESENT',
          actorId: 'u-b-teacher',
          actorName: 'Josephine Bakari',
          recordedAt: '2026-11-28T05:12:00Z',
          revision: 1,
        },
      ],
    },
  ];

  const attendanceExceptions: AttendanceException[] = [
    {
      id: 'exc-att-001',
      tenantId: TENANT_A_ID,
      registerId: 'reg-a-g9w-am',
      className: 'Grade 9 West',
      learnerId: 'lrn-a-004',
      learnerNumber: 'SYN-ARA-2026-0201',
      learnerName: 'Kevin Kiplagat',
      exceptionType: 'MISSING_REGISTER_FOLLOWUP',
      reason: 'Grade 9 West morning register not yet submitted; learners are NOT marked absent (LPA-004).',
      evidenceRef: 'REG-MISSING-20261128-G9W',
      ownerId: 'u-a-principal',
      ownerName: 'Dr. Grace Wanjiku (Principal)',
      status: 'OPEN',
      openedAt: '2026-11-28T05:30:00Z',
    },
  ];

  const feeSchedules: FeeSchedule[] = [
    {
      id: 'fsch-a-2026-t3',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      academicYear: '2026',
      termName: 'Term 3 — 2026',
      className: 'Grade 8 & 9 Day Scholar',
      version: 2,
      status: 'APPROVED',
      lines: [
        { votehead: 'Tuition & Academic Resources', amount: '28500.00', currency: 'KES' },
        { votehead: 'Meals & Kitchen Program', amount: '9500.00', currency: 'KES' },
        { votehead: 'Science Lab & CBE Activity Levy', amount: '4500.00', currency: 'KES' },
      ],
      totalAmount: '42500.00',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'd9f41d1e-0f61-48a4-9a3e-2f5e3b2f0202',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      invoiceNo: 'SYN-INV-2026-00041',
      learnerId: 'lrn-a-001',
      learnerNumber: 'SYN-ARA-2026-0101',
      learnerName: 'Amani Kariuki',
      termLabel: 'Term 3 — 2026',
      totalAmount: '42500.00',
      allocatedAmount: '30000.00',
      balanceAmount: '12500.00',
      currency: 'KES',
      status: 'PARTIAL',
      issuedAt: '2026-09-02T07:00:00Z',
      voteheads: [
        { votehead: 'Tuition & Academic Resources', amount: '28500.00', allocated: '28500.00' },
        { votehead: 'Meals & Kitchen Program', amount: '9500.00', allocated: '1500.00' },
        { votehead: 'Science Lab & CBE Activity Levy', amount: '4500.00', allocated: '0.00' },
      ],
    },
    {
      id: 'inv-a-00042',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      invoiceNo: 'SYN-INV-2026-00042',
      learnerId: 'lrn-a-002',
      learnerNumber: 'SYN-ARA-2026-0102',
      learnerName: 'Brian Otieno',
      termLabel: 'Term 3 — 2026',
      totalAmount: '42500.00',
      allocatedAmount: '42500.00',
      balanceAmount: '0.00',
      currency: 'KES',
      status: 'PAID',
      issuedAt: '2026-09-02T07:00:00Z',
      voteheads: [
        { votehead: 'Tuition & Academic Resources', amount: '28500.00', allocated: '28500.00' },
        { votehead: 'Meals & Kitchen Program', amount: '9500.00', allocated: '9500.00' },
        { votehead: 'Science Lab & CBE Activity Levy', amount: '4500.00', allocated: '4500.00' },
      ],
    },
    {
      id: 'inv-b-00011',
      tenantId: TENANT_B_ID,
      schoolId: '22222222-2222-4222-8222-222222220201',
      invoiceNo: 'SYN-CPT-2026-00011',
      learnerId: 'lrn-b-001',
      learnerNumber: 'SYN-CPT-2026-0001',
      learnerName: 'Tariq Juma',
      termLabel: 'Term 3 — 2026',
      totalAmount: '38000.00',
      allocatedAmount: '38000.00',
      balanceAmount: '0.00',
      currency: 'KES',
      status: 'PAID',
      issuedAt: '2026-09-03T08:00:00Z',
      voteheads: [{ votehead: 'Tuition & Coastal Lab Levy', amount: '38000.00', allocated: '38000.00' }],
    },
  ];

  const paymentIntents: PaymentIntent[] = [
    {
      id: '0fd44f90-59fb-42c5-8b3d-45c8e10f0303',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      invoiceId: 'd9f41d1e-0f61-48a4-9a3e-2f5e3b2f0202',
      clientReference: 'SYN-INV-2026-00041',
      channelCode: 'MOBILE_MONEY_PROVIDER_A',
      idempotencyKey: 'idem-seed-001',
      amount: '12500.00',
      currency: 'KES',
      status: 'PENDING_PROVIDER',
      providerReference: null,
      createdAt: '2026-11-28T04:10:00Z',
    },
  ];

  const webhookInbox: WebhookInboxItem[] = [
    {
      id: 'wh-a-001',
      tenantId: TENANT_A_ID,
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerEventId: 'SYN-EVT-89910',
      providerTransactionRef: 'SYN-TXN-69910',
      eventType: 'PAYMENT_CONFIRMED',
      merchantReference: 'SYN-INV-2026-00042',
      amount: '179500.00',
      currency: 'KES',
      verified: true,
      verificationMethod: 'PROVIDER_SIGNATURE',
      processStatus: 'PROCESSED',
      receivedAt: '2026-11-28T03:45:00Z',
    },
    {
      id: 'wh-a-002',
      tenantId: TENANT_A_ID,
      providerCode: 'BANK_PAYBILL_B',
      providerEventId: 'SYN-EVT-89915',
      providerTransactionRef: 'SYN-TXN-69915',
      eventType: 'PAYMENT_CONFIRMED',
      merchantReference: 'AMBIGUOUS-REF-KARIUKI',
      amount: '2500.00',
      currency: 'KES',
      verified: true,
      verificationMethod: 'PROVIDER_SIGNATURE',
      processStatus: 'PROCESSED',
      receivedAt: '2026-11-28T04:05:00Z',
    },
    {
      id: 'wh-a-003',
      tenantId: TENANT_A_ID,
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerEventId: 'SYN-EVT-89919',
      providerTransactionRef: 'SYN-TXN-69919',
      eventType: 'PAYMENT_CONFIRMED',
      merchantReference: 'SYN-INV-2026-00041',
      amount: '2500.00',
      currency: 'KES',
      verified: true,
      verificationMethod: 'PROVIDER_SIGNATURE',
      processStatus: 'PENDING_PROCESSING',
      receivedAt: '2026-11-28T05:18:00Z',
    },
  ];

  const receipts: Receipt[] = [
    {
      id: 'rcpt-a-001',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      receiptNo: 'SYN-RCPT-2026-0881',
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerTransactionRef: 'SYN-TXN-69910',
      payerHint: 'SYN-ARA-2026-0102 / Batch Verified',
      amount: '179500.00',
      allocatedAmount: '179500.00',
      unallocatedAmount: '0.00',
      currency: 'KES',
      receiptStatus: 'VERIFIED',
      allocationStatus: 'FULL',
      settlementStatus: 'MATCHED',
      ledgerStatus: 'POSTED',
      receivedAt: '2026-11-28T03:45:05Z',
      allocations: [
        {
          id: 'alloc-seed-1',
          invoiceId: 'inv-a-00042',
          invoiceNo: 'SYN-INV-2026-00042',
          votehead: 'Term 3 Consolidated Batch',
          amount: '179500.00',
          allocatedBy: 'Samuel Ochieng (Bursar)',
          allocatedAt: '2026-11-28T03:50:00Z',
        },
      ],
    },
    {
      id: 'rcpt-a-002',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      receiptNo: 'SYN-RCPT-2026-0882',
      providerCode: 'BANK_PAYBILL_B',
      providerTransactionRef: 'SYN-TXN-69915',
      payerHint: 'Payer Ref "KARIUKI" matches multiple records — Review Required',
      amount: '2500.00',
      allocatedAmount: '0.00',
      unallocatedAmount: '2500.00',
      currency: 'KES',
      receiptStatus: 'VERIFIED',
      allocationStatus: 'UNALLOCATED',
      settlementStatus: 'PENDING',
      ledgerStatus: 'POSTED',
      suspenseReason: 'Ambiguous payer reference ("AMBIGUOUS-REF-KARIUKI"); manual Bursar review required (FIN-005).',
      suspenseOwner: 'Samuel Ochieng (Bursar)',
      receivedAt: '2026-11-28T04:05:10Z',
      allocations: [],
    },
    {
      id: 'rcpt-a-003',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      receiptNo: 'SYN-RCPT-2026-0883',
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerTransactionRef: 'SYN-TXN-69918',
      payerHint: 'Provider settlement timing gap (KES 2,500.00)',
      amount: '2500.00',
      allocatedAmount: '2500.00',
      unallocatedAmount: '0.00',
      currency: 'KES',
      receiptStatus: 'VERIFIED',
      allocationStatus: 'FULL',
      settlementStatus: 'DISPUTED',
      ledgerStatus: 'POSTED',
      receivedAt: '2026-11-28T04:12:00Z',
      allocations: [
        {
          id: 'alloc-seed-2',
          invoiceId: 'd9f41d1e-0f61-48a4-9a3e-2f5e3b2f0202',
          invoiceNo: 'SYN-INV-2026-00041',
          votehead: 'Meals & Kitchen Program',
          amount: '2500.00',
          allocatedBy: 'Samuel Ochieng (Bursar)',
          allocatedAt: '2026-11-28T04:15:00Z',
        },
      ],
    },
  ];

  const settlementLines: SettlementLine[] = [
    {
      id: 'stl-a-001',
      tenantId: TENANT_A_ID,
      batchRef: 'STL-BATCH-20261128-01',
      valueDate: '2026-11-28',
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerTransactionRef: 'SYN-TXN-69910',
      amount: '179500.00',
      feeAmount: '0.00',
      currency: 'KES',
      matchStatus: 'MATCHED',
      note: 'Matched on provider reference, amount, KES currency, and value date.',
    },
    {
      id: 'stl-a-002',
      tenantId: TENANT_A_ID,
      batchRef: 'STL-BATCH-20261128-01',
      valueDate: '2026-11-28',
      providerCode: 'BANK_PAYBILL_B',
      providerTransactionRef: 'SYN-TXN-69915',
      amount: '2500.00',
      feeAmount: '0.00',
      currency: 'KES',
      matchStatus: 'UNMATCHED_PROVIDER_ONLY',
      note: 'Provider confirmed; awaiting bank clearing line in T+1 settlement batch.',
    },
    {
      id: 'stl-a-003',
      tenantId: TENANT_A_ID,
      batchRef: 'STL-BATCH-20261128-01',
      valueDate: '2026-11-28',
      providerCode: 'MOBILE_MONEY_PROVIDER_A',
      providerTransactionRef: 'SYN-TXN-69918',
      amount: '2500.00',
      feeAmount: '0.00',
      currency: 'KES',
      matchStatus: 'DISPUTED',
      note: 'Provider reversal query raised; excluded from matched settlement pending confirmation.',
    },
  ];

  const journals: JournalEntry[] = [
    {
      id: 'jrn-a-001',
      tenantId: TENANT_A_ID,
      journalNo: 'SYN-JRN-2026-0401',
      entryDate: '2026-11-28',
      sourceType: 'RECEIPT_ALLOCATION',
      sourceRef: 'SYN-RCPT-2026-0881',
      description: 'Verified collection & Term 3 votehead allocation (Batch 0881)',
      status: 'POSTED',
      postedBy: 'Samuel Ochieng (Bursar)',
      postedAt: '2026-11-28T03:50:10Z',
      totalDebit: '179500.00',
      totalCredit: '179500.00',
      lines: [
        { accountCode: '1120', accountName: 'Mobile Money Clearing Account', debit: '179500.00', credit: '0.00' },
        { accountCode: '1210', accountName: 'Student Fees Receivable', debit: '0.00', credit: '179500.00' },
      ],
    },
    {
      id: 'jrn-a-002',
      tenantId: TENANT_A_ID,
      journalNo: 'SYN-JRN-2026-0402',
      entryDate: '2026-11-28',
      sourceType: 'RECEIPT_ALLOCATION',
      sourceRef: 'SYN-RCPT-2026-0882',
      description: 'Unallocated receipt posted to Fee Suspense Liability (FIN-003)',
      status: 'POSTED',
      postedBy: 'Samuel Ochieng (Bursar)',
      postedAt: '2026-11-28T04:05:15Z',
      totalDebit: '2500.00',
      totalCredit: '2500.00',
      lines: [
        { accountCode: '1130', accountName: 'Bank Paybill Clearing Account', debit: '2500.00', credit: '0.00' },
        { accountCode: '2190', accountName: 'Unallocated Receipts Suspense', debit: '0.00', credit: '2500.00' },
      ],
    },
  ];

  const refundRequests: RefundRequest[] = [
    {
      id: 'ref-a-001',
      tenantId: TENANT_A_ID,
      sourceReceiptId: 'rcpt-a-003',
      sourceReceiptNo: 'SYN-RCPT-2026-0883',
      amount: '2500.00',
      currency: 'KES',
      reason: 'Duplicate guardian mobile money payment confirmed against statement; return KES 2,500.00.',
      evidenceRef: 'EVD-REF-2026-014',
      requesterId: 'u-a-bursar',
      requesterName: 'Samuel Ochieng (Bursar)',
      requestedAt: '2026-11-28T04:40:00Z',
      status: 'PENDING_APPROVAL',
    },
  ];

  const dailyCloses: DailyCloseRun[] = [
    {
      id: 'dsfc-a-20261128',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      schoolName: 'Acacia Ridge Senior School',
      closeDate: '2026-11-28',
      cutoffTime: '17:00 EAT',
      timezone: 'Africa/Nairobi',
      version: 1,
      state: 'REVIEW_REQUIRED',
      preparerId: 'u-a-bursar',
      preparerName: 'Samuel Ochieng (Bursar)',
      snapshotHash: sha256Short({ closeDate: '2026-11-28', confirmed: '184500.00', matched: '179500.00' }),
      summary: {
        providerConfirmedTotal: '184500.00',
        settlementMatchedTotal: '179500.00',
        unmatchedVarianceTotal: '5000.00',
        unallocatedReceiptsTotal: '2500.00',
        callbackInboxPendingCount: 1,
        postedJournalsBalanced: true,
        bankStatementImported: true,
      },
      checks: [
        { checkNo: 1, label: 'Close date, cut-off, timezone & preparer', status: 'PASS', metricValue: '2026-11-28 · 17:00 EAT', owner: 'Bursar', note: 'Preparer assigned' },
        { checkNo: 2, label: 'Payment-channel health & outage windows', status: 'PASS', metricValue: 'No active outage', owner: 'SOC', note: 'Callback latency elevated earlier' },
        { checkNo: 3, label: 'Payment intents vs provider-confirmed & inbox', status: 'RECORDED', metricValue: 'KES 184,500.00', owner: 'Finance', note: 'Provider-confirmed total recorded' },
        { checkNo: 4, label: 'Callback processing lag & pending events', status: 'REVIEW', metricValue: '1 pending event', owner: 'Integration', note: 'SYN-EVT-89919 queued in inbox' },
        { checkNo: 5, label: 'Provider settlement batches & bank statements', status: 'PASS', metricValue: 'Imported', owner: 'Bursar', note: 'STL-BATCH-20261128-01' },
        { checkNo: 6, label: 'Settlement matched total vs provider confirmed', status: 'EXCEPTION', metricValue: 'Variance KES 5,000.00', owner: 'Bursar', note: 'T+1 clearing + disputed line' },
        { checkNo: 7, label: 'Unallocated receipt queue & ageing', status: 'EXCEPTION', metricValue: 'KES 2,500.00 (1 item)', owner: 'Bursar', note: 'Ambiguous payer ref KARIUKI' },
        { checkNo: 8, label: 'Duplicate, unmatched, disputed & reversed items', status: 'REVIEW', metricValue: '1 disputed · 1 pending', owner: 'Finance Approver', note: 'Visible — No forced-zero applied' },
        { checkNo: 9, label: 'Invoice / votehead allocations & advances', status: 'PASS', metricValue: 'KES 182,000.00 allocated', owner: 'Bursar', note: 'Within receipt bounds' },
        { checkNo: 10, label: 'Cashbook & bank reconciliation', status: 'PASS', metricValue: 'Bank statement imported', owner: 'Bursar', note: 'Matched + exceptions classified' },
        { checkNo: 11, label: 'Ledger posting completeness & balanced journals', status: 'PASS', metricValue: 'Debits = Credits', owner: 'Ledger', note: '100% posted journals balanced' },
        { checkNo: 12, label: 'Manual journals, reversals & refunds with approval', status: 'REVIEW', metricValue: '1 refund pending', owner: 'Finance Approver', note: 'Maker-checker required' },
        { checkNo: 13, label: 'Exceptions with owner, age & next action', status: 'RECORDED', metricValue: '2 open exceptions', owner: 'Bursar', note: 'Follow-up dates assigned' },
        { checkNo: 14, label: 'Immutable close snapshot & variance report', status: 'PASS', metricValue: 'Hash locked on submit', owner: 'System', note: 'Snapshot ready' },
        { checkNo: 15, label: 'Preparer submit & independent approver sign-off', status: 'REVIEW', metricValue: 'Pending sign-off', owner: 'Finance Approver', note: 'Preparer cannot self-sign (TEST-014)' },
        { checkNo: 16, label: 'Publish close report with accepted exceptions', status: 'REVIEW', metricValue: 'Not closed', owner: 'Principal / Approver', note: 'Awaiting independent decision' },
      ],
      exceptions: [
        {
          id: 'dexc-1',
          category: 'Settlement Timing & Disputed Variance',
          amount: '5000.00',
          owner: 'Samuel Ochieng (Bursar)',
          ageHours: 2,
          reason: 'KES 2,500.00 Bank Paybill T+1 clearing + KES 2,500.00 disputed provider line (SYN-TXN-69918).',
          nextAction: 'Verify T+1 bank settlement batch tomorrow at 09:00 EAT; resolve refund request.',
          policyPermitsCarryForward: true,
          status: 'OPEN',
        },
        {
          id: 'dexc-2',
          category: 'Unallocated Receipt Suspense',
          amount: '2500.00',
          owner: 'Samuel Ochieng (Bursar)',
          ageHours: 1,
          reason: 'Ambiguous payer reference "AMBIGUOUS-REF-KARIUKI" (SYN-RCPT-2026-0882).',
          nextAction: 'Confirm guardian phone & allocate to learner invoice (FIN-005).',
          policyPermitsCarryForward: true,
          status: 'OPEN',
        },
      ],
    },
  ];

  const servicePoints: ServicePoint[] = [
    {
      id: 'sp-a-bur',
      tenantId: TENANT_A_ID,
      campusName: 'Karen Main Campus',
      code: 'BUR-01',
      name: 'Bursar Fee & Receipt Desk',
      serviceType: 'BURSAR_DESK',
      attendantName: 'Samuel Ochieng',
    },
    {
      id: 'sp-a-adm',
      tenantId: TENANT_A_ID,
      campusName: 'Karen Main Campus',
      code: 'ADM-01',
      name: 'Admissions & Enrolment Desk',
      serviceType: 'ADMISSIONS',
      attendantName: 'Faith Chebet',
    },
    {
      id: 'sp-b-bur',
      tenantId: TENANT_B_ID,
      campusName: 'Nyali Coastal Campus',
      code: 'BUR-NYL',
      name: 'Coastline Bursar Counter',
      serviceType: 'BURSAR_DESK',
      attendantName: 'Amina Salim',
    },
  ];

  const queueTickets: QueueTicket[] = [
    {
      id: 'qt-a-001',
      tenantId: TENANT_A_ID,
      servicePointId: 'sp-a-bur',
      servicePointName: 'Bursar Fee & Receipt Desk',
      tokenNumber: 'BUR-014',
      businessDate: '2026-11-28',
      state: 'SERVING',
      priority: 'STANDARD',
      staffInternalNote: 'Guardian verifying Term 3 receipt allocation for SYN-INV-2026-00041 (masked on public screen).',
      issuedAt: '2026-11-28T04:55:00Z',
      calledAt: '2026-11-28T05:02:00Z',
    },
    {
      id: 'qt-a-002',
      tenantId: TENANT_A_ID,
      servicePointId: 'sp-a-bur',
      servicePointName: 'Bursar Fee & Receipt Desk',
      tokenNumber: 'BUR-015',
      businessDate: '2026-11-28',
      state: 'CALLED',
      priority: 'APPOINTMENT',
      priorityReason: 'Scheduled fee-plan consultation',
      staffInternalNote: 'Fee schedule confirmation for Grade 8 guardian.',
      issuedAt: '2026-11-28T05:01:00Z',
      calledAt: '2026-11-28T05:14:00Z',
    },
    {
      id: 'qt-a-003',
      tenantId: TENANT_A_ID,
      servicePointId: 'sp-a-adm',
      servicePointName: 'Admissions & Enrolment Desk',
      tokenNumber: 'ADM-008',
      businessDate: '2026-11-28',
      state: 'WAITING',
      priority: 'STANDARD',
      staffInternalNote: '2027 intake application evidence check.',
      issuedAt: '2026-11-28T05:12:00Z',
    },
  ];

  const serviceCatalogue: ServiceCatalogueItem[] = [
    {
      id: 'svc-a-01',
      tenantId: TENANT_A_ID,
      serviceCode: 'PAY-WEBHOOK-INGEST',
      name: 'Payment Callback & Webhook Inbox',
      ownerTeam: 'Finance & Integrations',
      businessHours: '24x7 Automated',
      supportTier: 'TIER_1',
      targetResponseMins: 15,
      escalationPath: 'Integration Lead → Bursar → Finance Approver',
      healthStatus: 'DEGRADED',
    },
    {
      id: 'svc-a-02',
      tenantId: TENANT_A_ID,
      serviceCode: 'PRESENCE-REGISTER',
      name: 'Supervised Attendance & Register Service',
      ownerTeam: 'Academic Operations',
      businessHours: 'Mon–Sat 06:30–18:00 EAT',
      supportTier: 'TIER_1',
      targetResponseMins: 30,
      escalationPath: 'Academic Lead → Principal',
      healthStatus: 'HEALTHY',
    },
    {
      id: 'svc-a-03',
      tenantId: TENANT_A_ID,
      serviceCode: 'DSFC-LEDGER-CORE',
      name: 'Double-Entry Ledger & Daily Close Engine',
      ownerTeam: 'School Finance Control',
      businessHours: 'Mon–Sat 07:00–20:00 EAT',
      supportTier: 'TIER_1',
      targetResponseMins: 15,
      escalationPath: 'Bursar → Finance Approver → DPO/Audit',
      healthStatus: 'HEALTHY',
    },
    {
      id: 'svc-a-04',
      tenantId: TENANT_A_ID,
      serviceCode: 'SMARTSCHOOL-QUEUE',
      name: 'SmartSchool Service-Point Queue',
      ownerTeam: 'Campus Front Office',
      businessHours: 'Mon–Fri 07:30–17:00 EAT',
      supportTier: 'TIER_2',
      targetResponseMins: 60,
      escalationPath: 'Service Desk → School Admin',
      healthStatus: 'HEALTHY',
    },
  ];

  const incidents: SocIncident[] = [
    {
      id: 'inc-a-001',
      tenantId: TENANT_A_ID,
      incidentNo: 'INC-2026-019',
      title: 'Mobile Money Provider A callback processing lag > 120s',
      serviceCode: 'PAY-WEBHOOK-INGEST',
      severity: 'SEV-2',
      status: 'INVESTIGATING',
      ownerName: 'Faith Chebet (Service Desk / SOC)',
      slaRemainingMins: 22,
      slaState: 'ON_TRACK',
      openedAt: '2026-11-28T05:19:00Z',
      timeline: [
        {
          timestamp: '2026-11-28T05:19:00Z',
          actor: 'SOC Telemetry',
          action: 'ALERT_INGESTED',
          detail: 'Webhook inbox lag threshold (>90s) triggered incident candidate.',
        },
        {
          timestamp: '2026-11-28T05:21:00Z',
          actor: 'Faith Chebet (Service Desk / SOC)',
          action: 'ASSIGNED_OWNER',
          detail: 'Triaged as SEV-2; durable webhook inbox preserved all callbacks without data loss.',
        },
      ],
    },
  ];

  const changes: SocChangeRequest[] = [
    {
      id: 'chg-a-001',
      tenantId: TENANT_A_ID,
      changeNo: 'CHG-2026-007',
      title: 'Increase Mobile Money Provider A webhook worker concurrency from 2 to 4',
      affectedService: 'PAY-WEBHOOK-INGEST',
      riskLevel: 'MEDIUM',
      testEvidence: 'Sandbox idempotency & duplicate-event contract suite passed (TEST-004, TEST-019).',
      rollbackPlan: 'Revert worker concurrency env config and restart worker pool (< 2 mins).',
      maintenanceWindow: '2026-11-28 19:00–19:30 EAT',
      requesterId: 'u-a-soc',
      requesterName: 'Faith Chebet (Service Desk / SOC)',
      status: 'PROPOSED',
    },
  ];

  const risks: GrcRisk[] = [
    {
      id: 'rsk-a-001',
      tenantId: TENANT_A_ID,
      code: 'RISK-003',
      title: 'Duplicate or unverified mobile-money callbacks altering fee balances',
      domain: 'Finance & Integrations',
      owner: 'Samuel Ochieng (Bursar)',
      likelihood: 'MEDIUM',
      impact: 'HIGH',
      treatment: 'Durable webhook inbox + signature check + unique provider/event key + DSFC review.',
      status: 'CONTROLLED',
      overdue: false,
    },
    {
      id: 'rsk-a-002',
      tenantId: TENANT_A_ID,
      code: 'RISK-014',
      title: 'Unsubmitted morning registers misread as learner truancy',
      domain: 'Learner Safeguarding',
      owner: 'Dr. Grace Wanjiku (Principal)',
      likelihood: 'MEDIUM',
      impact: 'CRITICAL',
      treatment: 'Explicit MISSING_REGISTER state separate from absence; human review before any guardian notice.',
      status: 'MITIGATING',
      overdue: false,
    },
    {
      id: 'rsk-a-003',
      tenantId: TENANT_A_ID,
      code: 'RISK-004',
      title: 'Unallocated suspense receipts ageing beyond 48 hours without owner',
      domain: 'Finance Control',
      owner: 'Samuel Ochieng (Bursar)',
      likelihood: 'LOW',
      impact: 'HIGH',
      treatment: 'Suspense queue surfaced in Daily School Financial Close with mandatory owner & next action.',
      status: 'OPEN',
      overdue: true,
    },
  ];

  const controls: GrcControl[] = [
    {
      id: 'ctl-a-001',
      tenantId: TENANT_A_ID,
      code: 'CTL-SEC-003',
      objective: 'Tenant isolation across all API endpoints and synthetic read/write paths',
      owner: 'Daniel Kiprop (DPO & Audit Reviewer)',
      frequency: 'Continuous / CI + Daily Check',
      lastTestResult: 'PASS',
      evidenceRef: 'TEST-001-PASS-20261128',
      testedAt: '2026-11-28T04:00:00Z',
    },
    {
      id: 'ctl-a-002',
      tenantId: TENANT_A_ID,
      code: 'CTL-FIN-005',
      objective: 'Maker-checker enforcement on refunds, DSFC close sign-off & production changes',
      owner: 'Miriam Mutua (Finance Approver)',
      frequency: 'Per Transaction',
      lastTestResult: 'PASS',
      evidenceRef: 'TEST-003-014-PASS',
      testedAt: '2026-11-28T04:15:00Z',
    },
    {
      id: 'ctl-a-003',
      tenantId: TENANT_A_ID,
      code: 'CTL-LPA-008',
      objective: 'Zero continuous child GPS, default biometrics or automated safeguarding actions',
      owner: 'Daniel Kiprop (DPO & Audit Reviewer)',
      frequency: 'Release Gate C',
      lastTestResult: 'PASS',
      evidenceRef: 'DPIA-SYN-2026-REV1',
      testedAt: '2026-11-27T14:00:00Z',
    },
  ];

  const regulatoryGates: RegulatoryGate[] = [
    {
      code: 'LEG-001',
      title: 'Controller / Processor Matrix (DPA 2019)',
      authority: 'ODPC Kenya',
      requiredEvidence: 'Signed data-flow & school controller responsibility matrix',
      status: 'VERIFIED_SYNTHETIC',
    },
    {
      code: 'LEG-002',
      title: 'ODPC Mandatory Education Registration',
      authority: 'ODPC Kenya',
      requiredEvidence: 'Written assessment & certificate before live school onboarding',
      status: 'PENDING_SCHOOL_VALIDATION',
    },
    {
      code: 'LEG-003',
      title: 'Children Act 2022 & s.33 Child-Data DPIA',
      authority: 'ODPC / Children Act',
      requiredEvidence: 'Best-interests assessment, purpose-specific guardian consent & no continuous tracking',
      status: 'VERIFIED_SYNTHETIC',
    },
    {
      code: 'LEG-005',
      title: 'CBK National Payment System Act Funds-Flow',
      authority: 'Central Bank of Kenya',
      requiredEvidence: 'Software-only non-custodial funds-flow review; licensed PSP contracts',
      status: 'VERIFIED_SYNTHETIC',
    },
    {
      code: 'LEG-007',
      title: 'KRA eTIMS Tax & Exempt Supplies Review',
      authority: 'Kenya Revenue Authority',
      requiredEvidence: 'Written tax assessment on school fee exemptions before eTIMS adapter activation',
      status: 'PENDING_SCHOOL_VALIDATION',
    },
  ];

  const auditEvents: AuditEvent[] = [
    {
      id: 'aud-001',
      tenantId: TENANT_A_ID,
      actorType: 'USER',
      actorId: 'u-a-bursar',
      actorRole: 'BURSAR',
      action: 'RECEIPT_ALLOCATED',
      entityType: 'RECEIPT',
      entityId: 'rcpt-a-001',
      occurredAt: '2026-11-28T03:50:00Z',
      correlationId: 'syn-corr-0001',
      reasonCode: 'EXACT_BATCH_ALLOCATION',
      beforeHash: sha256Short({ allocated: '0.00' }),
      afterHash: sha256Short({ allocated: '179500.00' }),
      policyVersion: 'FIN-POL-2026.3',
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: 'Allocated KES 179,500.00 from SYN-RCPT-2026-0881 to Term 3 invoices.',
    },
    {
      id: 'aud-002',
      tenantId: TENANT_A_ID,
      actorType: 'USER',
      actorId: 'u-a-teacher',
      actorRole: 'TEACHER',
      action: 'ATTENDANCE_REGISTER_SUBMITTED',
      entityType: 'ATTENDANCE_REGISTER',
      entityId: 'reg-a-g8e-am',
      occurredAt: '2026-11-28T05:10:00Z',
      correlationId: 'syn-corr-0002',
      reasonCode: 'MORNING_REGISTER_LOCK',
      beforeHash: sha256Short({ status: 'OPEN' }),
      afterHash: sha256Short({ status: 'SUBMITTED_LOCKED', count: 3 }),
      policyVersion: 'LPA-POL-2026.1',
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: 'Grade 8 East morning register submitted & locked (3 learner records).',
    },
    {
      id: 'aud-003',
      tenantId: TENANT_A_ID,
      actorType: 'USER',
      actorId: 'u-a-bursar',
      actorRole: 'BURSAR',
      action: 'REFUND_REQUEST_CREATED',
      entityType: 'REFUND_REQUEST',
      entityId: 'ref-a-001',
      occurredAt: '2026-11-28T04:40:00Z',
      correlationId: 'syn-corr-0003',
      reasonCode: 'DUPLICATE_PROVIDER_PAYMENT',
      beforeHash: sha256Short({ status: 'NONE' }),
      afterHash: sha256Short({ status: 'PENDING_APPROVAL', amount: '2500.00' }),
      policyVersion: 'FIN-POL-2026.3',
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: 'Requested refund of KES 2,500.00 on SYN-RCPT-2026-0883; awaiting independent approver.',
    },
    {
      id: 'aud-004',
      tenantId: TENANT_A_ID,
      actorType: 'AI_ADVISORY',
      actorId: 'gemini-4-hydrogen',
      actorRole: 'PRINCIPAL',
      action: 'AI_SUGGESTION_GENERATED',
      entityType: 'AI_SUGGESTION',
      entityId: 'ai-sug-001',
      occurredAt: '2026-11-28T05:22:00Z',
      correlationId: 'syn-corr-0004',
      reasonCode: 'DSFC_VARIANCE_EXPLANATION',
      beforeHash: sha256Short({ status: 'NONE' }),
      afterHash: sha256Short({ model: 'gemini-4-hydrogen', piiRedacted: true, status: 'PENDING_HUMAN_REVIEW' }),
      policyVersion: 'AI-POL-2026.1',
      sensitivityClass: 'PUBLIC_OPS',
      summary: 'Generated PII-minimised DSFC variance draft ai-sug-001 (aggregate totals only; human review required).',
    },
    {
      id: 'aud-005',
      tenantId: TENANT_A_ID,
      actorType: 'SYSTEM',
      actorId: 'sys-consent-gatekeeper',
      actorRole: 'CONSENT_ENGINE',
      action: 'MESSAGE_SUPPRESSED_CONSENT',
      entityType: 'COMMUNICATION',
      entityId: 'msg-a-002',
      occurredAt: '2026-11-28T04:46:00Z',
      correlationId: 'syn-corr-0005',
      reasonCode: 'TRANSPORT_SAFETY',
      beforeHash: sha256Short({ consentScope: 'FEE_ONLY' }),
      afterHash: sha256Short({ status: 'SUPPRESSED_NO_CONSENT', templateCode: 'TRANSPORT_ARRIVAL_EVENT_V1' }),
      policyVersion: 'COM-POL-2026.2',
      sensitivityClass: 'CHILD_SENSITIVE',
      summary: 'Auto-suppressed TRANSPORT_ARRIVAL_EVENT_V1 delivery (+254 7** *** 419): guardian consent covers Fee Notices Only.',
    },
    {
      id: 'aud-b-001',
      tenantId: TENANT_B_ID,
      actorType: 'SYSTEM',
      actorId: 'sys-dsfc-verifier',
      actorRole: 'DSFC_ENGINE',
      action: 'DAILY_CLOSE_PRECHECK_COMPLETED',
      entityType: 'DAILY_CLOSE',
      entityId: 'dsfc-b-20261128',
      occurredAt: '2026-11-28T04:30:00Z',
      correlationId: 'syn-corr-b-0001',
      reasonCode: 'NON_FORCED_ZERO_CHECK',
      beforeHash: sha256Short({ state: 'OPEN' }),
      afterHash: sha256Short({ balanced: true, learnerPiiProcessed: false }),
      policyVersion: 'FIN-POL-2026.3',
      sensitivityClass: 'FINANCE_RESTRICTED',
      summary: 'Evaluated Coastline Primary DSFC aggregate ledger balance checks without learner PII exposure.',
    },
  ];

  const outboxEvents: OutboxEvent[] = [
    {
      id: 'e7a9d0b1-1a2b-4c3d-8e9f-000000000001',
      tenantId: TENANT_A_ID,
      eventType: 'finance.receipt.allocated',
      aggregateType: 'RECEIPT',
      aggregateId: 'rcpt-a-001',
      correlationId: 'syn-corr-0001',
      occurredAt: '2026-11-28T03:50:00Z',
      published: true,
    },
    {
      id: 'e7a9d0b1-1a2b-4c3d-8e9f-000000000002',
      tenantId: TENANT_A_ID,
      eventType: 'attendance.register.submitted',
      aggregateType: 'ATTENDANCE_REGISTER',
      aggregateId: 'reg-a-g8e-am',
      correlationId: 'syn-corr-0002',
      occurredAt: '2026-11-28T05:10:00Z',
      published: true,
    },
  ];

  const aiSuggestions: AiSuggestion[] = [
    {
      id: 'ai-sug-001',
      tenantId: TENANT_A_ID,
      useCase: 'DSFC_VARIANCE_EXPLANATION',
      model: 'gemini-4-hydrogen',
      promptVersion: 'dsfc-variance-v1.0',
      inputRefs: ['dsfc-a-20261128', 'rcpt-a-002', 'stl-a-002', 'stl-a-003'],
      minimisedPayloadPreview:
        '{"closeDate":"2026-11-28","currency":"KES","providerConfirmed":"184500.00","settlementMatched":"179500.00","unmatchedVariance":"5000.00","unallocatedSuspense":"2500.00","piiRedacted":true}',
      advisoryText:
        'Advisory summary: The KES 5,000.00 close variance splits cleanly into two traceable items: (1) KES 2,500.00 on Bank Paybill B awaiting T+1 settlement batch clearing, and (2) KES 2,500.00 on Mobile Money Provider A flagged as disputed alongside open refund request REF-A-001. Separately, KES 2,500.00 remains in fee suspense due to an ambiguous payer reference and requires Bursar verification before allocation.',
      uncertaintyNote:
        'Advisory only — generated from aggregate close totals. Bank clearing timing requires verification against next-day settlement import. AI cannot sign off DSFC or approve refunds.',
      status: 'PENDING_HUMAN_REVIEW',
      requestedBy: 'Samuel Ochieng (Bursar)',
      requestedAt: '2026-11-28T05:22:00Z',
    },
  ];

  const assessments: Assessment[] = [
    {
      id: 'asm-a-001',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      subjectCode: 'MAT-08',
      subjectName: 'Mathematics',
      termLabel: 'Term 3 — 2026',
      title: 'Term 3 End-Term CBE Assessment',
      maxScore: 100,
      rulesVersion: 'CBE-RUBRIC-2026.2',
      status: 'OPEN',
    },
    {
      id: 'asm-a-002',
      tenantId: TENANT_A_ID,
      schoolId: '11111111-1111-4111-8111-111111110101',
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      subjectCode: 'ENG-08',
      subjectName: 'English & Literature',
      termLabel: 'Term 3 — 2026',
      title: 'Term 3 End-Term CBE Assessment',
      maxScore: 100,
      rulesVersion: 'CBE-RUBRIC-2026.2',
      status: 'PUBLISHED',
    },
    {
      id: 'asm-b-001',
      tenantId: TENANT_B_ID,
      schoolId: '22222222-2222-4222-8222-222222220201',
      classId: 'cls-b-g7n',
      className: 'Grade 7 North',
      subjectCode: 'SCI-07',
      subjectName: 'Integrated Science',
      termLabel: 'Term 3 — 2026',
      title: 'Term 3 Practical & Theory',
      maxScore: 100,
      rulesVersion: 'CBE-RUBRIC-2026.2',
      status: 'OPEN',
    },
  ];

  const assessmentResults: AssessmentResult[] = [
    {
      id: 'res-a-001',
      tenantId: TENANT_A_ID,
      assessmentId: 'asm-a-001',
      learnerId: 'lrn-a-001',
      learnerNumber: 'SYN-ARA-2026-0101',
      learnerName: 'Amani Kariuki',
      score: 84,
      grade: 'A',
      cbcLevel: 'Exceeding Expectations (EE)',
      recordedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      recordedAt: '2026-11-27T11:20:00Z',
    },
    {
      id: 'res-a-002',
      tenantId: TENANT_A_ID,
      assessmentId: 'asm-a-001',
      learnerId: 'lrn-a-002',
      learnerNumber: 'SYN-ARA-2026-0102',
      learnerName: 'Brian Otieno',
      score: 71,
      grade: 'B+',
      cbcLevel: 'Meeting Expectations (ME)',
      recordedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      recordedAt: '2026-11-27T11:24:00Z',
    },
    {
      id: 'res-a-003',
      tenantId: TENANT_A_ID,
      assessmentId: 'asm-a-002',
      learnerId: 'lrn-a-001',
      learnerNumber: 'SYN-ARA-2026-0101',
      learnerName: 'Amani Kariuki',
      score: 79,
      grade: 'A-',
      cbcLevel: 'Exceeding Expectations (EE)',
      recordedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      recordedAt: '2026-11-26T14:10:00Z',
    },
  ];

  const staff: StaffRecord[] = [
    {
      id: 'u-a-teacher',
      tenantId: TENANT_A_ID,
      staffNo: 'STF-ARA-014',
      fullName: 'Peter Kamau',
      department: 'Academics — Junior Secondary',
      designation: 'Senior Mathematics Teacher',
      contractType: 'PERMANENT',
      leaveBalanceDays: 18,
      status: 'ACTIVE',
    },
    {
      id: 'u-a-bursar',
      tenantId: TENANT_A_ID,
      staffNo: 'STF-ARA-005',
      fullName: 'Samuel Ochieng',
      department: 'Finance & Accounts',
      designation: 'School Bursar',
      contractType: 'PERMANENT',
      leaveBalanceDays: 14,
      status: 'ACTIVE',
    },
    {
      id: 'stf-a-drv1',
      tenantId: TENANT_A_ID,
      staffNo: 'STF-ARA-029',
      fullName: 'Joseph Kiptoo',
      department: 'Campus Transport',
      designation: 'School Bus Driver (NTSA PSV Licensed)',
      contractType: 'TERM_CONTRACT',
      leaveBalanceDays: 10,
      status: 'ACTIVE',
    },
  ];

  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lv-a-001',
      tenantId: TENANT_A_ID,
      staffId: 'u-a-teacher',
      staffName: 'Peter Kamau',
      leaveType: 'ANNUAL',
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      daysRequested: 5,
      reason: 'Post-term academic break annual leave.',
      requesterId: 'u-a-teacher',
      status: 'PENDING',
    },
  ];

  const transportRoutes: TransportRoute[] = [
    {
      id: 'trn-a-r1',
      tenantId: TENANT_A_ID,
      routeCode: 'RT-KAREN-01',
      name: 'Karen — Hardy — Galleria Morning & Afternoon',
      vehicleReg: 'KDN 412S (Synthetic)',
      driverName: 'Joseph Kiptoo',
      capacity: 33,
      assignedLearners: 28,
      inspectionExpiry: '2027-04-15',
      status: 'ACTIVE',
    },
    {
      id: 'trn-a-r2',
      tenantId: TENANT_A_ID,
      routeCode: 'RT-LANGATA-02',
      name: 'Langata — Southlands — Nyayo Highrise',
      vehicleReg: 'KDP 809M (Synthetic)',
      driverName: 'Margaret Njeri',
      capacity: 29,
      assignedLearners: 24,
      inspectionExpiry: '2027-03-01',
      status: 'ACTIVE',
    },
    {
      id: 'trn-b-r1',
      tenantId: TENANT_B_ID,
      routeCode: 'RT-NYALI-01',
      name: 'Nyali — Bamburi — Links Road',
      vehicleReg: 'KDL 118C (Synthetic)',
      driverName: 'Omar Hassan',
      capacity: 30,
      assignedLearners: 21,
      inspectionExpiry: '2027-05-20',
      status: 'ACTIVE',
    },
  ];

  const tripEvents: TripEvent[] = [
    {
      id: 'trp-a-001',
      tenantId: TENANT_A_ID,
      routeId: 'trn-a-r1',
      routeName: 'Karen — Hardy — Galleria Morning & Afternoon',
      eventType: 'SCHOOL_ARRIVAL',
      learnerCount: 28,
      supervisorName: 'Joseph Kiptoo / Route Matron',
      recordedAt: '2026-11-28T04:45:00Z',
      note: 'All 28 scheduled learners checked in at Karen Main Gate (event-based; no continuous GPS).',
    },
  ];

  const messageTemplates: MessageTemplate[] = [
    {
      id: 'tpl-a-001',
      tenantId: TENANT_A_ID,
      code: 'FEE_STATEMENT_NOTICE_V2',
      title: 'Term 3 Fee Balance Reminder (Masked)',
      channel: 'SMS',
      version: 2,
      purpose: 'FEE_ADMINISTRATION',
      approvedBy: 'Dr. Grace Wanjiku (Principal)',
      bodyPreview:
        'Acacia Ridge: Dear Guardian, Term 3 statement update is available via parent portal for ref {{invoice_ref}}. Contact Bursar desk for queries.',
    },
    {
      id: 'tpl-a-002',
      tenantId: TENANT_A_ID,
      code: 'TRANSPORT_ARRIVAL_EVENT_V1',
      title: 'Supervised Bus Arrival Confirmation',
      channel: 'SMS',
      version: 1,
      purpose: 'TRANSPORT_SAFETY',
      approvedBy: 'Dr. Grace Wanjiku (Principal)',
      bodyPreview:
        'Acacia Ridge Transport: Route {{route_code}} arrived safely at campus at {{time}}. Supervised check-in complete.',
    },
  ];

  const messageDeliveries: MessageDelivery[] = [
    {
      id: 'msg-a-001',
      tenantId: TENANT_A_ID,
      templateCode: 'FEE_STATEMENT_NOTICE_V2',
      channel: 'SMS',
      purpose: 'FEE_ADMINISTRATION',
      recipientMasked: '+254 7** *** 104 (Verified Guardian)',
      consentVerified: true,
      status: 'DELIVERED',
      dispatchedAt: '2026-11-28T04:30:00Z',
      providerNote: 'Delivered via SMS_PROVIDER_SYN (sensitive balance masked in logs).',
    },
    {
      id: 'msg-a-002',
      tenantId: TENANT_A_ID,
      templateCode: 'TRANSPORT_ARRIVAL_EVENT_V1',
      channel: 'SMS',
      purpose: 'TRANSPORT_SAFETY',
      recipientMasked: '+254 7** *** 419 (Fee Notices Only)',
      consentVerified: false,
      status: 'SUPPRESSED_NO_CONSENT',
      dispatchedAt: '2026-11-28T04:46:00Z',
      providerNote: 'Suppressed per COM-003: guardian consent scope is Fee Notices Only.',
    },
  ];

  const tenantSettings: TenantSettings[] = [
    {
      tenantId: TENANT_A_ID,
      academicYear: '2026',
      termName: 'Term 3 — 2026',
      termStartDate: '2026-09-01',
      termEndDate: '2026-11-27',
      dsfcCutoffTime: '17:00 EAT',
      carryForwardMaxHours: 24,
      gradingRulesVersion: 'CBE-2026.3',
      aiDefaultEnabled: false,
      updatedBy: 'Dr. Grace Wanjiku (Principal)',
      updatedAt: '2026-11-28T04:00:00Z',
    },
    {
      tenantId: TENANT_B_ID,
      academicYear: '2026',
      termName: 'Term 3 — 2026',
      termStartDate: '2026-09-01',
      termEndDate: '2026-11-27',
      dsfcCutoffTime: '17:00 EAT',
      carryForwardMaxHours: 24,
      gradingRulesVersion: 'CBE-2026.3',
      aiDefaultEnabled: false,
      updatedBy: 'Hassan Mwangi (Principal — Coastline)',
      updatedAt: '2026-11-28T04:00:00Z',
    },
  ];

  const inventoryItems: InventoryItem[] = [
    {
      id: 'inv-st-a1',
      tenantId: TENANT_A_ID,
      sku: 'STR-EXM-001',
      name: 'KCSE / CBE Graph & Ruling Stationery Cartons',
      category: 'ACADEMIC',
      unit: 'Cartons',
      quantityOnHand: 42,
      reorderLevel: 15,
      unitCostKes: '1850.00',
      storeLocation: 'Karen Central Store — Bay B2',
      lastUpdatedAt: '2026-11-27T13:15:00Z',
      lastUpdatedBy: 'Samuel Ochieng (Bursar)',
    },
    {
      id: 'inv-st-a2',
      tenantId: TENANT_A_ID,
      sku: 'STR-KIT-004',
      name: 'Fortified Maize Flour (90 kg Bags)',
      category: 'CATERING',
      unit: 'Bags',
      quantityOnHand: 11,
      reorderLevel: 15,
      unitCostKes: '6200.00',
      storeLocation: 'Kitchen Dry Store — Shelf A1',
      lastUpdatedAt: '2026-11-28T05:10:00Z',
      lastUpdatedBy: 'Samuel Ochieng (Bursar)',
    },
    {
      id: 'inv-st-a3',
      tenantId: TENANT_A_ID,
      sku: 'STR-LAB-009',
      name: 'Volumetric Glassware & Titration Kits',
      category: 'LAB_SCIENCE',
      unit: 'Sets',
      quantityOnHand: 28,
      reorderLevel: 10,
      unitCostKes: '3400.00',
      storeLocation: 'Langata Science Store — Cabinet L4',
      lastUpdatedAt: '2026-11-26T09:30:00Z',
      lastUpdatedBy: 'Dr. Grace Wanjiku (Principal)',
    },
    {
      id: 'inv-st-b1',
      tenantId: TENANT_B_ID,
      sku: 'STR-CPT-002',
      name: 'Grade 7 Integrated Science Workbooks',
      category: 'ACADEMIC',
      unit: 'Copies',
      quantityOnHand: 85,
      reorderLevel: 25,
      unitCostKes: '950.00',
      storeLocation: 'Nyali Academic Store',
      lastUpdatedAt: '2026-11-27T10:00:00Z',
      lastUpdatedBy: 'Amina Salim (Bursar — Coastline)',
    },
  ];

  const purchaseRequisitions: PurchaseRequisition[] = [
    {
      id: 'po-a-001',
      tenantId: TENANT_A_ID,
      poNumber: 'PO-ARA-2026-041',
      title: 'Term 3 Boarding Kitchen Maize & Pulse Replenishment',
      vendorName: 'Rift Millers Co-operative Ltd (Synthetic)',
      category: 'CATERING',
      estimatedAmountKes: '186000.00',
      currency: 'KES',
      justification: 'Stock dropped below 15-bag reorder threshold prior to Term 3 closing week.',
      requesterId: 'u-a-bursar',
      requesterName: 'Samuel Ochieng (Bursar)',
      requestedAt: '2026-11-28T06:00:00Z',
      status: 'PENDING_APPROVAL',
    },
    {
      id: 'po-a-002',
      tenantId: TENANT_A_ID,
      poNumber: 'PO-ARA-2026-039',
      title: 'NTSA PSV Fleet Scheduled Brake & Tyre Inspection',
      vendorName: 'Nairobi Commercial Fleet Service (Synthetic)',
      category: 'TRANSPORT',
      estimatedAmountKes: '48500.00',
      currency: 'KES',
      justification: 'Preventive safety inspection for RT-KAREN-01 and RT-LANGATA-02.',
      requesterId: 'u-a-bursar',
      requesterName: 'Samuel Ochieng (Bursar)',
      requestedAt: '2026-11-25T11:20:00Z',
      status: 'APPROVED',
      approverId: 'u-a-approver',
      approverName: 'Miriam Mutua (Finance Approver)',
      decisionNote: 'Verified inspection schedule and budget votehead availability.',
      decidedAt: '2026-11-25T14:40:00Z',
    },
  ];

  const voteheads: VoteheadCategory[] = [
    {
      id: 'vh-a-1',
      tenantId: TENANT_A_ID,
      name: 'FEE',
      description: 'Core Tuition & Academic Resources Fee',
      priority: 1,
      status: 'ACTIVE',
    },
    {
      id: 'vh-a-2',
      tenantId: TENANT_A_ID,
      name: 'Meals & Kitchen Program',
      description: 'Term catering, dining hall & nutrition votehead',
      priority: 2,
      status: 'ACTIVE',
    },
    {
      id: 'vh-a-3',
      tenantId: TENANT_A_ID,
      name: 'Transport',
      description: 'Students transport to and from designated campus stages',
      priority: 3,
      status: 'ACTIVE',
    },
    {
      id: 'vh-a-4',
      tenantId: TENANT_A_ID,
      name: 'CBC / Laboratory Practicals',
      description: 'Science apparatus, STEM consumables & SBA assessments',
      priority: 4,
      status: 'ACTIVE',
    },
    {
      id: 'vh-b-1',
      tenantId: TENANT_B_ID,
      name: 'FEE',
      description: 'Core Tuition & Academic Fee',
      priority: 1,
      status: 'ACTIVE',
    },
  ];

  const feeWriteOffs: FeeWriteOffRequest[] = [
    {
      id: 'wo-a-001',
      tenantId: TENANT_A_ID,
      learnerId: 'lrn-a-001',
      learnerNumber: 'SYN-ARA-2026-0101',
      learnerName: 'Amani Kariuki',
      invoiceId: 'd9f41d1e-0f61-48a4-9a3e-2f5e3b2f0202',
      invoiceNo: 'SYN-INV-2026-00041',
      amount: '1500.00',
      currency: 'KES',
      reason: 'Board of Management hardship bursary credit against Term 3 transport balance.',
      evidenceRef: 'BOM-MIN-2026-11-B',
      requesterId: 'u-a-bursar',
      requesterName: 'Samuel Ochieng (Bursar)',
      requestedAt: '2026-11-27T15:10:00Z',
      status: 'PENDING_APPROVAL',
    },
  ];

  const bankAccounts: BankAccount[] = [
    {
      id: 'bnk-a-1',
      tenantId: TENANT_A_ID,
      accountName: 'Acacia Ridge Main Fees Collection',
      bankName: 'KCB Bank Kenya',
      accountNumberMasked: '1104 **** 8821',
      currency: 'KES',
      bookBalanceKes: '1485000.00',
      status: 'ACTIVE',
    },
    {
      id: 'bnk-a-2',
      tenantId: TENANT_A_ID,
      accountName: 'Acacia Ridge Operating & Suppliers',
      bankName: 'Equity Bank Kenya',
      accountNumberMasked: '0180 **** 4410',
      currency: 'KES',
      bookBalanceKes: '412500.00',
      status: 'ACTIVE',
    },
    {
      id: 'bnk-b-1',
      tenantId: TENANT_B_ID,
      accountName: 'Coastline Prep Collection Account',
      bankName: 'Co-operative Bank',
      accountNumberMasked: '0112 **** 3091',
      currency: 'KES',
      bookBalanceKes: '620000.00',
      status: 'ACTIVE',
    },
  ];

  const paymentChannels: PaymentGatewayChannel[] = [
    {
      id: 'chg-a-1',
      tenantId: TENANT_A_ID,
      methodName: 'M-Pesa Paybill / STK Push',
      channelCode: 'MOBILE_MONEY_PROVIDER_A',
      channelType: 'Mobile STK Push & C2B Callback',
      description: 'Verified Paybill callback & STK checkout via non-custodial gateway',
      providerEngine: 'Safaricom Daraja / Synthetic',
      status: 'ACTIVE',
      isDefault: true,
    },
    {
      id: 'chg-a-2',
      tenantId: TENANT_A_ID,
      methodName: 'Buni (KCB STK)',
      channelCode: 'KCB_BUNI_STK',
      channelType: 'Bank Mobile STK Push',
      description: 'Direct KCB collection slip & mobile STK settlement',
      providerEngine: 'KCB Buni Gateway',
      status: 'ACTIVE',
      isDefault: false,
    },
    {
      id: 'chg-a-3',
      tenantId: TENANT_A_ID,
      methodName: 'Bank Deposit / Slip Reference',
      channelCode: 'BANK_SLIP_TRANSFER',
      channelType: 'Direct Bank Transfer / RTGS',
      description: 'Verified bank deposit slip matched against daily settlement import',
      providerEngine: 'SFTP Statement Import',
      status: 'ACTIVE',
      isDefault: false,
    },
    {
      id: 'chg-a-4',
      tenantId: TENANT_A_ID,
      methodName: 'M-Pesa Offline Verification Code',
      channelCode: 'MPESA_OFFLINE_CODE',
      channelType: 'Manual Paybill Code Lookup',
      description: 'Manual transaction code reconciliation against bank statement',
      providerEngine: 'Statement Reconciler',
      status: 'DISABLED',
      isDefault: false,
    },
    {
      id: 'chg-a-5',
      tenantId: TENANT_A_ID,
      methodName: 'Cash Office Counter',
      channelCode: 'CASH_COUNTER',
      channelType: 'Supervised Bursar Cash Receipt',
      description: 'Disabled under zero-cash campus safety & audit policy',
      providerEngine: 'Restricted',
      status: 'DISABLED',
      isDefault: false,
    },
    {
      id: 'chg-a-6',
      tenantId: TENANT_A_ID,
      methodName: 'Payment in Kind',
      channelCode: 'PAYMENT_IN_KIND',
      channelType: 'Approved Agricultural / Stores Offset',
      description: 'Requires Principal approval & GRN stock entry',
      providerEngine: 'Stores Ledger Offset',
      status: 'DISABLED',
      isDefault: false,
    },
  ];

  const suppliers: SupplierAccount[] = [
    {
      id: 'sup-a-1',
      tenantId: TENANT_A_ID,
      name: 'Rift Millers Co-operative Ltd (Synthetic)',
      category: 'Boarding Catering & Provisions',
      contactMasked: 'accounts@riftmillers.example.ke · +254 7** *** 310',
      owedKes: '24500.00',
      status: 'ACTIVE',
    },
    {
      id: 'sup-a-2',
      tenantId: TENANT_A_ID,
      name: 'Nairobi Commercial Fleet Service (Synthetic)',
      category: 'Bus Maintenance & NTSA Inspection',
      contactMasked: 'billing@ncfleet.example.ke · +254 7** *** 892',
      owedKes: '18000.00',
      status: 'ACTIVE',
    },
    {
      id: 'sup-a-3',
      tenantId: TENANT_A_ID,
      name: 'Longhorn Academic Publishers (Synthetic)',
      category: 'CBE Curriculum Textbooks & Labs',
      contactMasked: 'orders@longhorn.example.ke · +254 7** *** 551',
      owedKes: '0.00',
      status: 'ACTIVE',
    },
  ];

  const supplierPayments: SupplierPayment[] = [
    {
      id: 'spay-a-1',
      tenantId: TENANT_A_ID,
      paymentDate: '2026-11-26',
      supplierId: 'sup-a-1',
      supplierName: 'Rift Millers Co-operative Ltd (Synthetic)',
      againstRef: 'PO-ARA-2026-034 (Part Settlement)',
      paidFromAccount: 'Equity Bank Operating',
      reference: 'EFT-994810',
      amountKes: '35000.00',
      currency: 'KES',
      journalNo: 'SYN-JRN-2026-8801',
      recordedBy: 'Samuel Ochieng (Bursar)',
    },
    {
      id: 'spay-a-2',
      tenantId: TENANT_A_ID,
      paymentDate: '2026-11-20',
      supplierId: 'sup-a-2',
      supplierName: 'Nairobi Commercial Fleet Service (Synthetic)',
      againstRef: 'PO-ARA-2026-031',
      paidFromAccount: 'Equity Bank Operating',
      reference: 'EFT-994102',
      amountKes: '22000.00',
      currency: 'KES',
      journalNo: 'SYN-JRN-2026-8790',
      recordedBy: 'Samuel Ochieng (Bursar)',
    },
  ];

  const chartOfAccounts: ChartAccount[] = [
    {
      id: 'coa-a-1010',
      tenantId: TENANT_A_ID,
      code: '1010',
      accountName: 'KCB Main Fees Collection Bank',
      classCode: '1000',
      classification: 'ASSETS',
      description: 'Primary tuition & boarding settlement bank account',
      normalSide: 'DEBIT',
      openingBalanceKes: '1485000.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-1020',
      tenantId: TENANT_A_ID,
      code: '1020',
      accountName: 'Equity Operating Bank Account',
      classCode: '1000',
      classification: 'ASSETS',
      description: 'Supplier disbursements and payroll clearing bank account',
      normalSide: 'DEBIT',
      openingBalanceKes: '412500.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-1120',
      tenantId: TENANT_A_ID,
      code: '1120',
      accountName: 'Mobile Money Clearing Account',
      classCode: '1000',
      classification: 'ASSETS',
      description: 'Provider-confirmed paybill funds awaiting settlement batch',
      normalSide: 'DEBIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-1130',
      tenantId: TENANT_A_ID,
      code: '1130',
      accountName: 'Bank Paybill Clearing Account',
      classCode: '1000',
      classification: 'ASSETS',
      description: 'T+1 clearing paybill inflows pending bank statement match',
      normalSide: 'DEBIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-1210',
      tenantId: TENANT_A_ID,
      code: '1210',
      accountName: 'Student Fees Receivable',
      classCode: '1000',
      classification: 'ASSETS',
      description: 'Invoiced learner fee balances due',
      normalSide: 'DEBIT',
      openingBalanceKes: '192000.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-2010',
      tenantId: TENANT_A_ID,
      code: '2010',
      accountName: 'Accounts Payable / Creditors',
      classCode: '2000',
      classification: 'LIABILITIES',
      description: 'Outstanding bills owed to suppliers and service vendors',
      normalSide: 'CREDIT',
      openingBalanceKes: '42500.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-2190',
      tenantId: TENANT_A_ID,
      code: '2190',
      accountName: 'Unallocated Receipts Suspense',
      classCode: '2000',
      classification: 'LIABILITIES',
      description: 'Verified callbacks held in suspense until allocated to invoices',
      normalSide: 'CREDIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-2195',
      tenantId: TENANT_A_ID,
      code: '2195',
      accountName: 'Approved Refunds Payable',
      classCode: '2000',
      classification: 'LIABILITIES',
      description: 'Maker-checker approved student fee refunds pending payout',
      normalSide: 'CREDIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-3010',
      tenantId: TENANT_A_ID,
      code: '3010',
      accountName: 'School Accumulated Fund / Equity',
      classCode: '3000',
      classification: 'EQUITY',
      description: 'Institutional capital reserve and accumulated operating fund',
      normalSide: 'CREDIT',
      openingBalanceKes: '1750000.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-4010',
      tenantId: TENANT_A_ID,
      code: '4010',
      accountName: 'Tuition & Term Fee Revenue',
      classCode: '4000',
      classification: 'REVENUE',
      description: 'Billed tuition, meals, and transport votehead revenue',
      normalSide: 'CREDIT',
      openingBalanceKes: '354000.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-5100',
      tenantId: TENANT_A_ID,
      code: '5100',
      accountName: 'Boarding Catering & Stores Expense',
      classCode: '5000',
      classification: 'EXPENSES',
      description: 'Kitchen provisions, boarding upkeep & utility consumables',
      normalSide: 'DEBIT',
      openingBalanceKes: '57000.00',
      status: 'ACTIVE',
    },
    {
      id: 'coa-a-5310',
      tenantId: TENANT_A_ID,
      code: '5310',
      accountName: 'Approved Fee Waivers & Write-Offs',
      classCode: '5000',
      classification: 'EXPENSES',
      description: 'Board-approved hardship waivers & bursary write-offs',
      normalSide: 'DEBIT',
      openingBalanceKes: '0.00',
      status: 'ACTIVE',
    },
  ];

  const fixedAssets: FixedAsset[] = [
    {
      id: 'fa-a-1',
      tenantId: TENANT_A_ID,
      assetTag: 'AST-ARA-BUS-01',
      name: 'Isuzu NQR 33-Seater School Bus (KDN 412S)',
      category: 'TRANSPORT_FLEET',
      location: 'Karen Main Campus Transport Bay',
      acquisitionDate: '2024-01-15',
      purchaseCostKes: '5850000.00',
      netBookValueKes: '4680000.00',
      condition: 'EXCELLENT',
      status: 'ACTIVE',
    },
    {
      id: 'fa-a-2',
      tenantId: TENANT_A_ID,
      assetTag: 'AST-ARA-LAB-04',
      name: 'Senior School Chemistry Spectrophotometer & Fume Hood',
      category: 'LABORATORY_EQUIPMENT',
      location: 'Langata Science Annex — Lab 2',
      acquisitionDate: '2025-05-10',
      purchaseCostKes: '940000.00',
      netBookValueKes: '820000.00',
      condition: 'GOOD',
      status: 'ACTIVE',
    },
    {
      id: 'fa-a-3',
      tenantId: TENANT_A_ID,
      assetTag: 'AST-ARA-ICT-12',
      name: '30-Workstation CBE Computer Lab Bundle',
      category: 'ICT_INFRASTRUCTURE',
      location: 'Karen Main Campus — ICT Wing',
      acquisitionDate: '2025-09-02',
      purchaseCostKes: '1650000.00',
      netBookValueKes: '1485000.00',
      condition: 'GOOD',
      status: 'ACTIVE',
    },
  ];

  const subjectAttendance: SubjectAttendanceRecord[] = [
    {
      id: 'subatt-a-1',
      tenantId: TENANT_A_ID,
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      subjectCode: 'MAT-08',
      subjectName: 'Mathematics',
      sessionDate: '2026-11-28',
      learnerId: 'lrn-a-001',
      learnerNumber: 'SYN-ARA-2026-0101',
      learnerName: 'Amani Kariuki',
      status: 'PRESENT',
      recordedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      recordedAt: '2026-11-28T06:30:00Z',
    },
    {
      id: 'subatt-a-2',
      tenantId: TENANT_A_ID,
      classId: 'cls-a-g8e',
      className: 'Grade 8 East',
      subjectCode: 'MAT-08',
      subjectName: 'Mathematics',
      sessionDate: '2026-11-28',
      learnerId: 'lrn-a-002',
      learnerNumber: 'SYN-ARA-2026-0102',
      learnerName: 'Brian Otieno',
      status: 'LATE',
      recordedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
      recordedAt: '2026-11-28T06:34:00Z',
    },
  ];

  const academicTransitions: AcademicTransitionBatch[] = [
    {
      id: 'trn-yr-a1',
      tenantId: TENANT_A_ID,
      fromClassName: 'Grade 8 East',
      toClassName: 'Grade 9 East (2027 Cohort)',
      academicYear: '2026 -> 2027',
      learnerCount: 3,
      promotedCount: 3,
      status: 'PENDING_APPROVAL',
      preparedBy: 'Peter Kamau (Class Teacher — Grade 8 East)',
    },
    {
      id: 'trn-yr-a2',
      tenantId: TENANT_A_ID,
      fromClassName: 'Grade 7 Central',
      toClassName: 'Grade 8 Central (2027 Cohort)',
      academicYear: '2026 -> 2027',
      learnerCount: 2,
      promotedCount: 2,
      status: 'COMPLETED',
      preparedBy: 'Beatrice Njoroge',
      approvedBy: 'Dr. Grace Wanjiku (Principal)',
      executedAt: '2026-11-26T16:15:00Z',
    },
  ];

  const buildTermAttendanceDays = (): TermAttendanceDayRecord[] => {
    const records: TermAttendanceDayRecord[] = [];
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const cohortByClass: Record<string, number> = {
      'cls-a-g8e': 38,
      'cls-a-g9w': 36,
      'cls-a-g7c': 40,
      'cls-b-g7n': 34,
    };

    const start = new Date('2026-09-01T00:00:00Z');
    const end = new Date('2026-11-27T00:00:00Z');
    // Week 1 starts Monday Aug 31, 2026 so Sep 1 is Week 1 Tue
    const week1Monday = new Date('2026-08-31T00:00:00Z');

    for (
      let cursor = new Date(start);
      cursor <= end;
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    ) {
      const dow = cursor.getUTCDay();
      if (dow === 0 || dow === 6) continue;
      const sessionDate = cursor.toISOString().slice(0, 10);
      const diffDays = Math.floor(
        (cursor.getTime() - week1Monday.getTime()) / (1000 * 60 * 60 * 24)
      );
      const termWeek = Math.floor(diffDays / 7) + 1;
      const weekday = weekdayNames[dow];

      for (const cls of classes) {
        const cohortSize = cohortByClass[cls.id] ?? Math.max(cls.learnerCount, 30);
        const seedHash = (termWeek * 13 + dow * 7 + cls.code.charCodeAt(1)) % 11;

        let registerStatus: 'SUBMITTED_LOCKED' | 'MISSING_REGISTER' = 'SUBMITTED_LOCKED';
        let authAbs = 1;
        let earlyDep = 0;
        let late = 1;
        let contextNote: string | undefined;

        if (cls.id === 'cls-a-g8e') {
          authAbs = seedHash % 3 === 0 ? 2 : seedHash % 2;
          earlyDep = dow === 5 && termWeek % 4 === 0 ? 1 : 0;
          late = dow === 1 || (termWeek === 6 && dow === 3) ? 3 : seedHash % 2;
          if (termWeek === 6 && dow === 3) {
            contextNote = 'Morning rain transit delay on Karen Road route';
          }
        } else if (cls.id === 'cls-a-g9w') {
          if ((termWeek === 8 && dow === 2) || (termWeek === 12 && dow === 4)) {
            registerStatus = 'MISSING_REGISTER';
            authAbs = 0;
            earlyDep = 0;
            late = 0;
            contextNote = 'Unsubmitted class register — never inferred as learner absence (LPA-004)';
          } else {
            const isMidtermSpike = termWeek === 6 || termWeek === 7;
            const isFridayPattern = dow === 5;
            authAbs = isMidtermSpike
              ? 5 + (seedHash % 3)
              : isFridayPattern
                ? 4 + (seedHash % 3)
                : 2 + (seedHash % 2);
            earlyDep = isFridayPattern || isMidtermSpike ? 2 : seedHash % 3 === 0 ? 1 : 0;
            late = dow === 1 || isMidtermSpike ? 4 : 2;
            if (isMidtermSpike) {
              contextNote = 'Elevated mid-term transport & clinic clearances';
            } else if (isFridayPattern) {
              contextNote = 'Recurring Friday afternoon family/boarding exeats';
            }
          }
        } else if (cls.id === 'cls-a-g7c') {
          const isFluCluster = termWeek === 9 || termWeek === 10;
          authAbs = isFluCluster ? 6 + (seedHash % 4) : 1 + (seedHash % 2);
          earlyDep = isFluCluster && dow >= 3 ? 2 : 0;
          late = isFluCluster ? 2 : seedHash % 2;
          if (isFluCluster) {
            contextNote = 'Seasonal upper-respiratory clinic notices (authorised absences)';
          }
        } else if (cls.id === 'cls-b-g7n') {
          const isCoastalRain = termWeek === 5 || (termWeek === 11 && dow <= 2);
          authAbs = isCoastalRain ? 4 + (seedHash % 3) : 1 + (seedHash % 2);
          earlyDep = isCoastalRain && dow === 5 ? 1 : 0;
          late = isCoastalRain ? 4 : 1;
          if (isCoastalRain) {
            contextNote = 'Likoni/Nyali heavy-rain ferry congestion';
          }
        }

        if (registerStatus === 'MISSING_REGISTER') {
          records.push({
            tenantId: cls.tenantId,
            classId: cls.id,
            className: cls.name,
            classCode: cls.code,
            sessionDate,
            termWeek,
            weekday,
            registerStatus: 'MISSING_REGISTER',
            presentCount: 0,
            lateCount: 0,
            authorisedAbsenceCount: 0,
            earlyDepartureCount: 0,
            recordedCount: 0,
            cohortSize,
            absenteeismRatePct: null,
            contextNote,
          });
        } else {
          const presentCount = Math.max(0, cohortSize - authAbs - earlyDep - late);
          const recordedCount = cohortSize;
          const absenteeismRatePct = Number(
            (((authAbs + earlyDep) / recordedCount) * 100).toFixed(1)
          );
          records.push({
            tenantId: cls.tenantId,
            classId: cls.id,
            className: cls.name,
            classCode: cls.code,
            sessionDate,
            termWeek,
            weekday,
            registerStatus: 'SUBMITTED_LOCKED',
            presentCount,
            lateCount: late,
            authorisedAbsenceCount: authAbs,
            earlyDepartureCount: earlyDep,
            recordedCount,
            cohortSize,
            absenteeismRatePct,
            contextNote,
          });
        }
      }
    }

    return records;
  };

  const termAttendanceDays = buildTermAttendanceDays();

  return {
    tenants,
    schools,
    users,
    classes,
    learners,
    registers,
    attendanceExceptions,
    feeSchedules,
    invoices,
    paymentIntents,
    webhookInbox,
    receipts,
    settlementLines,
    journals,
    refundRequests,
    dailyCloses,
    servicePoints,
    queueTickets,
    serviceCatalogue,
    incidents,
    changes,
    risks,
    controls,
    regulatoryGates,
    auditEvents,
    outboxEvents,
    aiSuggestions,
    assessments,
    assessmentResults,
    staff,
    leaveRequests,
    transportRoutes,
    tripEvents,
    messageTemplates,
    messageDeliveries,
    tenantSettings,
    inventoryItems,
    purchaseRequisitions,
    voteheads,
    feeWriteOffs,
    bankAccounts,
    paymentChannels,
    suppliers,
    supplierPayments,
    chartOfAccounts,
    fixedAssets,
    subjectAttendance,
    academicTransitions,
    termAttendanceDays,
  };
}
