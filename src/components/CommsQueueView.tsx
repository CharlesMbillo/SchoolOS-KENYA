import { useEffect, useState } from 'react';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import { SmartSchoolQueueView } from './SmartSchoolQueueView';
import type {
  AuthSession,
  Learner,
  MessageDelivery,
  MessageTemplate,
} from '../types';

export type CommsQueueTab = 'comms' | 'queue';

interface CommsQueueViewProps {
  session: AuthSession;
  initialTab?: CommsQueueTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface CommsOverviewPayload {
  templates: MessageTemplate[];
  deliveries: MessageDelivery[];
  learners: Learner[];
}

export function CommsQueueView({
  session,
  initialTab = 'comms',
  onNotify,
}: CommsQueueViewProps) {
  const [tab, setTab] = useState<CommsQueueTab>(initialTab);
  const [commsData, setCommsData] = useState<CommsOverviewPayload | null>(null);
  const [commsError, setCommsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadComms() {
    setLoading(true);
    setCommsError(null);
    try {
      const res = await apiFetch<CommsOverviewPayload>('/api/v1/comms/overview');
      setCommsData(res);
      if (res.templates.length > 0 && !selectedTemplate) {
        setSelectedTemplate(res.templates[0].code);
      }
      if (res.learners.length > 0 && !selectedLearnerId) {
        setSelectedLearnerId(res.learners[0].id);
      }
    } catch (err) {
      setCommsError(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Guardian communications restricted.'
      );
      setCommsData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadComms();
  }, [session.user.id, session.tenant.id]);

  async function handleDispatch(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTemplate || !selectedLearnerId) return;
    setSending(true);
    try {
      const delivery = await apiFetch<MessageDelivery>('/api/v1/comms/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          templateCode: selectedTemplate,
          learnerId: selectedLearnerId,
        }),
      });
      if (delivery.status === 'SUPPRESSED_NO_CONSENT') {
        onNotify(
          `Message suppressed per COM-003: guardian purpose consent did not match ${delivery.purpose}.`,
          'error'
        );
      } else {
        onNotify(`Dispatched ${delivery.templateCode} cleanly (${delivery.recipientMasked}).`);
      }
      await loadComms();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Dispatch failed.';
      onNotify(msg, 'error');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'comms', label: 'Guardian Communications' },
              { id: 'queue', label: 'SmartSchool Service Queue' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
          {tab === 'comms'
            ? 'COM-003 & COM-005: Versioned templates · Purpose consent enforcement · Masked phone logs'
            : 'QUE-003: Token state machine · Public board excludes PII & staff notes'}
        </div>
      </div>

      {tab === 'comms' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">
                Consent-Gated Guardian Messaging (ODPC Data Protection Act 2019 · COM-003):
              </span>{' '}
              Every outbound dispatch checks verified guardian authority and purpose-specific consent before delivery. Sensitive balances and child names remain masked in delivery logs (COM-005).
            </div>
          </div>

          {loading ? (
            <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ) : commsError || !commsData ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
              {commsError || 'Guardian communications are restricted for this persona.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Approved Versioned Templates (COM-001)
                    </h3>
                    <MessageSquare className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="divide-y divide-slate-100">
                    {commsData.templates.map((tpl) => (
                      <div key={tpl.id} className="p-4 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                          <span className="font-semibold text-slate-900">
                            {tpl.code} · v{tpl.version} · {tpl.channel}
                          </span>
                          <span className="text-slate-500">Purpose: {tpl.purpose}</span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">
                          {tpl.title}
                        </div>
                        <div className="text-slate-600 bg-slate-50 border border-slate-200 rounded px-3 py-2">
                          {tpl.bodyPreview}
                        </div>
                        <div className="text-slate-500">Approved by {tpl.approvedBy}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Masked Guardian Delivery Log (COM-005)
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {commsData.deliveries.map((del) => (
                      <div
                        key={del.id}
                        className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-mono text-slate-900 font-semibold">
                            {del.templateCode} · {del.channel} · {del.purpose}
                          </div>
                          <div className="text-slate-600">{del.recipientMasked}</div>
                          <div className="text-slate-500">{del.providerNote}</div>
                        </div>
                        <div className="text-right font-mono">
                          <div
                            className={`font-semibold ${
                              del.status === 'DELIVERED'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {del.status}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {formatUtcTime(del.dispatchedAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Consent-Verified Message Dispatch
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Test COM-003 consent suppression by picking a template whose purpose differs from a guardian’s registered consent scope.
                  </p>
                </div>
                <form onSubmit={handleDispatch} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Approved Template
                    </label>
                    <select
                      value={selectedTemplate}
                      onChange={(e) => setSelectedTemplate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                    >
                      {commsData.templates.map((t) => (
                        <option key={t.id} value={t.code}>
                          {t.code} ({t.purpose})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Target Learner Guardian
                    </label>
                    <select
                      value={selectedLearnerId}
                      onChange={(e) => setSelectedLearnerId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {commsData.learners.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.firstName} {l.lastName} — Guardian Consent:{' '}
                          {l.guardians[0]?.consentPurpose ?? 'None'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={sending || !selectedTemplate || !selectedLearnerId}
                    className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Verifying Consent...' : 'Dispatch Consent-Gated Message'}</span>
                  </button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}

      {tab === 'queue' && (
        <SmartSchoolQueueView session={session} onNotify={onNotify} />
      )}
    </div>
  );
}
