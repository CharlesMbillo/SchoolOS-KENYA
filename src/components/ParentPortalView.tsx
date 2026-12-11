import { useEffect, useState } from 'react';
import {
  BedDouble,
  BookOpen,
  Bus,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Megaphone,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import {
  ApiClientError,
  apiFetch,
  formatKes,
  formatUtcTime,
} from '../api/client';
import type { AuthSession, ParentPortalPayload } from '../types';

interface ParentPortalViewProps {
  session: AuthSession;
  scrollSection?: { id: string; seq: number } | null;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function ParentPortalView({ session, scrollSection, onNotify }: ParentPortalViewProps) {
  const [data, setData] = useState<ParentPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [servicePointId, setServicePointId] = useState('');
  const [ticketNote, setTicketNote] = useState('Fee statement & Term 3 progress review');
  const [booking, setBooking] = useState(false);

  async function loadPortal() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ParentPortalPayload>('/api/v1/parent/portal');
      setData(res);
      if (!servicePointId && res.servicePoints.length > 0) {
        setServicePointId(res.servicePoints[0].id);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Unable to load Guardian Portal.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPortal();
  }, [session.user.id, session.tenant.id]);

  useEffect(() => {
    if (!scrollSection || loading) return;
    document
      .getElementById(scrollSection.id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scrollSection, loading]);

  async function handleBookServiceTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!servicePointId) return;
    setBooking(true);
    try {
      const created = await apiFetch<{ tokenNumber: string; servicePointName: string }>(
        '/api/v1/queues/tickets',
        {
          method: 'POST',
          body: JSON.stringify({
            servicePointId,
            priority: 'APPOINTMENT',
            priorityReason: 'Parent Portal Pre-Booked Appointment',
            staffInternalNote: ticketNote,
          }),
        }
      );
      onNotify(`Issued queue token ${created.tokenNumber} for ${created.servicePointName}.`);
      await loadPortal();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Ticket booking failed.';
      onNotify(msg, 'error');
    } finally {
      setBooking(false);
    }
  }

  async function handleTestUnlinkedChildBoundary() {
    try {
      await apiFetch('/api/v1/learners/lrn-a-002');
      onNotify('Unexpectedly allowed unlinked learner access.', 'error');
    } catch (err) {
      if (err instanceof ApiClientError) {
        onNotify(
          `Blocked as designed (${err.status} ${err.apiError.code}): ${err.apiError.message}`
        );
      } else {
        onNotify('Blocked unauthorised lookup.');
      }
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <div className="text-sm font-semibold text-slate-900">
          Parent &amp; Guardian Portal View
        </div>
        <div className="text-xs text-slate-600">
          Switch to the <span className="font-mono font-semibold">Wambui Kariuki (Verified Guardian)</span> persona via &ldquo;Switch Tenant / Persona&rdquo; to preview a guardian&rsquo;s child-scoped portal (restricted strictly to verified dependants under SEC-001 and Kenya ODPC).
        </div>
        {errorMsg && (
          <div className="text-xs font-mono text-red-700 bg-red-50 border border-red-200 rounded p-3">
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  const totalOutstanding = data.invoices.reduce(
    (acc, inv) => acc + Number(inv.balanceAmount || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Scope & ODPC Child Protection Banner */}
      <section className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 max-w-2xl">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Verified Guardian Scope ({data.guardianName}):
            </span>{' '}
            This portal exposes records strictly for verified dependant(s) (
            <span className="font-mono">{data.linkedLearnerIds.join(', ')}</span>). Any probe of another learner record is blocked server-side and audited.
          </div>
        </div>
        <button
          onClick={handleTestUnlinkedChildBoundary}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
          <span>Verify Child-Scope Boundary (lrn-a-002)</span>
        </button>
      </section>

      {/* Dependant Cards & Summary */}
      <div id="parent-summary" className="grid grid-cols-1 lg:grid-cols-3 gap-6 scroll-mt-4">
        {data.learners.map((lrn) => (
          <section
            key={lrn.id}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-2"
          >
            <div className="text-xs font-mono text-slate-500">
              {lrn.learnerNumber} · {lrn.className}
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              {lrn.firstName} {lrn.lastName}
            </h2>
            <div className="text-xs text-slate-600">
              Enrolment Status:{' '}
              <span className="font-mono font-semibold text-emerald-700">
                {lrn.enrolmentStatus}
              </span>{' '}
              · Effective {lrn.enrolmentEffectiveDate}
            </div>
          </section>
        ))}

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <div className="text-xs text-slate-500">Outstanding Fee Balance</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatKes(totalOutstanding)}
          </div>
          <div className="text-xs text-slate-500">
            Across {data.invoices.length} invoice(s) · {data.receipts.length} verified receipt(s)
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <div className="text-xs text-slate-500">CBE Competency Assessments</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {data.results.length}
          </div>
          <div className="text-xs text-slate-500">
            {data.attendanceHistory.length} recorded attendance event(s)
          </div>
        </section>
      </div>

      {/* Invoices & Receipts */}
      <div id="parent-finance" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-4">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Fee Invoices &amp; Voteheads
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live balance derived strictly from reconciled receipts and journals.
              </p>
            </div>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {data.invoices.map((inv) => (
              <div key={inv.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">
                    {inv.invoiceNo} · {inv.termLabel}
                  </span>
                  <span className="font-mono font-semibold text-amber-700">{inv.status}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-slate-600">
                  <div>Billed: {formatKes(inv.totalAmount)}</div>
                  <div>Paid: {formatKes(inv.allocatedAmount)}</div>
                  <div className="text-slate-900 font-semibold">
                    Balance: {formatKes(inv.balanceAmount)}
                  </div>
                </div>
                <div className="pt-1 space-y-1 text-slate-500">
                  {inv.voteheads.map((vh) => (
                    <div key={vh.votehead} className="flex justify-between font-mono tabular-nums">
                      <span>{vh.votehead}</span>
                      <span>
                        {formatKes(vh.allocated)} / {formatKes(vh.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Verified Payment Receipts
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Only cryptographic webhook-verified receipts appear here.
              </p>
            </div>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {data.receipts.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">No allocated receipts recorded yet.</div>
            ) : (
              data.receipts.map((rcpt) => (
                <div key={rcpt.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">
                      {rcpt.receiptNo} · {rcpt.providerCode}
                    </span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatKes(rcpt.amount)}
                    </span>
                  </div>
                  <div className="text-slate-500 font-mono">
                    {formatUtcTime(rcpt.receivedAt)} · Status: {rcpt.receiptStatus}
                  </div>
                  {rcpt.allocations.map((a) => (
                    <div key={a.id} className="text-slate-600 font-mono tabular-nums">
                      Allocated {formatKes(a.amount)} → {a.votehead} ({a.invoiceNo})
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Academics & Attendance */}
      <div id="parent-academics" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-4">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              CBE Assessment Results &amp; Competency Levels
            </h3>
            <FileSpreadsheet className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {data.results.map((res) => (
              <div key={res.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{res.assessmentTitle}</div>
                  <div className="text-slate-500">
                    {res.subjectName} · {res.termLabel}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-slate-900">
                    {res.score} / {res.maxScore} ({res.grade})
                  </div>
                  <div className="text-emerald-700">{res.cbcLevel}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Attendance &amp; Transport Noticeboard
            </h3>
            <ClipboardCheck className="w-4 h-4 text-slate-400" />
          </div>
          <div className="p-4 space-y-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-900">Recent Register Events</div>
              {data.attendanceHistory.length === 0 ? (
                <div className="text-slate-500">
                  No submitted register events today (missing register is never flagged as absence).
                </div>
              ) : (
                data.attendanceHistory.map((att) => (
                  <div key={att.id} className="flex justify-between font-mono text-slate-700">
                    <span>
                      {att.sessionDate} ({att.sessionCode}) · {att.className}
                    </span>
                    <span className="font-semibold text-emerald-700">{att.code}</span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Bus className="w-3.5 h-3.5 text-slate-500" />
                <span>Approved Transport Routes (Event Check-In Only)</span>
              </div>
              {data.transportRoutes.map((rt) => (
                <div key={rt.id} className="font-mono text-slate-600">
                  {rt.routeCode} · {rt.name} ({rt.vehicleReg})
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Homework, Timetable, Notice Board & Welfare */}
      <div id="parent-homework" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-4">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Homework &amp; Study Assignments
            </h3>
            <BookOpen className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {(data.homework ?? []).length === 0 ? (
              <div className="p-5 text-slate-500">No homework posted for dependant&apos;s class.</div>
            ) : (
              (data.homework ?? []).map((hw) => (
                <div key={hw.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between font-mono text-slate-500">
                    <span>
                      {hw.className} · {hw.subjectCode} ({hw.subjectName})
                    </span>
                    <span className="font-semibold text-slate-900">Due {hw.dueDate}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{hw.title}</div>
                  <div className="text-slate-600">{hw.instructions}</div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Weekly Class Timetable
            </h3>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {(data.timetable ?? []).length === 0 ? (
              <div className="p-5 text-slate-500">Timetable schedule pending publication.</div>
            ) : (
              (data.timetable ?? []).map((slot) => (
                <div key={slot.id} className="px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {slot.subjectName} ({slot.subjectCode})
                    </div>
                    <div className="text-slate-500">
                      {slot.teacherName} · {slot.room}
                    </div>
                  </div>
                  <div className="font-mono text-right text-slate-700">
                    <div>{slot.dayOfWeek}</div>
                    <div>{slot.periodSlot}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Notices, Calendar, Library, Boarding & Co-Curricular */}
      <div id="parent-notices" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-4">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Notice Board &amp; Term Calendar
            </h3>
            <Megaphone className="w-4 h-4 text-slate-400" />
          </div>
          <div className="p-4 space-y-4 text-xs">
            <div className="space-y-2.5">
              {(data.notices ?? []).map((n) => (
                <div key={n.id} className="p-3 border border-slate-200 rounded-md space-y-1">
                  <div className="flex justify-between font-mono text-[11px] text-slate-500">
                    <span>{n.priority}</span>
                    <span>{formatUtcTime(n.postedAt)}</span>
                  </div>
                  <div className="font-semibold text-slate-900">{n.title}</div>
                  <div className="text-slate-600">{n.body}</div>
                </div>
              ))}
            </div>
            {(data.calendarEvents ?? []).length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                  <span>Upcoming Term Dates</span>
                </div>
                {(data.calendarEvents ?? []).map((ev) => (
                  <div key={ev.id} className="flex justify-between font-mono text-slate-600">
                    <span>{ev.title}</span>
                    <span>{ev.startDate}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Library Loans, Boarding &amp; Co-Curricular Welfare
            </h3>
            <BedDouble className="w-4 h-4 text-slate-400" />
          </div>
          <div className="p-4 space-y-3 text-xs">
            <div>
              <div className="font-semibold text-slate-900 mb-1">Hostel &amp; Exeat Status</div>
              {(data.boarding ?? []).length === 0 ? (
                <div className="text-slate-500">Day scholar / No hostel bed assigned.</div>
              ) : (
                (data.boarding ?? []).map((b) => (
                  <div key={b.id} className="font-mono text-slate-700">
                    {b.dormitoryName} ({b.bedNumber}) · <span className="font-semibold">{b.boardingStatus}</span>
                  </div>
                ))
              )}
            </div>
            <div className="pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-900 mb-1">Library Book Circulation</div>
              {(data.bookLoans ?? []).length === 0 ? (
                <div className="text-slate-500">No active library book loans.</div>
              ) : (
                (data.bookLoans ?? []).map((l) => (
                  <div key={l.id} className="flex justify-between font-mono text-slate-700">
                    <span>{l.bookTitle}</span>
                    <span>{l.status} (Due {l.dueDate})</span>
                  </div>
                ))
              )}
            </div>
            <div className="pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-900 mb-1">Co-Curricular Clubs &amp; Conduct</div>
              {(data.clubs ?? []).length === 0 ? (
                <div className="text-slate-500">No active club memberships recorded.</div>
              ) : (
                (data.clubs ?? []).map((c) => (
                  <div key={c.id} className="text-slate-700 font-mono">
                    {c.name} ({c.category}) · {c.meetingSchedule}
                  </div>
                ))
              )}
              {(data.disciplineRecords ?? []).map((d) => (
                <div key={d.id} className="mt-1.5 text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                  Pastoral Note ({d.incidentDate}): {d.description} — {d.status}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Pre-book SmartSchool Service Desk Queue Ticket */}
      <section id="parent-appointments" className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-4">
        <form onSubmit={handleBookServiceTicket} className="space-y-3">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Pre-Book SmartSchool Campus Service Appointment
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Receive an anonymised queue token before arriving at the Bursar or Admissions desk.
          </p>
          <select
            value={servicePointId}
            onChange={(e) => setServicePointId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            {data.servicePoints.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name} ({sp.campusName})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={ticketNote}
            onChange={(e) => setTicketNote(e.target.value)}
            placeholder="Reason for visit (kept private off public screens)"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            disabled={booking}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
          >
            {booking ? 'Issuing Token...' : 'Book Campus Queue Token'}
          </button>
        </form>

        <div className="space-y-2 text-xs">
          <div className="font-semibold text-slate-900">Active Campus Queue Screen</div>
          <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
            {data.queueTickets.map((qt) => (
              <div key={qt.id} className="px-3.5 py-2.5 flex items-center justify-between font-mono">
                <span>
                  <strong className="text-slate-900">{qt.tokenNumber}</strong> ·{' '}
                  {qt.servicePointName}
                </span>
                <span className="text-emerald-700">{qt.state}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
