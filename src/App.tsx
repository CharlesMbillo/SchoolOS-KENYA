import { Suspense, lazy, useEffect, useState } from 'react';
import {
  BedDouble,
  Bot,
  Boxes,
  Briefcase,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  FileBarChart2,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Settings,
  Shield,
  UserCheck,
  UsersRound,
  X,
} from 'lucide-react';
import { ApiClientError, apiFetch, resolveApiUrl, setMemoryAuthToken } from './api/client';
import type { AccessTab } from './components/AccessVerificationView';
import type { CampusLifeTab } from './components/CampusLifeView';
import type { CommsQueueTab } from './components/CommsQueueView';
import { DashboardView, type QuickTarget } from './components/DashboardView';
import type { ExeatTab } from './components/ExeatManagementView';
import type { ExamSubTab, ResultsViewMode } from './components/ExaminationView';
import type { FinanceTab } from './components/FinanceDsfcView';
import type { HrTransportTab } from './components/HrTransportView';
import type { PresenceSubTab } from './components/PresenceAcademicsView';
import type { ReportTab } from './components/ReportsHubView';
import type { SocGrcTab } from './components/SocGrcView';
import type { TimetableLmsTab } from './components/TimetableLmsView';
import { VirtualAssistantDrawer } from './components/VirtualAssistantDrawer';
import type { AuthSession, PersonaOption, Tenant } from './types';

const AccessVerificationView = lazy(() =>
  import('./components/AccessVerificationView').then((m) => ({
    default: m.AccessVerificationView,
  }))
);
const CampusLifeView = lazy(() =>
  import('./components/CampusLifeView').then((m) => ({
    default: m.CampusLifeView,
  }))
);
const CommsQueueView = lazy(() =>
  import('./components/CommsQueueView').then((m) => ({
    default: m.CommsQueueView,
  }))
);
const ExaminationView = lazy(() =>
  import('./components/ExaminationView').then((m) => ({
    default: m.ExaminationView,
  }))
);
const ExeatManagementView = lazy(() =>
  import('./components/ExeatManagementView').then((m) => ({
    default: m.ExeatManagementView,
  }))
);
const FinanceDsfcView = lazy(() =>
  import('./components/FinanceDsfcView').then((m) => ({
    default: m.FinanceDsfcView,
  }))
);
const HrTransportView = lazy(() =>
  import('./components/HrTransportView').then((m) => ({
    default: m.HrTransportView,
  }))
);
const ParentPortalView = lazy(() =>
  import('./components/ParentPortalView').then((m) => ({
    default: m.ParentPortalView,
  }))
);
const PresenceAcademicsView = lazy(() =>
  import('./components/PresenceAcademicsView').then((m) => ({
    default: m.PresenceAcademicsView,
  }))
);
const ProcurementStoresView = lazy(() =>
  import('./components/ProcurementStoresView').then((m) => ({
    default: m.ProcurementStoresView,
  }))
);
const ReportsHubView = lazy(() =>
  import('./components/ReportsHubView').then((m) => ({
    default: m.ReportsHubView,
  }))
);
const SocGrcView = lazy(() =>
  import('./components/SocGrcView').then((m) => ({
    default: m.SocGrcView,
  }))
);
const SystemSettingsView = lazy(() =>
  import('./components/SystemSettingsView').then((m) => ({
    default: m.SystemSettingsView,
  }))
);
const TimetableLmsView = lazy(() =>
  import('./components/TimetableLmsView').then((m) => ({
    default: m.TimetableLmsView,
  }))
);

type NavModule =
  | 'dashboard'
  | 'presence'
  | 'timetable_lms'
  | 'exams'
  | 'campus_life'
  | 'exeat'
  | 'finance'
  | 'procurement'
  | 'hr_transport'
  | 'comms_queue'
  | 'parent_portal'
  | 'access'
  | 'settings'
  | 'reports'
  | 'soc_grc';

const CORE_NAV_ITEMS: Array<{
  id: NavModule;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'presence', label: 'Registration & Presence', icon: ClipboardCheck },
  { id: 'timetable_lms', label: 'Timetable & Calendar', icon: CalendarClock },
  { id: 'exams', label: 'Examination', icon: FileSpreadsheet },
  { id: 'campus_life', label: 'Student Welfare', icon: BedDouble },
  { id: 'finance', label: 'Finance & DSFC', icon: Landmark },
  { id: 'procurement', label: 'Procurement & Stores', icon: Boxes },
  { id: 'hr_transport', label: 'HR & Transport', icon: Briefcase },
  { id: 'comms_queue', label: 'Communication & Queue', icon: MessageSquare },
  { id: 'parent_portal', label: 'Parent Portal', icon: UsersRound },
];

const ADMIN_NAV_ITEMS: Array<{
  id: NavModule;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'access', label: 'Identity & Verification', icon: KeyRound },
  { id: 'settings', label: 'System Settings', icon: Settings },
  { id: 'reports', label: 'Reports Hub', icon: FileBarChart2 },
  { id: 'soc_grc', label: 'SOC, GRC & Audit', icon: Shield },
];

const ALL_NAV_ITEMS = [...CORE_NAV_ITEMS, ...ADMIN_NAV_ITEMS];
const ALL_MODULE_KEYS: NavModule[] = [...ALL_NAV_ITEMS.map((item) => item.id), 'exeat'];

type NavGroupId = 'operations' | 'admin';

type NavActionTarget =
  | { nav: 'dashboard'; sectionId?: string }
  | { nav: 'presence'; tab: PresenceSubTab }
  | { nav: 'timetable_lms'; tab: TimetableLmsTab }
  | { nav: 'exams'; tab: ExamSubTab; resultsMode?: ResultsViewMode }
  | { nav: 'campus_life'; tab: CampusLifeTab }
  | { nav: 'exeat'; tab: ExeatTab }
  | { nav: 'finance'; tab: FinanceTab }
  | { nav: 'procurement'; sectionId?: string }
  | { nav: 'hr_transport'; tab: HrTransportTab }
  | { nav: 'comms_queue'; tab: CommsQueueTab }
  | { nav: 'parent_portal'; sectionId?: string }
  | { nav: 'access'; tab: AccessTab }
  | { nav: 'settings'; sectionId?: string }
  | { nav: 'reports'; tab: ReportTab }
  | { nav: 'soc_grc'; tab: SocGrcTab };

interface ModuleMenuLeaf {
  id: string;
  label: string;
  target: NavActionTarget;
}

interface ModuleMenuGroup {
  id: string;
  label: string;
  children: ModuleMenuLeaf[];
}

type ModuleMenuEntry = ModuleMenuLeaf | ModuleMenuGroup;

function isModuleMenuLeaf(entry: ModuleMenuEntry): entry is ModuleMenuLeaf {
  return 'target' in entry;
}

const MODULE_SUBMENUS: Record<NavModule, ModuleMenuEntry[]> = {
  dashboard: [
    { id: 'dash-start', label: 'Operations Overview', target: { nav: 'dashboard', sectionId: 'dash-start-here' } },
    { id: 'dash-analytics', label: 'Analytics & Enrollment', target: { nav: 'dashboard', sectionId: 'dash-analytics' } },
    { id: 'dash-payments', label: 'Recent Fee Payments', target: { nav: 'dashboard', sectionId: 'dash-payments' } },
    {
      id: 'dashboard:modules',
      label: 'System Modules',
      children: [
        { id: 'dash-modules', label: 'Module Directory', target: { nav: 'dashboard', sectionId: 'dash-modules' } },
        { id: 'dash-approvals', label: 'Maker-Checker Queue', target: { nav: 'dashboard', sectionId: 'dash-approvals' } },
      ],
    },
  ],
  presence: [
    { id: 'pres-attendance', label: 'Class Registers', target: { nav: 'presence', tab: 'attendance' } },
    { id: 'pres-subjects', label: 'Subject Attendance', target: { nav: 'presence', tab: 'subjects' } },
    { id: 'pres-learners', label: 'Learners & Guardians', target: { nav: 'presence', tab: 'learners' } },
    { id: 'pres-clearance', label: 'Bulk CSV & Clearance', target: { nav: 'presence', tab: 'clearance' } },
    { id: 'pres-schools', label: 'Schools & Streams', target: { nav: 'presence', tab: 'schools' } },
  ],
  timetable_lms: [
    { id: 'tt-matrix', label: 'Master Timetable', target: { nav: 'timetable_lms', tab: 'timetable' } },
    { id: 'tt-homework', label: 'Homework & LMS Notes', target: { nav: 'timetable_lms', tab: 'homework' } },
    { id: 'tt-calendar', label: 'Calendar & Notice Board', target: { nav: 'timetable_lms', tab: 'calendar' } },
  ],
  exams: [
    { id: 'exam-matrix', label: 'Mark Entry Matrix', target: { nav: 'exams', tab: 'matrix' } },
    { id: 'exam-class-att', label: 'Class attendance', target: { nav: 'presence', tab: 'attendance' } },
    { id: 'exam-subj-att', label: 'Subject attendance', target: { nav: 'presence', tab: 'subjects' } },
    { id: 'exam-att-rep', label: 'Attendance Reports', target: { nav: 'reports', tab: 'students' } },
    { id: 'exam-results', label: 'Exam Results', target: { nav: 'exams', tab: 'results', resultsMode: 'broad_sheet' } },
    {
      id: 'exams:academic-reports',
      label: 'Academic Reports',
      children: [
        { id: 'exam-per-student', label: 'Per Student', target: { nav: 'exams', tab: 'results', resultsMode: 'per_student' } },
        { id: 'exam-per-subject', label: 'Per Subject', target: { nav: 'exams', tab: 'results', resultsMode: 'per_subject' } },
        { id: 'exam-per-exam', label: 'Per Exam', target: { nav: 'exams', tab: 'results', resultsMode: 'per_exam' } },
        { id: 'exam-broad-sheet', label: 'Broad Sheet', target: { nav: 'exams', tab: 'results', resultsMode: 'broad_sheet' } },
      ],
    },
    { id: 'exam-progress', label: 'Progress & Performance', target: { nav: 'exams', tab: 'progress' } },
  ],
  campus_life: [
    {
      id: 'campus_life:boarding',
      label: 'Boarding Management',
      children: [
        { id: 'cl-exeat-overview', label: 'Exeat Management', target: { nav: 'exeat', tab: 'overview' } },
        { id: 'cl-exeat-requests', label: 'Requests & Approvals', target: { nav: 'exeat', tab: 'requests' } },
        { id: 'cl-exeat-guardian', label: 'Guardian Verification', target: { nav: 'exeat', tab: 'guardian' } },
        { id: 'cl-exeat-gate', label: 'Gate Officer Console (QR)', target: { nav: 'exeat', tab: 'gate' } },
        { id: 'cl-exeat-overdue', label: 'Overdue Monitoring', target: { nav: 'exeat', tab: 'overdue' } },
        { id: 'cl-boarding', label: 'Hostel Beds & Dormitories', target: { nav: 'campus_life', tab: 'boarding' } },
      ],
    },
    { id: 'cl-library', label: 'Library & Loans', target: { nav: 'campus_life', tab: 'library' } },
    { id: 'cl-discipline', label: 'Pastoral & Discipline', target: { nav: 'campus_life', tab: 'discipline' } },
    { id: 'cl-clubs', label: 'Clubs & Societies', target: { nav: 'campus_life', tab: 'clubs' } },
  ],
  exeat: [],
  finance: [
    { id: 'fin-dsfc', label: 'Daily Close (DSFC)', target: { nav: 'finance', tab: 'dsfc' } },
    { id: 'fin-receipts', label: 'Receipts & Suspense', target: { nav: 'finance', tab: 'receipts' } },
    { id: 'fin-structures', label: 'Fee Structures & Billing', target: { nav: 'finance', tab: 'structures' } },
    {
      id: 'finance:treasury',
      label: 'Treasury & Ledgers',
      children: [
        { id: 'fin-webhooks', label: 'Intents & Webhooks', target: { nav: 'finance', tab: 'webhooks' } },
        { id: 'fin-payables', label: 'Suppliers & Payables', target: { nav: 'finance', tab: 'payables' } },
        { id: 'fin-ledger', label: 'General Ledger & Close', target: { nav: 'finance', tab: 'ledger' } },
      ],
    },
  ],
  procurement: [
    { id: 'proc-req', label: 'Requisitions & POs', target: { nav: 'procurement', sectionId: 'proc-requisitions' } },
    { id: 'proc-inv', label: 'Stores Inventory', target: { nav: 'procurement', sectionId: 'proc-inventory' } },
    { id: 'proc-assets', label: 'Fixed Assets Register', target: { nav: 'procurement', sectionId: 'proc-assets' } },
  ],
  hr_transport: [
    { id: 'hr-staff', label: 'HR & Leave Approvals', target: { nav: 'hr_transport', tab: 'hr' } },
    { id: 'hr-payroll', label: 'Kenya Statutory Payroll', target: { nav: 'hr_transport', tab: 'payroll' } },
    { id: 'hr-transport', label: 'Transport & Fleet Safety', target: { nav: 'hr_transport', tab: 'transport' } },
  ],
  comms_queue: [
    { id: 'comms-sms', label: 'Consent-Gated Messaging', target: { nav: 'comms_queue', tab: 'comms' } },
    { id: 'comms-queue', label: 'SmartSchool Queue', target: { nav: 'comms_queue', tab: 'queue' } },
  ],
  parent_portal: [
    { id: 'par-summary', label: 'Dependants & Summary', target: { nav: 'parent_portal', sectionId: 'parent-summary' } },
    { id: 'par-finance', label: 'Invoices & Receipts', target: { nav: 'parent_portal', sectionId: 'parent-finance' } },
    { id: 'par-academics', label: 'Assessments & Attendance', target: { nav: 'parent_portal', sectionId: 'parent-academics' } },
    { id: 'par-homework', label: 'Homework & Timetable', target: { nav: 'parent_portal', sectionId: 'parent-homework' } },
    { id: 'par-notices', label: 'Notices & Welfare', target: { nav: 'parent_portal', sectionId: 'parent-notices' } },
    { id: 'par-queue', label: 'Campus Appointments', target: { nav: 'parent_portal', sectionId: 'parent-appointments' } },
  ],
  access: [
    { id: 'acc-guardians', label: 'Guardian Verification', target: { nav: 'access', tab: 'guardians' } },
    { id: 'acc-users', label: 'Tenant Users & Scope', target: { nav: 'access', tab: 'users' } },
    { id: 'acc-roles', label: 'RBAC Role Matrix', target: { nav: 'access', tab: 'roles' } },
  ],
  settings: [
    { id: 'set-term', label: 'Academic Term Setup', target: { nav: 'settings', sectionId: 'settings-term' } },
    { id: 'set-policy', label: 'DSFC & AI Policy', target: { nav: 'settings', sectionId: 'settings-governance' } },
  ],
  reports: [
    { id: 'rep-overview', label: 'Executive Overview', target: { nav: 'reports', tab: 'overview' } },
    {
      id: 'reports:operational',
      label: 'Operational Reports',
      children: [
        { id: 'rep-students', label: 'Students & Attendance', target: { nav: 'reports', tab: 'students' } },
        { id: 'rep-staff', label: 'Staff & Leave', target: { nav: 'reports', tab: 'staff' } },
        { id: 'rep-finance', label: 'Finance & Collections', target: { nav: 'reports', tab: 'finance' } },
        { id: 'rep-exams', label: 'Exams & Competency', target: { nav: 'reports', tab: 'exams' } },
        { id: 'rep-transport', label: 'Transport & Safety', target: { nav: 'reports', tab: 'transport' } },
        { id: 'rep-comms', label: 'Communications Log', target: { nav: 'reports', tab: 'comms' } },
      ],
    },
  ],
  soc_grc: [
    { id: 'soc-incidents', label: 'SOC Incidents & Changes', target: { nav: 'soc_grc', tab: 'soc' } },
    { id: 'soc-privacy', label: 'Data Privacy Audit', target: { nav: 'soc_grc', tab: 'privacy' } },
    { id: 'soc-ai', label: 'Governed AI Advisory', target: { nav: 'soc_grc', tab: 'ai' } },
    {
      id: 'soc_grc:assurance',
      label: 'Assurance & Compliance',
      children: [
        { id: 'soc-audit', label: 'Append-Only Audit Trail', target: { nav: 'soc_grc', tab: 'audit' } },
        { id: 'soc-grc', label: 'GRC & Kenyan Legal Gates', target: { nav: 'soc_grc', tab: 'grc' } },
        { id: 'soc-prd', label: 'Architecture PRD v1.0', target: { nav: 'soc_grc', tab: 'prd' } },
      ],
    },
  ],
};

const ALL_SUBGROUP_IDS = Object.values(MODULE_SUBMENUS)
  .flat()
  .filter((entry): entry is ModuleMenuGroup => !isModuleMenuLeaf(entry))
  .map((group) => group.id);

function buildBooleanMap<T extends string>(keys: readonly T[], value: boolean): Record<T, boolean> {
  return keys.reduce(
    (acc, key) => {
      acc[key] = value;
      return acc;
    },
    {} as Record<T, boolean>
  );
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavModule>('dashboard');
  const [presenceTab, setPresenceTab] = useState<PresenceSubTab>('attendance');
  const [timetableTab, setTimetableTab] = useState<TimetableLmsTab>('timetable');
  const [examTab, setExamTab] = useState<ExamSubTab>('matrix');
  const [examResultsMode, setExamResultsMode] = useState<ResultsViewMode>('broad_sheet');
  const [campusLifeTab, setCampusLifeTab] = useState<CampusLifeTab>('library');
  const [exeatTab, setExeatTab] = useState<ExeatTab>('overview');
  const [financeTab, setFinanceTab] = useState<FinanceTab>('dsfc');
  const [hrTransportTab, setHrTransportTab] = useState<HrTransportTab>('hr');
  const [commsQueueTab, setCommsQueueTab] = useState<CommsQueueTab>('comms');
  const [accessTab, setAccessTab] = useState<AccessTab>('guardians');
  const [reportTab, setReportTab] = useState<ReportTab>('overview');
  const [socGrcTab, setSocGrcTab] = useState<SocGrcTab>('soc');
  const [scrollTarget, setScrollTarget] = useState<{
    nav: NavModule;
    id: string;
    seq: number;
  } | null>(null);

  const [expandedGroups, setExpandedGroups] = useState<Record<NavGroupId, boolean>>({
    operations: true,
    admin: true,
  });
  const [expandedModules, setExpandedModules] = useState<Record<NavModule, boolean>>(() => ({
    ...buildBooleanMap(ALL_MODULE_KEYS, false),
    campus_life: true,
    exams: true,
  }));
  const [expandedSubgroups, setExpandedSubgroups] = useState<Record<string, boolean>>(() =>
    buildBooleanMap(ALL_SUBGROUP_IDS, true)
  );

  const [assistantOpen, setAssistantOpen] = useState(true);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);
  const [authMode, setAuthMode] = useState<'DEMO' | 'OIDC' | null>(null);
  const [oidcLoginRequired, setOidcLoginRequired] = useState(false);
  const [oidcError, setOidcError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [personaDrawerOpen, setPersonaDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'error' } | null>(null);

  function notify(msg: string, tone: 'info' | 'error' = 'info') {
    setToast({ msg, tone });
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Ctrl+Space toggles School Virtual Assistant Drawer
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setAssistantOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hasAnyExpanded =
    expandedGroups.operations ||
    expandedGroups.admin ||
    Object.values(expandedModules).some(Boolean);

  function toggleAllMenus() {
    const nextExpanded = !hasAnyExpanded;
    setExpandedGroups({ operations: nextExpanded, admin: nextExpanded });
    setExpandedModules(buildBooleanMap(ALL_MODULE_KEYS, nextExpanded));
    setExpandedSubgroups(buildBooleanMap(ALL_SUBGROUP_IDS, nextExpanded));
  }

  function toggleGroup(groupId: NavGroupId) {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  function toggleModule(moduleId: NavModule) {
    setExpandedModules((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  }

  function toggleSubgroup(subgroupId: string) {
    setExpandedSubgroups((prev) => ({ ...prev, [subgroupId]: !prev[subgroupId] }));
  }

  function selectMenuTarget(target: NavActionTarget, closeMobile = false) {
    switch (target.nav) {
      case 'dashboard':
      case 'procurement':
      case 'parent_portal':
      case 'settings':
        if (target.sectionId) {
          const sectionId = target.sectionId;
          setScrollTarget((prev) => ({
            nav: target.nav,
            id: sectionId,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }
        break;
      case 'presence':
        setPresenceTab(target.tab);
        break;
      case 'timetable_lms':
        setTimetableTab(target.tab);
        break;
      case 'exams':
        setExamTab(target.tab);
        if (target.resultsMode) setExamResultsMode(target.resultsMode);
        break;
      case 'campus_life':
        setCampusLifeTab(target.tab);
        break;
      case 'exeat':
        setExeatTab(target.tab);
        break;
      case 'finance':
        setFinanceTab(target.tab);
        break;
      case 'hr_transport':
        setHrTransportTab(target.tab);
        break;
      case 'comms_queue':
        setCommsQueueTab(target.tab);
        break;
      case 'access':
        setAccessTab(target.tab);
        break;
      case 'reports':
        setReportTab(target.tab);
        break;
      case 'soc_grc':
        setSocGrcTab(target.tab);
        break;
    }
    setActiveNav(target.nav);
    setExpandedModules((prev) => ({
      ...prev,
      [target.nav === 'exeat' ? 'campus_life' : target.nav]: true,
    }));
    if (closeMobile) setMobileNavOpen(false);
  }

  function isMenuTargetActive(target: NavActionTarget): boolean {
    if (activeNav !== target.nav) return false;
    switch (target.nav) {
      case 'dashboard':
      case 'procurement':
      case 'parent_portal':
      case 'settings':
        return target.sectionId ? scrollTarget?.nav === target.nav && scrollTarget?.id === target.sectionId : false;
      case 'presence':
        return presenceTab === target.tab;
      case 'timetable_lms':
        return timetableTab === target.tab;
      case 'exams':
        if (examTab !== target.tab) return false;
        return target.resultsMode === undefined || examResultsMode === target.resultsMode;
      case 'campus_life':
        return campusLifeTab === target.tab;
      case 'exeat':
        return exeatTab === target.tab;
      case 'finance':
        return financeTab === target.tab;
      case 'hr_transport':
        return hrTransportTab === target.tab;
      case 'comms_queue':
        return commsQueueTab === target.tab;
      case 'access':
        return accessTab === target.tab;
      case 'reports':
        return reportTab === target.tab;
      case 'soc_grc':
        return socGrcTab === target.tab;
    }
  }

  function handleQuickNavigate(target: QuickTarget) {
    setScrollTarget(null);
    setActiveNav(target.nav);
    setExpandedModules((prev) => ({
      ...prev,
      [target.nav === 'exeat' ? 'campus_life' : target.nav]: true,
    }));
    if (target.nav === 'presence' && target.presenceTab) {
      setPresenceTab(target.presenceTab);
    } else if (target.nav === 'timetable_lms' && target.subTab) {
      setTimetableTab(target.subTab);
    } else if (target.nav === 'campus_life' && target.subTab) {
      setCampusLifeTab(target.subTab);
    } else if (target.nav === 'exeat') {
      setExeatTab(target.subTab ?? 'overview');
    } else if (target.nav === 'finance' && target.financeTab) {
      setFinanceTab(target.financeTab);
    } else if (target.nav === 'hr_transport' && target.subTab) {
      setHrTransportTab(target.subTab);
    } else if (target.nav === 'comms_queue' && target.subTab) {
      setCommsQueueTab(target.subTab);
    } else if (target.nav === 'reports' && target.reportTab) {
      setReportTab(target.reportTab);
    } else if (target.nav === 'soc_grc' && target.subTab) {
      setSocGrcTab(target.subTab);
    }
  }

  async function signInAs(userId?: string) {
    try {
      const authRes = await apiFetch<AuthSession>('/api/v1/auth/session', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      setMemoryAuthToken(authRes.token);
      setSession(authRes);
      if (authRes.user.role === 'PARENT') {
        setActiveNav('parent_portal');
      } else {
        setActiveNav((prev) => (prev === 'parent_portal' ? 'dashboard' : prev));
      }
      setPersonaDrawerOpen(false);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to establish synthetic OIDC session.';
      setBootError(msg);
    }
  }

  async function bootSession(cancelledRef?: { cancelled: boolean }) {
    setBootError(null);
    setOidcLoginRequired(false);
    const params = new URLSearchParams(window.location.search);
    const callbackError = params.get('oidc_error');
    if (callbackError) {
      setOidcError(callbackError);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const maxAttempts = 4;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const modeInfo = await apiFetch<{
          mode: 'OIDC' | 'DEMO' | 'BLOCKED';
        }>('/api/v1/auth/mode');
        if (cancelledRef?.cancelled) return;

        if (modeInfo.mode === 'OIDC') {
          setAuthMode('OIDC');
          try {
            const oidcRes = await apiFetch<{ user: AuthSession['user']; tenant: Tenant }>(
              '/api/v1/auth/oidc/session'
            );
            if (cancelledRef?.cancelled) return;
            setMemoryAuthToken(null);
            setTenants([oidcRes.tenant]);
            setSession({ token: '', user: oidcRes.user, tenant: oidcRes.tenant });
            if (oidcRes.user.role === 'PARENT') {
              setActiveNav('parent_portal');
            }
          } catch (sessErr) {
            if (sessErr instanceof ApiClientError && sessErr.status === 401) {
              setOidcLoginRequired(true);
              return;
            }
            throw sessErr;
          }
          return;
        }

        if (modeInfo.mode === 'BLOCKED') {
          setBootError('Demo authentication is disabled and no OIDC identity adapter is configured.');
          return;
        }

        setAuthMode('DEMO');
        const catalog = await apiFetch<{
          tenants: Tenant[];
          personas: PersonaOption[];
        }>('/api/v1/auth/personas');
        if (cancelledRef?.cancelled) return;
        setTenants(catalog.tenants);
        setPersonas(catalog.personas);
        await signInAs(catalog.personas[0]?.id);
        return;
      } catch (err) {
        if (cancelledRef?.cancelled) return;
        const isTransient =
          !(err instanceof ApiClientError) ||
          (err.apiError.code !== 'PRODUCTION_STARTUP_BLOCKED' &&
            (err.status === 502 || err.status === 503 || err.status === 504));
        if (isTransient && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 700));
          continue;
        }
        const msg =
          err instanceof ApiClientError
            ? `${err.apiError.code}: ${err.apiError.message}`
            : err instanceof Error
              ? err.message
              : 'Unable to connect to SchoolOS backend.';
        setBootError(msg);
        return;
      }
    }
  }

  useEffect(() => {
    const ref = { cancelled: false };
    void bootSession(ref);
    return () => {
      ref.cancelled = true;
    };
  }, []);

  async function handleResetDemo() {
    try {
      await apiFetch('/api/v1/demo/reset', { method: 'POST' });
      notify('Synthetic multi-tenant fixture reset to baseline.');
      if (session) {
        await signInAs(session.user.id);
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Reset failed.';
      notify(msg, 'error');
    }
  }

  if (bootError) {
    const isDemoDisabled = bootError.toLowerCase().includes('demo authentication is disabled');
    const isMissingBackend = bootError.startsWith('API_BACKEND_NOT_FOUND:');
    const isProdBlocked = bootError.startsWith('PRODUCTION_STARTUP_BLOCKED:');
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <div className="text-xs font-mono text-amber-700 font-semibold">
              {isProdBlocked
                ? 'PRODUCTION GATE ENFORCED'
                : isDemoDisabled
                  ? 'AUTH BOUNDARY ENFORCED'
                  : isMissingBackend
                    ? 'BACKEND API NOT MOUNTED'
                    : 'STARTUP CHECK FAILED'}
            </div>
            <h1 className="text-base font-semibold text-slate-900 mt-1">
              {isProdBlocked
                ? 'SchoolOS Kenya — Trusted Identity Adapter Required'
                : isDemoDisabled
                  ? 'SchoolOS Kenya — Synthetic Demo Authentication Disabled'
                  : isMissingBackend
                    ? 'SchoolOS Kenya — Backend Server Required'
                    : 'SchoolOS Kenya Startup Error'}
            </h1>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            {isProdBlocked
              ? 'The API server is mounted, and production startup is intentionally blocked until a trusted OIDC identity adapter, strong SESSION_SECRET, and persistent PostgreSQL repositories are configured (D-8). For a Vercel Preview deployment, set ENABLE_DEMO_AUTH=true in the Preview environment only to evaluate the synthetic workspace; never enable it in Production. Locally, use "npm run dev".'
              : isDemoDisabled
                ? 'Synthetic persona login is opt-in outside production. Locally, set ENABLE_DEMO_AUTH=true in your .env file and restart "npm run dev". On a Vercel Preview deployment, add ENABLE_DEMO_AUTH=true to the Preview environment variables and redeploy, because existing deployments do not pick up new variables. Never enable it in Production; configure a trusted OIDC identity adapter there instead.'
                : isMissingBackend
                  ? 'This static frontend build cannot reach the SchoolOS Express API (/api/v1/auth/personas returned HTTP 404). Run the full-stack server ("npm run dev" or "npm start"), or configure VITE_API_BASE_URL to point to a running non-production backend. Production deployments require a trusted OIDC identity adapter and PostgreSQL.'
                  : bootError}
          </p>
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={() => {
                void bootSession();
              }}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session state even if server cookie already expired.
    }
    setMemoryAuthToken(null);
    setSession(null);
    setOidcLoginRequired(true);
  }

  if (oidcLoginRequired) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <div className="text-xs font-mono text-emerald-700 font-semibold">
              OIDC + POSTGRESQL IDENTITY ACTIVE
            </div>
            <h1 className="text-base font-semibold text-slate-900 mt-1">
              SchoolOS Kenya — Sign In
            </h1>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            Authenticate with your institution&apos;s OpenID Connect provider. Tenant scope and
            least-privilege role are resolved from PostgreSQL membership records after cryptographic
            ID-token verification.
          </p>
          {oidcError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {oidcError}
            </div>
          )}
          <div className="flex items-center gap-3 pt-1">
            <a
              href={resolveApiUrl('/api/v1/auth/oidc/login')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Sign in with School Identity (OIDC)</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">
          Connecting to SchoolOS authentication &amp; tenant scope...
        </div>
      </div>
    );
  }

  const activeNavMeta = ALL_NAV_ITEMS.find((n) => n.id === activeNav);
  const activeNavLabel =
    activeNav === 'exeat'
      ? 'Student Welfare / Boarding Management / Exeat Management'
      : activeNavMeta?.label ?? 'Dashboard';

  function renderMenuLeaf(leaf: ModuleMenuLeaf, closeMobile: boolean) {
    const subActive = isMenuTargetActive(leaf.target);
    return (
      <li key={leaf.id}>
        <button
          type="button"
          onClick={() => selectMenuTarget(leaf.target, closeMobile)}
          aria-current={subActive ? 'page' : undefined}
          className={`w-full px-3 py-1.5 text-xs font-medium rounded-md transition-colors text-left whitespace-nowrap truncate ${
            subActive
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          {leaf.label}
        </button>
      </li>
    );
  }

  function renderNavGroup(
    groupId: NavGroupId,
    title: string,
    items: typeof CORE_NAV_ITEMS,
    closeMobile: boolean
  ) {
    const groupExpanded = expandedGroups[groupId];
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => toggleGroup(groupId)}
          aria-expanded={groupExpanded}
          className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-mono text-slate-400 hover:text-slate-200 rounded-md hover:bg-slate-800/40 transition-colors whitespace-nowrap"
        >
          <span className="truncate">{title}</span>
          {groupExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-500" />
          )}
        </button>

        {groupExpanded && (
          <div className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeNav === item.id || (item.id === 'campus_life' && activeNav === 'exeat');
              const isModuleExpanded = expandedModules[item.id];
              const submenus = MODULE_SUBMENUS[item.id];
              return (
                <div key={item.id} className="space-y-1">
                  <div
                    className={`flex items-center gap-1 rounded-md transition-colors ${
                      isActive
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setScrollTarget(null);
                        setActiveNav(item.id);
                        setExpandedModules((prev) => ({ ...prev, [item.id]: true }));
                        if (closeMobile) setMobileNavOpen(false);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className="flex-1 min-w-0 flex items-center gap-3 pl-3 pr-1 py-2 text-sm font-medium text-left whitespace-nowrap"
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleModule(item.id)}
                      aria-expanded={isModuleExpanded}
                      aria-label={`${isModuleExpanded ? 'Collapse' : 'Expand'} ${item.label} menu`}
                      className="p-1.5 mr-1 rounded text-slate-400 hover:text-white hover:bg-slate-700/60 transition-colors shrink-0"
                    >
                      {isModuleExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isModuleExpanded && submenus.length > 0 && (
                    <ul
                      aria-label={`${item.label} submenu`}
                      className="ml-5 pl-2.5 border-l border-slate-700/80 space-y-0.5"
                    >
                      {submenus.map((entry) =>
                        isModuleMenuLeaf(entry) ? (
                          renderMenuLeaf(entry, closeMobile)
                        ) : (
                          <li key={entry.id} className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleSubgroup(entry.id)}
                              aria-expanded={expandedSubgroups[entry.id] ?? true}
                              className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 rounded-md transition-colors text-left whitespace-nowrap"
                            >
                              <span className="truncate">{entry.label}</span>
                              {(expandedSubgroups[entry.id] ?? true) ? (
                                <ChevronDown className="w-3 h-3 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3 h-3 shrink-0" />
                              )}
                            </button>
                            {(expandedSubgroups[entry.id] ?? true) && (
                              <ul
                                aria-label={`${entry.label} submenu`}
                                className="ml-3 pl-2.5 mt-0.5 border-l border-slate-700/80 space-y-0.5"
                              >
                                {entry.children.map((leaf) =>
                                  renderMenuLeaf(leaf, closeMobile)
                                )}
                              </ul>
                            )}
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function renderNavButtons(closeMobile = false) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between px-3 pb-1 border-b border-slate-800/80">
          <span className="text-[11px] font-mono text-slate-500">Navigation</span>
          <button
            type="button"
            onClick={toggleAllMenus}
            className="inline-flex items-center gap-1 py-1 px-2 text-[11px] font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors whitespace-nowrap shrink-0"
          >
            {hasAnyExpanded ? (
              <>
                <ChevronsDownUp className="w-3 h-3 shrink-0" />
                <span>Collapse all</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="w-3 h-3 shrink-0" />
                <span>Expand all</span>
              </>
            )}
          </button>
        </div>

        {renderNavGroup('operations', 'School Operations', CORE_NAV_ITEMS, closeMobile)}
        {renderNavGroup('admin', 'Administration & Reports', ADMIN_NAV_ITEMS, closeMobile)}
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[256px] lg:shrink-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="px-5 py-4 border-b border-slate-800">
          <div className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            SchoolOS Kenya
          </div>
          <div className="mt-1 text-xs text-slate-400 truncate">
            {session.tenant.name}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          {renderNavButtons(false)}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2 text-xs">
          <div className="text-slate-400">Signed-in Synthetic Persona</div>
          <div className="font-medium text-white truncate">{session.user.fullName}</div>
          <div className="font-mono text-slate-400 truncate">
            {session.user.role} · {session.tenant.slug}
          </div>
          <button
            onClick={() => setPersonaDrawerOpen(true)}
            className="w-full mt-2 py-2 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-colors"
          >
            Switch Tenant / Persona
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-slate-900 text-slate-100 flex flex-col z-50">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-white">SchoolOS Kenya</span>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 overflow-y-auto">
              {renderNavButtons(true)}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-8 h-14 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{session.tenant.name}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setAssistantOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                assistantOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle School Virtual Assistant (Ctrl+Space)"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Virtual Assistant</span>
            </button>
            {authMode === 'OIDC' ? (
              <>
                <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-slate-50 rounded-md text-slate-700 whitespace-nowrap shrink-0">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{session.user.roleLabel}</span>
                </span>
                <button
                  onClick={() => {
                    void handleLogout();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setPersonaDrawerOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{session.user.roleLabel}</span>
                </button>
                <button
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                  title="Reset Synthetic Data"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Reset</span>
                </button>
              </>
            )}
          </div>
        </header>

        {toast && (
          <div
            className={`px-4 lg:px-8 py-2.5 text-xs font-medium border-b flex items-center justify-between gap-4 shrink-0 ${
              toast.tone === 'error'
                ? 'bg-red-50 text-red-800 border-red-200'
                : 'bg-emerald-50 text-emerald-900 border-emerald-200'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              onClick={() => setToast(null)}
              className="text-xs underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <main className="p-4 lg:p-8 max-w-[1380px] w-full mx-auto">
            <Suspense
              fallback={
                <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-500">
                  Loading module...
                </div>
              }
            >
              {activeNav === 'dashboard' && (
                <DashboardView
                  session={session}
                  assistantOpen={assistantOpen}
                  scrollSection={scrollTarget?.nav === 'dashboard' ? scrollTarget : null}
                  onToggleAssistant={() => setAssistantOpen((v) => !v)}
                  onNavigate={handleQuickNavigate}
                />
              )}
              {activeNav === 'presence' && (
                <PresenceAcademicsView
                  session={session}
                  initialTab={presenceTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'timetable_lms' && (
                <TimetableLmsView
                  session={session}
                  initialTab={timetableTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'exams' && (
                <ExaminationView
                  session={session}
                  initialTab={examTab}
                  initialResultsMode={examResultsMode}
                  onNotify={notify}
                />
              )}
              {activeNav === 'campus_life' && (
                <CampusLifeView
                  session={session}
                  initialTab={campusLifeTab}
                  onNotify={notify}
                  onOpenExeat={() => {
                    setExeatTab('overview');
                    setActiveNav('exeat');
                  }}
                />
              )}
              {activeNav === 'exeat' && (
                <ExeatManagementView
                  session={session}
                  initialTab={exeatTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'finance' && (
                <FinanceDsfcView
                  session={session}
                  initialTab={financeTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'procurement' && (
                <ProcurementStoresView
                  session={session}
                  scrollSection={scrollTarget?.nav === 'procurement' ? scrollTarget : null}
                  onNotify={notify}
                />
              )}
              {activeNav === 'hr_transport' && (
                <HrTransportView
                  session={session}
                  initialTab={hrTransportTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'comms_queue' && (
                <CommsQueueView
                  session={session}
                  initialTab={commsQueueTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'parent_portal' && (
                <ParentPortalView
                  session={session}
                  scrollSection={scrollTarget?.nav === 'parent_portal' ? scrollTarget : null}
                  onNotify={notify}
                />
              )}
              {activeNav === 'access' && (
                <AccessVerificationView
                  session={session}
                  initialTab={accessTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'settings' && (
                <SystemSettingsView
                  session={session}
                  scrollSection={scrollTarget?.nav === 'settings' ? scrollTarget : null}
                  onNotify={notify}
                />
              )}
              {activeNav === 'reports' && (
                <ReportsHubView
                  session={session}
                  initialTab={reportTab}
                  onNotify={notify}
                />
              )}
              {activeNav === 'soc_grc' && (
                <SocGrcView
                  session={session}
                  initialTab={socGrcTab}
                  onNotify={notify}
                />
              )}
            </Suspense>
          </main>
        </div>

        {/* Floating Quick Launcher when Virtual Assistant Drawer is Closed */}
        {!assistantOpen && (
          <button
            onClick={() => setAssistantOpen(true)}
            className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg border border-slate-700 hover:bg-slate-800 transition-colors"
          >
            <Bot className="w-4 h-4 text-amber-400" />
            <span>School Virtual Assistant</span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+Space</span>
          </button>
        )}
      </div>

      {/* Collapsible Right-Side School Virtual Assistant Drawer */}
      <VirtualAssistantDrawer
        session={session}
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
      />

      {/* Synthetic OIDC Tenant & Persona Switcher Modal */}
      {personaDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Switch Synthetic OIDC Persona &amp; Tenant Scope
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Test server-side RBAC, maker-checker segregation of duties, and strict tenant isolation across Acacia Ridge (Tenant A) and Coastline Prep (Tenant B).
                </p>
              </div>
              <button
                onClick={() => setPersonaDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {tenants.map((t) => (
              <div key={t.id} className="space-y-2">
                <div className="text-xs font-semibold text-slate-900">
                  {t.name} <span className="font-mono text-slate-500">({t.slug})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {personas
                    .filter((p) => p.tenantId === t.id)
                    .map((p) => {
                      const isCurrent = session.user.id === p.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => signInAs(p.id)}
                          className={`text-left p-3 rounded-md border transition-colors ${
                            isCurrent
                              ? 'border-slate-900 bg-slate-50'
                              : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            {p.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {p.roleLabel} · {p.email}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
