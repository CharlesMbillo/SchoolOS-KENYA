import { useEffect, useState } from 'react';
import { Eye, EyeOff, Ticket } from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type {
  AuthSession,
  PublicQueueEntry,
  QueueTicket,
  ServicePoint,
} from '../types';

interface SmartSchoolQueueProps {
  session: AuthSession;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface QueuePayload {
  servicePoints: ServicePoint[];
  tickets: QueueTicket[];
  publicDisplay: PublicQueueEntry[];
}

export function SmartSchoolQueueView({ session, onNotify }: SmartSchoolQueueProps) {
  const [data, setData] = useState<QueuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publicMode, setPublicMode] = useState(false);

  const [selectedServicePoint, setSelectedServicePoint] = useState('');
  const [priority, setPriority] = useState<QueueTicket['priority']>('STANDARD');
  const [staffNote, setStaffNote] = useState('');

  async function loadQueue() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<QueuePayload>('/api/v1/queues/tickets');
      setData(res);
      if (!selectedServicePoint && res.servicePoints.length > 0) {
        setSelectedServicePoint(res.servicePoints[0].id);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Failed to load queue tickets.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, [session.user.id, session.tenant.id]);

  async function handleIssueToken(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<QueueTicket>('/api/v1/queues/tickets', {
        method: 'POST',
        body: JSON.stringify({
          servicePointId: selectedServicePoint,
          priority,
          priorityReason:
            priority === 'ACCESSIBILITY_PRIORITY'
              ? 'Accessibility priority counter'
              : priority === 'APPOINTMENT'
                ? 'Booked parent appointment'
                : undefined,
          staffInternalNote: staffNote,
        }),
      });
      setStaffNote('');
      onNotify(`Issued non-identifying queue token ${created.tokenNumber}.`);
      await loadQueue();
    } catch (err) {
      const msg = err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to issue token.';
      onNotify(msg, 'error');
    }
  }

  async function handleTransition(ticketId: string, nextState: QueueTicket['state']) {
    try {
      await apiFetch(`/api/v1/queues/tickets/${ticketId}/events`, {
        method: 'POST',
        body: JSON.stringify({ nextState }),
      });
      onNotify(`Ticket updated to ${nextState}.`);
      await loadQueue();
    } catch (err) {
      const msg = err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Transition rejected.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg || 'Queue module restricted for this role.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            SmartSchool Service-Point Queue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Privacy-safe queue tokens (QUE-002 / TEST-018): Public lobby view shows token numbers and service desks only — never learner names, fee balances, or phone numbers.
          </p>
        </div>
        <button
          onClick={() => setPublicMode((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 rounded-md text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {publicMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {publicMode ? 'Return to Staff Console' : 'Preview Public Lobby Display'}
        </button>
      </div>

      {publicMode ? (
        <section className="bg-slate-900 text-white rounded-lg p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs text-slate-400">Public Reception Display · {session.tenant.name}</div>
              <h3 className="text-xl font-semibold mt-1">Now Serving &amp; Waiting Tokens</h3>
            </div>
            <div className="text-xs font-mono text-emerald-400">
              PRIVACY FILTER ACTIVE · NO NAMES OR BALANCES
            </div>
          </div>
          {data.publicDisplay.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-sm">
              No active queue tokens right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.publicDisplay.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-slate-800/80 border border-slate-700 rounded-lg p-5 space-y-2"
                >
                  <div className="text-xs font-mono text-slate-400">{entry.servicePointName}</div>
                  <div className="text-3xl font-bold font-mono tabular-nums tracking-tight text-white">
                    {entry.tokenNumber}
                  </div>
                  <div className="text-xs font-semibold text-emerald-400">
                    {entry.state}
                    {entry.calledAt ? ` · Called ${formatUtcTime(entry.calledAt)}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Active &amp; Recent Queue Tickets (Authenticated Staff View)
              </h3>
              <Ticket className="w-4 h-4 text-slate-400" />
            </div>
            <div className="divide-y divide-slate-100">
              {data.tickets.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No tickets issued today.</div>
              ) : (
                data.tickets.map((t) => (
                  <div key={t.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                        <span className="text-sm font-bold text-slate-900">{t.tokenNumber}</span>
                        <span>·</span>
                        <span>{t.servicePointName}</span>
                        <span>·</span>
                        <span
                          className={
                            t.state === 'SERVING' || t.state === 'CALLED'
                              ? 'text-emerald-700 font-semibold'
                              : t.state === 'WAITING'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-600 font-semibold'
                          }
                        >
                          {t.state}
                        </span>
                        <span>·</span>
                        <span>{t.priority}</span>
                      </div>
                      <div className="text-xs text-slate-700">
                        Staff internal note: {t.staffInternalNote}
                      </div>
                      <div className="text-xs font-mono text-slate-400">
                        Issued {formatUtcTime(t.issuedAt)}
                        {t.disposition ? ` · Disposition: ${t.disposition}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {t.state === 'WAITING' && (
                        <button
                          onClick={() => handleTransition(t.id, 'CALLED')}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                        >
                          Call Token
                        </button>
                      )}
                      {t.state === 'CALLED' && (
                        <button
                          onClick={() => handleTransition(t.id, 'SERVING')}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                        >
                          Start Serving
                        </button>
                      )}
                      {t.state === 'SERVING' && (
                        <>
                          <button
                            onClick={() => handleTransition(t.id, 'COMPLETED')}
                            className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                          >
                            Complete
                          </button>
                          <button
                            onClick={() => handleTransition(t.id, 'TRANSFERRED')}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            Transfer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Issue Non-Identifying Token</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Assigns a privacy-safe token at campus reception or bursar counter.
              </p>
            </div>
            <form onSubmit={handleIssueToken} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Service Point
                </label>
                <select
                  value={selectedServicePoint}
                  onChange={(e) => setSelectedServicePoint(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {data.servicePoints.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.code} — {sp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Priority Tier
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as QueueTicket['priority'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="STANDARD">Standard Queue</option>
                  <option value="APPOINTMENT">Booked Appointment</option>
                  <option value="ACCESSIBILITY_PRIORITY">Accessibility Priority</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Staff-Only Internal Context (Never shown publicly)
                </label>
                <input
                  type="text"
                  value={staffNote}
                  onChange={(e) => setStaffNote(e.target.value)}
                  placeholder="e.g. Guardian querying Term 3 invoice"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 px-4 text-sm font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Issue Queue Token
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
