import { useEffect, useState } from 'react';
import {
  Bot,
  FileText,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import { DataPrivacyAuditWidget } from './DataPrivacyAuditWidget';
import type {
  AiSuggestion,
  AuditEvent,
  AuthSession,
  DataPrivacyAuditSummary,
  GrcControl,
  GrcRisk,
  RegulatoryGate,
} from '../types';

export type GrcTab = 'privacy' | 'ai' | 'audit' | 'grc' | 'prd';

interface GrcAuditAiProps {
  session: AuthSession;
  initialTab?: GrcTab;
  hideTabBar?: boolean;
  onOpenPrivacyAudit?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface GrcOverviewPayload {
  risks: GrcRisk[];
  controls: GrcControl[];
  regulatoryGates: RegulatoryGate[];
  auditEvents: AuditEvent[];
  dataPrivacyAudit?: DataPrivacyAuditSummary;
}

export function GrcAuditAiView({
  session,
  initialTab = 'ai',
  hideTabBar = false,
  onOpenPrivacyAudit,
  onNotify,
}: GrcAuditAiProps) {
  const [tab, setTab] = useState<GrcTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [grcData, setGrcData] = useState<GrcOverviewPayload | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [suggestions, setSuggestions] = useState<AiSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [useCase, setUseCase] = useState<AiSuggestion['useCase']>('DSFC_VARIANCE_EXPLANATION');
  const [auditSearch, setAuditSearch] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const [grcRes, aiRes, audRes] = await Promise.all([
        apiFetch<GrcOverviewPayload>('/api/v1/grc/overview').catch(() => null),
        apiFetch<{ items: AiSuggestion[] }>('/api/v1/ai/suggestions').catch(() => ({
          items: [],
        })),
        apiFetch<{ items: AuditEvent[] }>('/api/v1/audit-events').catch(() => ({
          items: [],
        })),
      ]);
      setGrcData(grcRes);
      setSuggestions(aiRes.items);
      setAuditEvents(audRes.items.length > 0 ? audRes.items : grcRes?.auditEvents ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  async function handleGenerateAdvisory() {
    setAiLoading(true);
    setAiError(null);
    try {
      const created = await apiFetch<AiSuggestion>('/api/v1/ai/suggestions', {
        method: 'POST',
        body: JSON.stringify({ useCase }),
      });
      onNotify(`Generated advisory draft ${created.id} (requires human review).`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to generate AI advisory.';
      setAiError(msg);
      onNotify(msg, 'error');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleReviewSuggestion(
    id: string,
    decision: 'ACCEPTED' | 'REJECTED'
  ) {
    try {
      await apiFetch(`/api/v1/ai/suggestions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reviewNote: `${decision} after independent verification by ${session.user.fullName}.`,
        }),
      });
      onNotify(`AI advisory ${decision.toLowerCase()} and logged to audit trail.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Review denied.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const filteredAudit = auditEvents.filter((a) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.action.toLowerCase().includes(q) ||
      a.entityType.toLowerCase().includes(q) ||
      a.actorRole.toLowerCase().includes(q) ||
      a.summary.toLowerCase().includes(q) ||
      a.correlationId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {!hideTabBar && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'privacy', label: 'Data Privacy Audit' },
                { id: 'ai', label: 'Governed AI Advisory' },
                { id: 'audit', label: 'Append-Only Audit Trail' },
                { id: 'grc', label: 'GRC & Kenyan Legal Gates' },
                { id: 'prd', label: 'Architecture PRD v1.0' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            AI-003 Guardrail: <span className="font-semibold text-slate-800">Advisory Only · Zero Autonomous Approvals</span>
          </div>
        </div>
      )}

      {/* TAB 0: DATA PRIVACY AUDIT */}
      {tab === 'privacy' && (
        <DataPrivacyAuditWidget
          session={session}
          initialData={grcData?.dataPrivacyAudit}
          onRefreshParent={loadAll}
        />
      )}

      {/* TAB 1: GOVERNED AI ADVISORY */}
      {tab === 'ai' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Request Minimised AI Advisory (§6.10, §13)
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Calls Gemini (<span className="font-mono">gemini-4-hydrogen</span>) with strictly PII-redacted tenant aggregates. Outputs require human review and can never approve payments, refunds, or learner status.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Permitted Advisory Scope (AI-001 / AI-002)
              </label>
              <select
                value={useCase}
                onChange={(e) => setUseCase(e.target.value as AiSuggestion['useCase'])}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="DSFC_VARIANCE_EXPLANATION">
                  DSFC Variance &amp; Suspense Explanation
                </option>
                <option value="SOC_INCIDENT_TRIAGE">
                  SOC Incident Triage Summary
                </option>
                <option value="MANAGEMENT_COMMENTARY">
                  Draft Operational Management Commentary
                </option>
              </select>
            </div>
            <button
              onClick={handleGenerateAdvisory}
              disabled={aiLoading}
              className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
            >
              {aiLoading ? 'Generating PII-Minimised Advisory...' : 'Generate Advisory Draft'}
            </button>
            {aiError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-3">
                {aiError}
              </div>
            )}
          </section>

          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                AI Suggestion Ledger &amp; Human Review Queue (AI-004)
              </h3>
              <span className="text-xs font-mono text-slate-500">
                {suggestions.length} recorded
              </span>
            </div>
            <div className="divide-y divide-slate-200">
              {suggestions.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  No AI advisory drafts generated for this tenant yet.
                </div>
              ) : (
                suggestions.map((sug) => (
                  <div key={sug.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
                      <span>
                        {sug.useCase} · {sug.model} ({sug.promptVersion}) · Requested by {sug.requestedBy}
                      </span>
                      <span
                        className={
                          sug.status === 'ACCEPTED'
                            ? 'text-emerald-700 font-semibold'
                            : sug.status === 'REJECTED'
                              ? 'text-red-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                        }
                      >
                        {sug.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-900 leading-relaxed">
                      {sug.advisoryText}
                    </p>
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                      Uncertainty &amp; Guardrail: {sug.uncertaintyNote}
                    </div>
                    <div className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded px-3 py-2 overflow-x-auto">
                      PII-Redacted Input: {sug.minimisedPayloadPreview}
                    </div>
                    {sug.status === 'PENDING_HUMAN_REVIEW' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleReviewSuggestion(sug.id, 'ACCEPTED')}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                        >
                          Human Accept Advisory
                        </button>
                        <button
                          onClick={() => handleReviewSuggestion(sug.id, 'REJECTED')}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-600">
                        Reviewed by {sug.reviewerName} at {formatUtcTime(sug.reviewedAt)} — {sug.reviewNote}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: APPEND-ONLY AUDIT TRAIL */}
      {tab === 'audit' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Append-Only Security &amp; Financial Audit Trail (GRC-004 / Appendix A)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every privileged action, maker-checker denial, cross-tenant probe, and close sign-off with correlation IDs and before/after hashes.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter action, role, correlation ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Timestamp (UTC)</th>
                  <th className="py-2.5 px-4">Actor &amp; Role</th>
                  <th className="py-2.5 px-4">Action &amp; Summary</th>
                  <th className="py-2.5 px-4">Hashes (Before → After)</th>
                  <th className="py-2.5 px-4">Correlation ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No audit events available or access restricted to Principal / Finance Approver / DPO.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((evt) => (
                    <tr key={evt.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatUtcTime(evt.occurredAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-medium text-slate-800">{evt.actorRole}</div>
                        <div className="text-slate-500">{evt.sensitivityClass}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div
                          className={`font-mono font-semibold ${
                            evt.action.includes('DENIED') || evt.action.includes('QUARANTINED')
                              ? 'text-red-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {evt.action}
                        </div>
                        <div className="text-slate-600 mt-0.5">{evt.summary}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {evt.beforeHash} → {evt.afterHash}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {evt.correlationId}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: GRC RISKS, CONTROLS & KENYAN REGULATORY GATES */}
      {tab === 'grc' && (
        <div className="space-y-6">
          {!grcData ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
              GRC register is restricted to Principal, School Admin, Finance Approver, and DPO Reviewer roles.
            </div>
          ) : (
            <>
              <DataPrivacyAuditWidget
                session={session}
                initialData={grcData.dataPrivacyAudit}
                compact
                onOpenFull={() => {
                  if (onOpenPrivacyAudit) onOpenPrivacyAudit();
                  else setTab('privacy');
                }}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Risk Register (GRC-001)
                    </h3>
                    <Scale className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="divide-y divide-slate-100">
                    {grcData.risks.map((r) => (
                      <div key={r.id} className="p-4 space-y-1 text-xs">
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-semibold text-slate-900">
                            {r.code} · {r.domain}
                          </span>
                          <span
                            className={
                              r.overdue
                                ? 'text-red-700 font-semibold'
                                : 'text-emerald-700 font-semibold'
                            }
                          >
                            {r.overdue ? 'OVERDUE' : r.status}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">{r.title}</div>
                        <div className="text-slate-600">Treatment: {r.treatment}</div>
                        <div className="text-slate-500">
                          Owner: {r.owner} · Impact: {r.impact}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Controls &amp; Verification Evidence (GRC-002)
                    </h3>
                    <ShieldCheck className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="divide-y divide-slate-100">
                    {grcData.controls.map((c) => (
                      <div key={c.id} className="p-4 space-y-1 text-xs">
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-semibold text-slate-900">{c.code}</span>
                          <span className="text-emerald-700 font-semibold">
                            {c.lastTestResult}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">{c.objective}</div>
                        <div className="text-slate-500">
                          Owner: {c.owner} · Evidence: <span className="font-mono">{c.evidenceRef}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Kenyan Legal &amp; Regulatory Verification Gates (§17)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Design compliance register covering ODPC Data Protection Act 2019, Children Act 2022, CBK National Payment System Act, and KRA eTIMS.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {grcData.regulatoryGates.map((g) => (
                    <div
                      key={g.code}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold text-slate-900">
                          {g.code} · {g.authority}
                        </div>
                        <div className="text-sm font-medium text-slate-800">{g.title}</div>
                        <div className="text-slate-500">{g.requiredEvidence}</div>
                      </div>
                      <span
                        className={`font-mono font-semibold ${
                          g.status === 'VERIFIED_SYNTHETIC'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 4: ARCHITECTURE PRD V1.1 & V1.0 REFERENCE */}
      {tab === 'prd' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  SCHOOL-ARCH-PRD-001 (v1.2 Updated Baseline) · SCHOOL-TOR-001 · D-1–D-8
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  PRD v1.2, Terms of Reference &amp; P0 Security Alignment
                </h3>
                <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
                  Supersedes v1.0/v1.1 operational scope with the Product Owner-approved decision register (D-1–D-8), fail-closed OIDC/P0 authentication boundary, PostgreSQL FORCE RLS migrations (0001–0005), full Kenyan ERP parity modules (Timetable, Homework/LMS, Calendar &amp; Notices, Library, Hostel/Exeat, Pastoral Discipline, Clubs, Kenya Statutory Payroll, Bulk CSV &amp; Exit Clearance, D3 Attendance Heatmap), School Virtual Assistant, and the Data Privacy Audit widget.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-700 whitespace-nowrap">
                BASELINE ALIGNED · EXTERNAL GATES OPEN
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 text-xs">
              <div className="space-y-1">
                <div className="font-mono font-semibold text-slate-800">README.md &amp; Architecture</div>
                <div className="text-slate-600">
                  Documents React/Express workspace vs OIDC &amp; PostgreSQL RLS boundary (0001–0005), local demo auth (`ENABLE_DEMO_AUTH=true`), all 12 ERP modules, and CI gates.
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-mono font-semibold text-slate-800">docs/ToR.md (SCHOOL-TOR-001 v1.2)</div>
                <div className="text-slate-600">
                  Establishes institutional mandate, competitive Kenyan ERP gap benchmark, L0–L5 deliverables, RBAC segregation of duties, and ODPC/Children Act safeguards.
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-mono font-semibold text-slate-800">docs/PRD.md (PRD v1.2)</div>
                <div className="text-slate-600">
                  Captures FR-01–FR-09 across academic operations, campus life, statutory payroll, Virtual Assistant, Data Privacy Audit, and open validation gates.
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    SchoolOS Kenya — Integrated Architecture &amp; PRD v1.0 Baseline PDF (SCHOOL-ARCH-PRD-001)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Original v1.0 specification baseline archived for product, finance, safeguarding, and security reference.
                  </p>
                </div>
              </div>
              <a
                href="/assets/aistudio/SchoolOS_Kenya_Architecture_PRD_v1.0_d8208c8d.pdf"
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                Open Full PDF in New Tab
              </a>
            </div>
            <div className="h-[680px] bg-slate-100">
              <iframe
                title="SchoolOS Kenya Architecture PRD v1.0"
                src="/assets/aistudio/SchoolOS_Kenya_Architecture_PRD_v1.0_d8208c8d.pdf"
                className="w-full h-full border-0"
              />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
