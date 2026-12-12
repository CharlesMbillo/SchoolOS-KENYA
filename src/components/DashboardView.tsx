import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Bot,
  Boxes,
  Building2,
  Bus,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  Landmark,
  MessageSquare,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  UsersRound,
} from 'lucide-react';
import { ApiClientError, apiFetch, formatKes, formatUtcTime } from '../api/client';
import type { AuthSession, DashboardSummary } from '../types';

function getTenantGreeting(timeZone: string): string {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const hour = Number.parseInt(hourStr, 10) % 24;
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    return 'Good evening';
  } catch {
    return 'Welcome back';
  }
}

function formatTenantUpdatedTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-KE', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return formatUtcTime(iso);
  }
}

export type QuickTarget =
  | { nav: 'presence'; presenceTab?: 'attendance' | 'learners' | 'schools' | 'clearance' }
  | { nav: 'timetable_lms'; subTab?: 'timetable' | 'homework' | 'calendar' }
  | { nav: 'campus_life'; subTab?: 'library' | 'boarding' | 'discipline' | 'clubs' }
  | { nav: 'exeat'; subTab?: 'overview' | 'requests' | 'guardian' | 'gate' | 'overdue' }
  | { nav: 'exams' }
  | { nav: 'finance'; financeTab?: 'dsfc' | 'receipts' | 'webhooks' | 'ledger' }
  | { nav: 'procurement' }
  | { nav: 'parent_portal' }
  | { nav: 'hr_transport'; subTab?: 'hr' | 'payroll' | 'transport' }
  | { nav: 'comms_queue'; subTab?: 'comms' | 'queue' }
  | { nav: 'access' }
  | { nav: 'settings' }
  | {
      nav: 'reports';
      reportTab?:
        | 'overview'
        | 'students'
        | 'staff'
        | 'finance'
        | 'exams'
        | 'transport'
        | 'comms';
    }
  | { nav: 'soc_grc'; subTab?: 'soc' | 'privacy' | 'ai' | 'audit' | 'grc' | 'prd' };

interface DashboardViewProps {
  session: AuthSession;
  assistantOpen: boolean;
  scrollSection?: { id: string; seq: number } | null;
  onToggleAssistant: () => void;
  onNavigate: (target: QuickTarget) => void;
}

export function DashboardView({
  session,
  assistantOpen,
  scrollSection,
  onToggleAssistant,
  onNavigate,
}: DashboardViewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const activeScopeRef = useRef('');

  const loadSummary = useCallback(
    async (mode: 'initial' | 'refresh') => {
      const scopeKey = `${session.user.id}:${session.tenant.id}`;
      activeScopeRef.current = scopeKey;
      if (mode === 'initial') {
        setLoading(true);
        setSummary(null);
      } else {
        setRefreshing(true);
      }
      setErrorMsg(null);
      try {
        const res = await apiFetch<DashboardSummary>('/api/v1/dashboard/summary');
        if (activeScopeRef.current !== scopeKey) return;
        setSummary(res);
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        if (activeScopeRef.current !== scopeKey) return;
        setErrorMsg(
          err instanceof ApiClientError
            ? `${err.apiError.code}: ${err.apiError.message}`
            : 'Unable to load dashboard summary.'
        );
      } finally {
        if (activeScopeRef.current === scopeKey) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [session.user.id, session.tenant.id]
  );

  useEffect(() => {
    void loadSummary('initial');
  }, [loadSummary]);

  useEffect(() => {
    if (!scrollSection || loading) return;
    document
      .getElementById(scrollSection.id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scrollSection, loading]);

  const activeTerm = summary?.activeSchool?.activeTerm;
  const greeting = getTenantGreeting(session.tenant.timezone);
  const totalGender =
    summary?.genderBreakdown
      ? summary.genderBreakdown.male + summary.genderBreakdown.female
      : 0;
  const femaleShare =
    totalGender > 0 && summary?.genderBreakdown
      ? (summary.genderBreakdown.female / totalGender) * 100
      : 50;
  const maxClassCount = Math.max(
    1,
    ...(summary?.classEnrollment?.map((c) => c.count) ?? [1])
  );

  return (
    <div className="space-y-6">
      {/* Executive Command Center Greeting Banner */}
      <section className="bg-slate-900 text-white rounded-lg p-6 lg:p-7 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-mono text-slate-400">
            {summary?.activeSchool?.name ?? session.tenant.name} ·{' '}
            {activeTerm
              ? `${activeTerm.academicYear} / ${activeTerm.termName}`
              : 'Active term not configured'}{' '}
            · {session.tenant.timezone}
          </div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-white">
            {greeting}, {session.tenant.name}
          </h1>
          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Active Role: {session.user.roleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Single-Role Segregation (SEC-005)</span>
            <span aria-hidden="true">·</span>
            <span>
              {lastUpdatedAt
                ? `Updated ${formatTenantUpdatedTime(lastUpdatedAt, session.tenant.timezone)} (${session.tenant.timezone})`
                : loading
                  ? 'Loading live metrics...'
                  : 'Sync pending'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadSummary(summary ? 'refresh' : 'initial')}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium border border-slate-700 bg-slate-800 text-slate-100 rounded-md hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAssistant}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="w-4 h-4" />
            <span>
              {assistantOpen
                ? 'Hide Virtual Assistant (Ctrl+Space)'
                : 'Open Virtual Assistant (Ctrl+Space)'}
            </span>
          </button>
        </div>
      </section>

      {/* Start Here — 8 Workflow Quick Actions */}
      <section id="dash-start-here" className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 scroll-mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Start Here</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Direct workflow entry points enforced by server-side RBAC and maker-checker verification.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Take Attendance',
              sub: 'Supervised class registers',
              icon: ClipboardCheck,
              target: { nav: 'presence', presenceTab: 'attendance' } as QuickTarget,
            },
            {
              label: 'Enter Marks',
              sub: 'CBE & term assessments',
              icon: FileSpreadsheet,
              target: { nav: 'exams' } as QuickTarget,
            },
            {
              label: 'Record Payment',
              sub: 'Intents & webhook inbox',
              icon: CreditCard,
              target: { nav: 'finance', financeTab: 'webhooks' } as QuickTarget,
            },
            {
              label: 'Find Receipts',
              sub: 'Search & suspense queue',
              icon: Receipt,
              target: { nav: 'finance', financeTab: 'receipts' } as QuickTarget,
            },
            {
              label: 'Register Student',
              sub: 'Enrolment & guardian ID',
              icon: UserPlus,
              target: { nav: 'presence', presenceTab: 'learners' } as QuickTarget,
            },
            {
              label: 'Send SMS',
              sub: 'Consent-gated notices',
              icon: Send,
              target: { nav: 'comms_queue', subTab: 'comms' } as QuickTarget,
            },
            {
              label: 'School Setup',
              sub: 'Academic term & DSFC rules',
              icon: Building2,
              target: { nav: 'settings' } as QuickTarget,
            },
            {
              label: 'Boarding & Exeat',
              sub: 'Interactive preview · Approvals & QR gate',
              icon: BedDouble,
              target: { nav: 'exeat', subTab: 'overview' } as QuickTarget,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => onNavigate(item.target)}
                className="group text-left p-3.5 rounded-md border border-slate-200 hover:border-slate-400 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{item.sub}</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && summary && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Refresh failed ({errorMsg}). Showing last successful metrics
              {lastUpdatedAt
                ? ` from ${formatTenantUpdatedTime(lastUpdatedAt, session.tenant.timezone)}.`
                : '.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary('refresh')}
            disabled={refreshing}
            className="px-3 py-1.5 text-xs font-medium bg-amber-900 text-white rounded-md hover:bg-amber-800 disabled:opacity-60 whitespace-nowrap"
          >
            {refreshing ? 'Retrying...' : 'Retry Refresh'}
          </button>
        </div>
      )}

      {loading && !summary ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 flex items-center justify-center gap-3 text-xs text-slate-500">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-600" />
          <span>Loading SchoolOS operational summary...</span>
        </div>
      ) : !summary ? (
        <div className="bg-white border border-red-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-red-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg || 'Dashboard metrics unavailable.'}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary('initial')}
            className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            Retry Connection
          </button>
        </div>
      ) : (
        <>
          {/* Top 4 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Active Students</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.activeLearners !== null
                  ? summary.stats.activeLearners
                  : 'Masked'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.stats.verifiedGuardians !== null
                  ? `${summary.stats.verifiedGuardians} verified guardian links`
                  : 'Child-sensitive scope restricted'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Active Staff</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.activeStaff !== null
                  ? summary.stats.activeStaff
                  : 'Restricted'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.pendingApprovals.leaveRequests} pending leave request(s)
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">
                Fee Collected ({summary.stats.dsfcState})
              </div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.feeCollectedTerm !== null
                  ? formatKes(summary.stats.feeCollectedTerm)
                  : 'Restricted'}
              </div>
              <div className="mt-1 text-xs text-amber-700 font-mono tabular-nums">
                {summary.stats.unmatchedVarianceTotal !== null
                  ? `Variance: ${formatKes(summary.stats.unmatchedVarianceTotal)}`
                  : 'Finance scope required'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Classes &amp; Registers</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.classCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.stats.missingRegisters} missing register(s) today
              </div>
            </div>
          </div>

          {/* Analytics Row: Gender Distribution, Class Enrollment, Finance Overview */}
          <div id="dash-analytics" className="grid grid-cols-1 lg:grid-cols-3 gap-6 scroll-mt-4">
            {/* Gender Distribution */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Gender Distribution
                </h3>
                <button
                  onClick={() =>
                    onNavigate({ nav: 'presence', presenceTab: 'learners' })
                  }
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  View All →
                </button>
              </div>

              {!summary.genderBreakdown ? (
                <div className="py-10 text-xs text-slate-500 text-center">
                  Restricted under SEC-001 child-data protection policy.
                </div>
              ) : (
                <div className="py-5 flex items-center justify-center gap-6">
                  <div className="relative w-28 h-28 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-28 h-28 -rotate-90">
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth="4.5"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="4.5"
                        strokeDasharray={`${(femaleShare * 87.96) / 100} 87.96`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {totalGender}
                      </span>
                      <span className="text-[10px] text-slate-500">Active</span>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 shrink-0" />
                      <span className="text-slate-600">Male:</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {summary.genderBreakdown.male}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 shrink-0" />
                      <span className="text-slate-600">Female:</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {summary.genderBreakdown.female}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Class Enrollment */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Class Enrollment
                </h3>
                <button
                  onClick={() =>
                    onNavigate({ nav: 'presence', presenceTab: 'learners' })
                  }
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  View All →
                </button>
              </div>

              {!summary.classEnrollment ? (
                <div className="py-10 text-xs text-slate-500 text-center">
                  Class roster metrics restricted for {session.user.roleLabel}.
                </div>
              ) : (
                <div className="py-4 space-y-3">
                  {summary.classEnrollment.map((cls) => (
                    <div key={cls.classId} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-700">
                          {cls.className}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {cls.count}
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-900 rounded-full"
                          style={{
                            width: `${Math.max(8, (cls.count / maxClassCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Finance Overview */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Finance Overview
                </h3>
                <button
                  onClick={() =>
                    onNavigate({ nav: 'reports', reportTab: 'finance' })
                  }
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Reports →
                </button>
              </div>

              {!summary.financeOverview ? (
                <div className="py-10 text-xs text-slate-500 text-center">
                  Finance posture restricted to Bursar, Finance Approver, and Principal.
                </div>
              ) : (
                <div className="pt-3 space-y-2.5 text-xs">
                  <button
                    onClick={() =>
                      onNavigate({ nav: 'finance', financeTab: 'dsfc' })
                    }
                    className="w-full text-left p-3 rounded-md bg-emerald-50/70 border border-emerald-200 flex items-center justify-between hover:border-emerald-400"
                  >
                    <div>
                      <div className="text-emerald-800 font-medium">
                        Provider-Confirmed Total
                      </div>
                      <div className="text-base font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                        {formatKes(summary.financeOverview.totalConfirmed)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-emerald-700" />
                  </button>

                  <button
                    onClick={() =>
                      onNavigate({ nav: 'finance', financeTab: 'ledger' })
                    }
                    className="w-full text-left p-3 rounded-md bg-amber-50/70 border border-amber-200 flex items-center justify-between hover:border-amber-400"
                  >
                    <div>
                      <div className="text-amber-800 font-medium">
                        Unmatched Close Variance
                      </div>
                      <div className="text-base font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                        {formatKes(summary.financeOverview.unmatchedVariance)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-amber-700" />
                  </button>

                  <button
                    onClick={() =>
                      onNavigate({ nav: 'finance', financeTab: 'receipts' })
                    }
                    className="w-full text-left p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between hover:border-slate-400"
                  >
                    <div>
                      <div className="text-slate-600 font-medium">
                        Verified Fee Transactions
                      </div>
                      <div className="text-base font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                        {summary.financeOverview.transactionCount} · Outstanding{' '}
                        {formatKes(summary.financeOverview.outstandingBalance)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-600" />
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Recent Fee Payments Table */}
          <section id="dash-payments" className="bg-white border border-slate-200 rounded-lg overflow-hidden scroll-mt-4">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Recent Fee Payments
              </h3>
              <button
                onClick={() =>
                  onNavigate({ nav: 'finance', financeTab: 'receipts' })
                }
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                View All →
              </button>
            </div>
            {!summary.recentPayments ? (
              <div className="p-5 text-xs text-slate-500">
                Payment receipts are restricted for {session.user.roleLabel}.
              </div>
            ) : summary.recentPayments.length === 0 ? (
              <div className="p-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>No recent fee payments recorded for {session.tenant.name} yet.</span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ nav: 'finance', financeTab: 'receipts' })
                  }
                  className="px-3 py-1.5 font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  Open Receipts &amp; Suspense
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Receipt &amp; Payer</th>
                      <th className="py-2.5 px-4">Channel</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Allocation</th>
                      <th className="py-2.5 px-4">Date (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {summary.recentPayments.map((pay) => (
                      <tr
                        key={pay.id}
                        onClick={() =>
                          onNavigate({ nav: 'finance', financeTab: 'receipts' })
                        }
                        className="hover:bg-slate-50/70 cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {pay.payerHint}
                          </div>
                          <div className="font-mono text-slate-500">
                            {pay.receiptNo}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {pay.providerCode}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                          {formatKes(pay.amount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          {pay.allocationStatus}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatUtcTime(pay.receivedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* System Modules Directory (9 Cards) */}
          <section id="dash-modules" className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 scroll-mt-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                System Modules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                All operational, governance, safeguarding, and reporting workspaces in {session.tenant.name}.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  title: 'Registration',
                  desc: 'Student enrolment, profiles & guardian verification',
                  meta:
                    summary.stats.activeLearners !== null
                      ? `${summary.stats.activeLearners} active learners`
                      : 'Restricted by role',
                  icon: GraduationCap,
                  target: { nav: 'presence', presenceTab: 'learners' } as QuickTarget,
                },
                {
                  title: 'Examinations',
                  desc: 'Mark entry, CBE grading rules & academic analytics',
                  meta:
                    summary.stats.assessmentCount !== null
                      ? `${summary.stats.assessmentCount} assessments configured`
                      : 'Restricted by role',
                  icon: FileSpreadsheet,
                  target: { nav: 'exams' } as QuickTarget,
                },
                {
                  title: 'Finance & DSFC',
                  desc: 'Fee collection, invoicing, suspense & daily close',
                  meta:
                    summary.stats.paymentTransactionCount !== null
                      ? `${summary.stats.paymentTransactionCount} verified receipts`
                      : 'Restricted by role',
                  icon: Landmark,
                  target: { nav: 'finance', financeTab: 'dsfc' } as QuickTarget,
                },
                {
                  title: 'Procurement & Stores',
                  desc: 'Purchase requisitions, maker-checker POs & store inventory',
                  meta: `${summary.pendingApprovals.procurementRequisitions ?? 0} PO(s) awaiting approval`,
                  icon: Boxes,
                  target: { nav: 'procurement' } as QuickTarget,
                },
                {
                  title: 'Human Resources',
                  desc: 'Staff contracts, leave balances & maker-checker leave',
                  meta:
                    summary.stats.activeStaff !== null
                      ? `${summary.stats.activeStaff} active staff`
                      : 'Restricted by role',
                  icon: Users,
                  target: { nav: 'hr_transport', subTab: 'hr' } as QuickTarget,
                },
                {
                  title: 'Transport',
                  desc: 'Fleet capacity, inspections & supervised trip events',
                  meta: `${summary.stats.activeTransportRoutes} active bus routes`,
                  icon: Bus,
                  target: { nav: 'hr_transport', subTab: 'transport' } as QuickTarget,
                },
                {
                  title: 'Communication',
                  desc: 'Consent-verified SMS templates & SmartSchool Queue',
                  meta: 'Purpose-gated messaging',
                  icon: MessageSquare,
                  target: { nav: 'comms_queue', subTab: 'comms' } as QuickTarget,
                },
                {
                  title: 'Boarding & Exeat',
                  desc: 'Student Welfare · Exeat approvals, guardian confirmation & QR gate console',
                  meta: 'Interactive preview · Draft SQL 0006',
                  icon: BedDouble,
                  target: { nav: 'exeat', subTab: 'overview' } as QuickTarget,
                },
                {
                  title: 'Parent Portal',
                  desc: 'Verified-dependant attendance, CBE results, fees & queue',
                  meta: 'Strict SEC-001 child scope',
                  icon: UsersRound,
                  target: { nav: 'parent_portal' } as QuickTarget,
                },
              ].map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.title}
                    onClick={() => onNavigate(mod.target)}
                    className="text-left border border-slate-200 rounded-lg p-4 hover:border-slate-400 hover:bg-slate-50/50 transition-colors flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-800 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {mod.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {mod.desc}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-100 text-xs font-mono text-slate-600">
                      {mod.meta}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Pending Governance & Maker-Checker Approvals */}
          <section id="dash-approvals" className="bg-white border border-slate-200 rounded-lg p-5 scroll-mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Identity, Verification &amp; Pending Maker-Checker Approvals
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Requester cannot approve own actions (SEC-005)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
              <button
                onClick={() =>
                  onNavigate({ nav: 'finance', financeTab: 'ledger' })
                }
                className="text-left border border-slate-200 rounded-md p-3.5 hover:border-slate-400"
              >
                <div className="text-slate-500">Refund Requests Pending</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.pendingApprovals.refundRequests}
                </div>
                <div className="text-slate-600 mt-1">Review in Finance →</div>
              </button>

              <button
                onClick={() => onNavigate({ nav: 'procurement' })}
                className="text-left border border-slate-200 rounded-md p-3.5 hover:border-slate-400"
              >
                <div className="text-slate-500">Purchase Orders Pending</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.pendingApprovals.procurementRequisitions ?? 0}
                </div>
                <div className="text-slate-600 mt-1">Review in Procurement →</div>
              </button>

              <button
                onClick={() => onNavigate({ nav: 'soc_grc', subTab: 'soc' })}
                className="text-left border border-slate-200 rounded-md p-3.5 hover:border-slate-400"
              >
                <div className="text-slate-500">SOC Change Approvals</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.pendingApprovals.socChanges}
                </div>
                <div className="text-slate-600 mt-1">Review in SOC →</div>
              </button>

              <button
                onClick={() =>
                  onNavigate({ nav: 'hr_transport', subTab: 'hr' })
                }
                className="text-left border border-slate-200 rounded-md p-3.5 hover:border-slate-400"
              >
                <div className="text-slate-500">Staff Leave Requests</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.pendingApprovals.leaveRequests}
                </div>
                <div className="text-slate-600 mt-1">Review in HR →</div>
              </button>

              <button
                onClick={() => onNavigate({ nav: 'soc_grc', subTab: 'ai' })}
                className="text-left border border-slate-200 rounded-md p-3.5 hover:border-slate-400"
              >
                <div className="text-slate-500">AI Advisories Awaiting Human</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.pendingApprovals.aiSuggestions}
                </div>
                <div className="text-slate-600 mt-1">Review in AI Governance →</div>
              </button>
            </div>
          </section>

          {/* Bottom Governance Posture Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              onClick={() => onNavigate({ nav: 'access' })}
              className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-slate-400 transition-colors"
            >
              <div className="text-xs text-slate-500">System Users</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.systemUsersCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Active tenant identities
              </div>
            </button>
            <button
              onClick={() => onNavigate({ nav: 'access' })}
              className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-slate-400 transition-colors"
            >
              <div className="text-xs text-slate-500">Security Roles</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.stats.securityRolesCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Single-role segregation enforced
              </div>
            </button>
            <button
              onClick={() => onNavigate({ nav: 'soc_grc', subTab: 'grc' })}
              className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-slate-400 transition-colors"
            >
              <div className="text-xs text-slate-500">Compliance &amp; Safeguarding</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-emerald-700">
                Active
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.stats.openIncidents} open SOC incident(s) · Zero child GPS
              </div>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
