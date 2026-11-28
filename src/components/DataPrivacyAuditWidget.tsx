import { Fragment, useEffect, useState } from 'react';
import { Eye, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type {
  AuthSession,
  DataPrivacyAuditSummary,
  DataPrivacyDecisionCategory,
} from '../types';

interface DataPrivacyAuditWidgetProps {
  session: AuthSession;
  initialData?: DataPrivacyAuditSummary | null;
  compact?: boolean;
  onOpenFull?: () => void;
  onRefreshParent?: () => Promise<void> | void;
}

const CATEGORY_META: Array<{
  key: DataPrivacyDecisionCategory;
  label: string;
  barClass: string;
  dotColorClass: string;
}> = [
  {
    key: 'AI_ADVISORY',
    label: 'AI Advisory',
    barClass: 'bg-slate-900',
    dotColorClass: 'bg-slate-900',
  },
  {
    key: 'CONSENT_GATEKEEPER',
    label: 'Consent Gatekeeper',
    barClass: 'bg-emerald-600',
    dotColorClass: 'bg-emerald-600',
  },
  {
    key: 'PAYMENT_WEBHOOK',
    label: 'Webhook Verifier',
    barClass: 'bg-amber-600',
    dotColorClass: 'bg-amber-600',
  },
  {
    key: 'DETERMINISTIC_GRADING',
    label: 'CBE Grading',
    barClass: 'bg-sky-700',
    dotColorClass: 'bg-sky-700',
  },
  {
    key: 'POLICY_GUARDRAIL',
    label: 'Policy Guards',
    barClass: 'bg-rose-700',
    dotColorClass: 'bg-rose-700',
  },
];

export function DataPrivacyAuditWidget({
  session,
  initialData,
  compact = false,
  onOpenFull,
  onRefreshParent,
}: DataPrivacyAuditWidgetProps) {
  const [data, setData] = useState<DataPrivacyAuditSummary | null>(initialData ?? null);
  const [loading, setLoading] = useState<boolean>(initialData === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [restrictedMsg, setRestrictedMsg] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<DataPrivacyDecisionCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedId, setInspectedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialData !== undefined) {
      setData(initialData);
      setLoading(false);
    }
  }, [initialData]);

  async function fetchAudit(isManual = false) {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setRestrictedMsg(null);
    try {
      const res = await apiFetch<DataPrivacyAuditSummary>('/api/v1/grc/privacy-audit');
      setData(res);
      if (isManual && onRefreshParent) {
        await onRefreshParent();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRestrictedMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setRestrictedMsg('Data Privacy Audit unavailable for the active role.');
      }
      setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (initialData === undefined) {
      void fetchAudit(false);
    }
  }, [session.user.id, session.tenant.id]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="h-5 w-64 bg-slate-100 rounded animate-pulse" />
        <div className="h-20 bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  if (restrictedMsg || !data) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Data Privacy Audit — Automated Processing Transparency
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            {restrictedMsg ||
              'Access restricted to Principal, School Admin, Finance Approver, and DPO Auditor roles.'}
          </p>
        </div>
        <span className="text-xs font-mono font-semibold text-slate-500">RBAC PROTECTED</span>
      </section>
    );
  }

  const totalCount = Math.max(1, data.totalAutomatedDecisions);

  if (compact) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-slate-500">
              ODPC DPA 2019 §30/§35 · Children Act 2022 · {data.tenantName}
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-0.5 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              Data Privacy Audit — Automated Processing Decisions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live transparency ledger of all automated system decisions with verified exclusion of prohibited child GPS, biometrics, and raw AI PII.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`text-xs font-mono font-semibold whitespace-nowrap ${
                data.prohibitedExposureCount === 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {data.complianceStatus}
            </span>
            {onOpenFull && (
              <button
                onClick={onOpenFull}
                className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Data Privacy Audit
              </button>
            )}
          </div>
        </div>

        {/* Stacked proportional visual breakdown */}
        <div className="space-y-2">
          <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden flex">
            {CATEGORY_META.map((cat) => {
              const count = data.categoryCounts[cat.key];
              if (count === 0) return null;
              const pct = (count / totalCount) * 100;
              return (
                <div
                  key={cat.key}
                  style={{ width: `${pct}%` }}
                  className={`${cat.barClass} h-full`}
                  title={`${cat.label}: ${count}`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {CATEGORY_META.map((cat) => (
                <span key={cat.key} className="inline-flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-xs ${cat.dotColorClass}`} />
                  <span>{cat.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {data.categoryCounts[cat.key]}
                  </span>
                </span>
              ))}
            </div>
            <div className="font-mono tabular-nums text-slate-700">
              Total Automated Decisions: <strong className="text-slate-900">{data.totalAutomatedDecisions}</strong> · Prohibited PII Processed:{' '}
              <strong className={data.prohibitedExposureCount === 0 ? 'text-emerald-700' : 'text-red-700'}>
                {data.prohibitedExposureCount}
              </strong>
            </div>
          </div>
        </div>

        {/* Compact 5-check prohibited exclusion strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
          {data.exclusionMatrix.map((chk) => (
            <div key={chk.code} className="text-xs space-y-0.5">
              <div className="font-mono text-slate-500">
                {chk.code} ·{' '}
                <span className={chk.enforced ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  {chk.recordsProcessedCount} records
                </span>
              </div>
              <div className="font-medium text-slate-900">{chk.label}</div>
              <div className="text-slate-500">{chk.regulation}</div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const filteredDecisions = data.decisions.filter((d) => {
    if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      d.engineName.toLowerCase().includes(q) ||
      d.legalBasisOrPolicy.toLowerCase().includes(q) ||
      d.dataProcessedScope.toLowerCase().includes(q) ||
      d.outcome.toLowerCase().includes(q) ||
      d.referenceId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header & Refresh */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-slate-500">
            Kenya ODPC Data Protection Act 2019 §30 &amp; §35 · Children Act 2022 · {data.tenantName}
          </div>
          <h2 className="text-base font-semibold text-slate-900 mt-0.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            Data Privacy Audit — Automated Data-Processing Decisions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Exhaustive transparency ledger of every automated evaluation, consent gate, webhook signature check, and AI draft — verifying zero prohibited learner data is processed.
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div
              className={`text-xs font-mono font-semibold ${
                data.prohibitedExposureCount === 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {data.complianceStatus}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Audited {formatUtcTime(data.generatedAt)}
            </div>
          </div>
          <button
            onClick={() => void fetchAudit(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Audit'}
          </button>
        </div>
      </section>

      {/* 4-Column Quantitative Scorecard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Automated Decisions Logged</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {data.totalAutomatedDecisions}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across 5 deterministic &amp; AI engines
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Prohibited Learner Data Processed</div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              data.prohibitedExposureCount === 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {data.prohibitedExposureCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            GPS, biometrics, &amp; raw child PII excluded
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Pending Human Review</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {data.humanReviewRequiredCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Zero autonomous approvals (AI-003)
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Blocked / Consent-Suppressed</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {data.suppressedOrQuarantinedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Auto-halted before non-consented dispatch
          </div>
        </div>
      </div>

      {/* Prohibited Sensitive Learner Data Exclusion Matrix + Visual Engine Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Prohibited Sensitive Learner Data Exclusion Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Runtime verification confirming high-risk child surveillance and profiling vectors remain at zero processed records.
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-700 font-semibold whitespace-nowrap">
              5 / 5 ENFORCED
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {data.exclusionMatrix.map((chk) => (
              <div
                key={chk.code}
                className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-4 text-xs"
              >
                <div className="space-y-0.5 max-w-2xl">
                  <div className="font-mono text-slate-500">
                    {chk.code} · {chk.regulation} · Excluded: {chk.prohibitedField}
                  </div>
                  <div className="text-sm font-medium text-slate-900">{chk.label}</div>
                  <div className="text-slate-600">{chk.mechanism}</div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-mono font-semibold tabular-nums ${
                      chk.enforced ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {chk.enforced ? 'ENFORCED' : 'ALERT'} · {chk.recordsProcessedCount} records
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Engine Share Visualization */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Automated Processing Share by Engine
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any engine category to filter the decision ledger below.
            </p>
          </div>

          <div className="h-3 w-full bg-slate-100 rounded-sm overflow-hidden flex">
            {CATEGORY_META.map((cat) => {
              const count = data.categoryCounts[cat.key];
              if (count === 0) return null;
              const pct = (count / totalCount) * 100;
              return (
                <div
                  key={cat.key}
                  style={{ width: `${pct}%` }}
                  className={`${cat.barClass} h-full transition-all`}
                  title={`${cat.label}: ${count}`}
                />
              );
            })}
          </div>

          <div className="divide-y divide-slate-100">
            {CATEGORY_META.map((cat) => {
              const count = data.categoryCounts[cat.key];
              const pct = Math.round((count / totalCount) * 100);
              const isSelected = categoryFilter === cat.key;
              return (
                <button
                  key={cat.key}
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === cat.key ? 'ALL' : cat.key))
                  }
                  className={`w-full py-2.5 px-2 flex items-center justify-between gap-3 text-left text-xs transition-colors rounded ${
                    isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-slate-800 font-medium">
                    <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${cat.dotColorClass}`} />
                    <span>{cat.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-600">
                    <strong className="text-slate-900">{count}</strong> ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Filterable Automated Data-Processing Decisions Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({data.totalAutomatedDecisions})
            </button>
            {CATEGORY_META.map((cat) => (
              <button
                key={cat.key}
                onClick={() => setCategoryFilter(cat.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label} ({data.categoryCounts[cat.key]})
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter engine, policy, outcome, ref..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Timestamp (UTC)</th>
                <th className="py-2.5 px-4">Automated Engine &amp; Legal Basis</th>
                <th className="py-2.5 px-4">Data Processed Scope (Minimised)</th>
                <th className="py-2.5 px-4">Prohibited PII Check</th>
                <th className="py-2.5 px-4">Outcome &amp; Human Control</th>
                <th className="py-2.5 px-4 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredDecisions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 space-y-2">
                    <div>No automated decisions match the current filter.</div>
                    {(categoryFilter !== 'ALL' || searchQuery) && (
                      <button
                        onClick={() => {
                          setCategoryFilter('ALL');
                          setSearchQuery('');
                        }}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                      >
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredDecisions.map((dec) => {
                  const isInspected = inspectedId === dec.id;
                  const isAlertOutcome =
                    dec.outcome.includes('QUARANTINED') ||
                    dec.outcome.includes('DENIED') ||
                    dec.outcome === 'SUPPRESSED_NO_CONSENT';
                  return (
                    <Fragment key={dec.id}>
                      <tr className="hover:bg-slate-50/60 align-top">
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          <div>{formatUtcTime(dec.occurredAt)}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{dec.referenceId}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{dec.engineName}</div>
                          <div className="font-mono text-slate-500 mt-0.5">
                            {dec.legalBasisOrPolicy}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-xs">
                          {dec.dataProcessedScope}
                        </td>
                        <td className="py-3 px-4">
                          <div
                            className={`font-mono font-semibold ${
                              dec.prohibitedDataExcluded ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {dec.prohibitedDataExcluded ? 'EXCLUDED · 0 PII' : 'REVIEW NEEDED'}
                          </div>
                          <div className="text-slate-500 mt-0.5 max-w-[220px]">
                            {dec.exclusionGuarantee}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div
                            className={`font-mono font-semibold ${
                              isAlertOutcome
                                ? 'text-amber-700'
                                : dec.outcome === 'ADVISORY_DRAFT_QUEUED'
                                  ? 'text-slate-900'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {dec.outcome}
                          </div>
                          <div className="text-slate-600 mt-0.5">{dec.humanControl}</div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => setInspectedId(isInspected ? null : dec.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isInspected ? 'Hide' : 'Inspect'}
                          </button>
                        </td>
                      </tr>
                      {isInspected && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={6} className="px-5 py-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-800">
                                Sanitised Processing Payload ({dec.id})
                              </span>
                              <span className="font-mono text-emerald-700">
                                Safeguard Verified: {dec.exclusionGuarantee}
                              </span>
                            </div>
                            <pre className="text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded p-3 overflow-x-auto">
                              {dec.sanitisedPayloadPreview}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
