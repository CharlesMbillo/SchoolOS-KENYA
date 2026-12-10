import { useEffect, useState } from 'react';
import {
  Bot,
  Boxes,
  Briefcase,
  ClipboardCheck,
  ChevronDown,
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
import { AccessVerificationView } from './components/AccessVerificationView';
import { CoDriverDrawer } from './components/CoDriverDrawer';
import { CommsQueueView, type CommsQueueTab } from './components/CommsQueueView';
import { DashboardView, type QuickTarget } from './components/DashboardView';
import { ExaminationView, type ExamSubTab, type ResultsViewMode } from './components/ExaminationView';
import { FinanceDsfcView, type FinanceTab } from './components/FinanceDsfcView';
import { HrTransportView, type HrTransportTab } from './components/HrTransportView';
import { ParentPortalView } from './components/ParentPortalView';
import {
  PresenceAcademicsView,
  type PresenceSubTab,
} from './components/PresenceAcademicsView';
import { ProcurementStoresView } from './components/ProcurementStoresView';
import { ReportsHubView, type ReportTab } from './components/ReportsHubView';
import { SocGrcView, type SocGrcTab } from './components/SocGrcView';
import { SystemSettingsView } from './components/SystemSettingsView';
import type { AuthSession, PersonaOption, Tenant } from './types';

type NavModule =
  | 'dashboard'
  | 'presence'
  | 'exams'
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
  { id: 'exams', label: 'Examination', icon: FileSpreadsheet },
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

type ExaminationSubItem =
  | { label: string; nav: 'exams'; tab: ExamSubTab; resultsMode?: ResultsViewMode }
  | { label: string; nav: 'presence'; tab: PresenceSubTab }
  | { label: string; nav: 'reports'; tab: ReportTab };

type ExaminationNavEntry = ExaminationSubItem | { label: string; children: ExaminationSubItem[] };

const EXAMINATION_NAV_ENTRIES: ExaminationNavEntry[] = [
  { label: 'Mark Entry Matrix', nav: 'exams', tab: 'matrix' },
  { label: 'Class attendance', nav: 'presence', tab: 'attendance' },
  { label: 'Subject attendance', nav: 'presence', tab: 'subjects' },
  { label: 'Attendance Reports', nav: 'reports', tab: 'students' },
  { label: 'Exam Results', nav: 'exams', tab: 'results', resultsMode: 'broad_sheet' },
  {
    label: 'Academic Reports',
    children: [
      { label: 'Per Student', nav: 'exams', tab: 'results', resultsMode: 'per_student' },
      { label: 'Per Subject', nav: 'exams', tab: 'results', resultsMode: 'per_subject' },
      { label: 'Per Exam', nav: 'exams', tab: 'results', resultsMode: 'per_exam' },
      { label: 'Broad Sheet', nav: 'exams', tab: 'results', resultsMode: 'broad_sheet' },
    ],
  },
  { label: 'Progress & Performance', nav: 'exams', tab: 'progress' },
];

function isExaminationSubItem(entry: ExaminationNavEntry): entry is ExaminationSubItem {
  return !('children' in entry);
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavModule>('dashboard');
  const [presenceTab, setPresenceTab] = useState<PresenceSubTab>('attendance');
  const [examTab, setExamTab] = useState<ExamSubTab>('matrix');
  const [examResultsMode, setExamResultsMode] = useState<ResultsViewMode>('broad_sheet');
  const [financeTab, setFinanceTab] = useState<FinanceTab>('dsfc');
  const [hrTransportTab, setHrTransportTab] = useState<HrTransportTab>('hr');
  const [commsQueueTab, setCommsQueueTab] = useState<CommsQueueTab>('comms');
  const [reportTab, setReportTab] = useState<ReportTab>('overview');
  const [socGrcTab, setSocGrcTab] = useState<SocGrcTab>('soc');

  const [coDriverOpen, setCoDriverOpen] = useState(true);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);
  const [authMode, setAuthMode] = useState<'DEMO' | 'OIDC' | null>(null);
  const [oidcLoginRequired, setOidcLoginRequired] = useState(false);
  const [oidcError, setOidcError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [personaDrawerOpen, setPersonaDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedModules, setExpandedModules] = useState<Partial<Record<NavModule, boolean>>>({});
  const [academicReportsOpen, setAcademicReportsOpen] = useState(false);
  const [navigationRevision, setNavigationRevision] = useState(0);
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'error' } | null>(null);

  function notify(msg: string, tone: 'info' | 'error' = 'info') {
    setToast({ msg, tone });
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Ctrl+Space toggles School Co-Driver Drawer
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setCoDriverOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function selectExaminationSubItem(item: ExaminationSubItem) {
    if (item.nav === 'exams') {
      setExamTab(item.tab);
      if (item.resultsMode) setExamResultsMode(item.resultsMode);
    } else if (item.nav === 'presence') {
      setPresenceTab(item.tab);
    } else {
      setReportTab(item.tab);
    }
    setActiveNav(item.nav);
    setNavigationRevision((revision) => revision + 1);
    setMobileNavOpen(false);
  }

  function isExaminationSubItemActive(item: ExaminationSubItem) {
    if (activeNav !== item.nav) return false;
    if (item.nav === 'exams') {
      if (examTab !== item.tab) return false;
      return item.resultsMode === undefined || examResultsMode === item.resultsMode;
    }
    if (item.nav === 'presence') return presenceTab === item.tab;
    return reportTab === item.tab;
  }

  function renderExaminationSubItem(sub: ExaminationSubItem) {
    const subActive = isExaminationSubItemActive(sub);
    return (
      <li key={sub.label}>
        <button
          onClick={() => selectExaminationSubItem(sub)}
          aria-current={subActive ? 'page' : undefined}
          className={`w-full px-3 py-1.5 text-xs font-medium rounded-md transition-colors text-left whitespace-nowrap ${
            subActive
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          {sub.label}
        </button>
      </li>
    );
  }

  function handleQuickNavigate(target: QuickTarget) {
    setActiveNav(target.nav);
    if (target.nav === 'presence' && target.presenceTab) {
      setPresenceTab(target.presenceTab);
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
          <form action={resolveApiUrl('/api/v1/auth/oidc/login')} method="get" className="flex flex-col gap-3 pt-1">
            <label htmlFor="school-slug" className="text-sm font-medium text-slate-900">School slug</label>
            <input
              id="school-slug"
              name="slug"
              type="text"
              required
              maxLength={63}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              autoComplete="organization"
              placeholder="e.g. acacia-ridge"
              aria-describedby="school-slug-help"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-2 focus:outline-slate-900"
            />
            <p id="school-slug-help" className="text-sm text-slate-600">Use the lowercase school slug provided by your administrator.</p>
            <button
              type="submit"
              className="inline-flex w-fit items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <KeyRound className="w-4 h-4" />
              <span>Continue with School Identity</span>
            </button>
          </form>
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

  const activeNavMeta = ALL_NAV_ITEMS.find((n) => n.id === activeNav)!;

  const moduleShortcuts: Partial<Record<NavModule, Array<{ label: string; select: () => void }>>> = {
    presence: [
      { label: 'Registers & Discrepancies', select: () => setPresenceTab('attendance') },
      { label: 'Subject Attendance & Reports', select: () => setPresenceTab('subjects') },
      { label: 'Learners & Guardians', select: () => setPresenceTab('learners') },
      { label: 'Schools & Campuses', select: () => setPresenceTab('schools') },
    ],
    finance: [
      { label: 'Daily Close (DSFC)', select: () => setFinanceTab('dsfc') },
      { label: 'Receipts & Suspense', select: () => setFinanceTab('receipts') },
      { label: 'Structures, Invoices & Write-Offs', select: () => setFinanceTab('structures') },
      { label: 'Payments, Banks & Channels', select: () => setFinanceTab('webhooks') },
      { label: 'Expenses & Payables', select: () => setFinanceTab('payables') },
      { label: 'Bookkeeping, COA & Statements', select: () => setFinanceTab('ledger') },
    ],
    hr_transport: [
      { label: 'Staff HR & Leave Approvals', select: () => setHrTransportTab('hr') },
      { label: 'Transport Routes & Trip Events', select: () => setHrTransportTab('transport') },
    ],
    comms_queue: [
      { label: 'Guardian Communications', select: () => setCommsQueueTab('comms') },
      { label: 'SmartSchool Service Queue', select: () => setCommsQueueTab('queue') },
    ],
    reports: [
      { label: 'Overview Hub', select: () => setReportTab('overview') },
      { label: 'Students', select: () => setReportTab('students') },
      { label: 'Staff & HR', select: () => setReportTab('staff') },
      { label: 'Finance & Fees', select: () => setReportTab('finance') },
      { label: 'Examination', select: () => setReportTab('exams') },
      { label: 'Transport', select: () => setReportTab('transport') },
      { label: 'Communication', select: () => setReportTab('comms') },
    ],
    soc_grc: [
      { label: 'SOC Incidents & Changes', select: () => setSocGrcTab('soc') },
      { label: 'Data Privacy Audit', select: () => setSocGrcTab('privacy') },
      { label: 'Governed AI Advisory', select: () => setSocGrcTab('ai') },
      { label: 'Append-Only Audit Trail', select: () => setSocGrcTab('audit') },
      { label: 'GRC & Kenyan Legal Gates', select: () => setSocGrcTab('grc') },
      { label: 'Architecture PRD v1.0', select: () => setSocGrcTab('prd') },
    ],
  };

  function renderNavButtons(closeMobile = false) {
    function renderModule(item: (typeof ALL_NAV_ITEMS)[number]) {
      const Icon = item.icon;
      const isActive = activeNav === item.id;
      const expanded = !!expandedModules[item.id];
      const submenuId = `${closeMobile ? 'mobile' : 'desktop'}-${item.id}-submenu`;
      const selectModule = (select?: () => void) => {
        select?.();
        setActiveNav(item.id);
        if (select) setNavigationRevision((revision) => revision + 1);
        if (closeMobile) setMobileNavOpen(false);
      };

      return (
        <div key={item.id} className="space-y-1">
          <div className={`flex items-center rounded-md transition-colors ${
            isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          }`}>
            <button
              onClick={() => selectModule()}
              aria-current={isActive ? 'page' : undefined}
              className="min-w-0 flex-1 flex items-center gap-3 pl-3 py-2 text-sm font-medium text-left"
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
            <button
              type="button"
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label} menu`}
              aria-expanded={expanded}
              aria-controls={submenuId}
              onClick={() => setExpandedModules((current) => ({ ...current, [item.id]: !current[item.id] }))}
              className="p-2 rounded-md hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
          <ul id={submenuId} aria-label={`${item.label} submenu`} hidden={!expanded} className="ml-6 pl-3 border-l border-slate-700 space-y-0.5">
            {item.id === 'exams' ? EXAMINATION_NAV_ENTRIES.map((entry) =>
              isExaminationSubItem(entry) ? renderExaminationSubItem(entry) : (
                <li key={entry.label}>
                  <button
                    type="button"
                    aria-expanded={academicReportsOpen}
                    aria-controls={`${submenuId}-academic-reports`}
                    onClick={() => setAcademicReportsOpen((open) => !open)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white text-left"
                  >
                    {entry.label}
                    <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${academicReportsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <ul id={`${submenuId}-academic-reports`} aria-label={`${entry.label} submenu`} hidden={!academicReportsOpen} className="ml-3 pl-3 border-l border-slate-700 space-y-0.5">
                    {entry.children.map(renderExaminationSubItem)}
                  </ul>
                </li>
              )
            ) : (moduleShortcuts[item.id]?.length ? moduleShortcuts[item.id]! : [{ label: `Open ${item.label}`, select: () => {} }]).map((shortcut) => (
              <li key={shortcut.label}>
                <button
                  onClick={() => selectModule(shortcut.select)}
                  className="w-full px-3 py-1.5 text-xs font-medium rounded-md transition-colors text-left text-slate-400 hover:bg-slate-800/60 hover:text-white"
                >
                  {shortcut.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-mono text-slate-400">School Operations</div>
          {CORE_NAV_ITEMS.map(renderModule)}
        </div>
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-mono text-slate-400">Administration &amp; Reports</div>
          {ADMIN_NAV_ITEMS.map(renderModule)}
        </div>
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
              className="lg:hidden shrink-0 p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{session.tenant.name}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setCoDriverOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                coDriverOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle School Co-Driver (Ctrl+Space)"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="sr-only lg:not-sr-only">Co-Driver</span>
            </button>
            {authMode === 'OIDC' ? (
              <>
                <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-slate-50 rounded-md text-slate-700 whitespace-nowrap shrink-0">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="sr-only lg:not-sr-only">{session.user.roleLabel}</span>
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
                  <span className="sr-only lg:not-sr-only">{session.user.roleLabel}</span>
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
          <main key={navigationRevision} className="p-4 lg:p-8 max-w-[1380px] w-full mx-auto">
            {activeNav === 'dashboard' && (
              <DashboardView
                session={session}
                coDriverOpen={coDriverOpen}
                onToggleCoDriver={() => setCoDriverOpen((v) => !v)}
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
            {activeNav === 'exams' && (
              <ExaminationView
              session={session}
              initialTab={examTab}
              initialResultsMode={examResultsMode}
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
              <ProcurementStoresView session={session} onNotify={notify} />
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
              <ParentPortalView session={session} onNotify={notify} />
            )}
            {activeNav === 'access' && (
              <AccessVerificationView session={session} onNotify={notify} />
            )}
            {activeNav === 'settings' && (
              <SystemSettingsView session={session} onNotify={notify} />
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
          </main>
        </div>

        {/* Floating Quick Launcher when Co-Driver Drawer is Closed */}
        {!coDriverOpen && (
          <button
            onClick={() => setCoDriverOpen(true)}
            className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg border border-slate-700 hover:bg-slate-800 transition-colors"
          >
            <Bot className="w-4 h-4 text-amber-400" />
            <span>School Co-Driver</span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+Space</span>
          </button>
        )}
      </div>

      {/* Collapsible Right-Side School Co-Driver Drawer */}
      <CoDriverDrawer
        session={session}
        open={coDriverOpen}
        onClose={() => setCoDriverOpen(false)}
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
