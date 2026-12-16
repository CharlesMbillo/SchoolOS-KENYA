import { useEffect, useState } from 'react';
import { Banknote, Bus, Calculator, ShieldCheck, Users } from 'lucide-react';
import { ApiClientError, apiFetch, formatKes, formatUtcTime } from '../api/client';
import { StatutoryBreakdownModal } from './StatutoryBreakdownModal';
import type {
  AuthSession,
  LeaveRequest,
  PayrollRun,
  StaffRecord,
  TransportRoute,
  TripEvent,
} from '../types';

export type HrTransportTab = 'hr' | 'payroll' | 'transport';

interface HrTransportViewProps {
  session: AuthSession;
  initialTab?: HrTransportTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface HrOverviewPayload {
  staff: StaffRecord[];
  leaveRequests: LeaveRequest[];
}

interface TransportOverviewPayload {
  routes: TransportRoute[];
  tripEvents: TripEvent[];
}

interface PayrollOverviewPayload {
  runs: PayrollRun[];
  staff: StaffRecord[];
}

export function HrTransportView({
  session,
  initialTab = 'hr',
  onNotify,
}: HrTransportViewProps) {
  const [tab, setTab] = useState<HrTransportTab>(initialTab);
  const [hrData, setHrData] = useState<HrOverviewPayload | null>(null);
  const [hrError, setHrError] = useState<string | null>(null);
  const [payrollData, setPayrollData] = useState<PayrollOverviewPayload | null>(null);
  const [payrollError, setPayrollError] = useState<string | null>(null);
  const [transportData, setTransportData] = useState<TransportOverviewPayload | null>(null);
  const [transportError, setTransportError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [payrollMonthLabel, setPayrollMonthLabel] = useState('December 2026');
  const [breakdownTarget, setBreakdownTarget] = useState<{
    run: PayrollRun;
    staffId: string | null;
  } | null>(null);

  // Leave request form
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('ANNUAL');
  const [startDate, setStartDate] = useState('2026-12-09');
  const [endDate, setEndDate] = useState('2026-12-11');
  const [daysRequested, setDaysRequested] = useState('3');
  const [leaveReason, setLeaveReason] = useState('Term-end family travel with standby class cover');

  // Trip event form
  const [routeId, setRouteId] = useState('');
  const [eventType, setEventType] = useState<TripEvent['eventType']>('AFTERNOON_DROPOFF');
  const [learnerCount, setLearnerCount] = useState('28');
  const [tripNote, setTripNote] = useState('Afternoon departure verified by bus attendant.');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    setHrError(null);
    setPayrollError(null);
    setTransportError(null);
    try {
      const [hrRes, payRes, trnRes] = await Promise.all([
        apiFetch<HrOverviewPayload>('/api/v1/hr/overview').catch((err) => {
          setHrError(
            err instanceof ApiClientError
              ? `${err.apiError.code}: ${err.apiError.message}`
              : 'HR module restricted.'
          );
          return null;
        }),
        apiFetch<PayrollOverviewPayload>('/api/v1/hr/payroll').catch((err) => {
          setPayrollError(
            err instanceof ApiClientError
              ? `${err.apiError.code}: ${err.apiError.message}`
              : 'Payroll module restricted.'
          );
          return null;
        }),
        apiFetch<TransportOverviewPayload>('/api/v1/transport/overview').catch((err) => {
          setTransportError(
            err instanceof ApiClientError
              ? `${err.apiError.code}: ${err.apiError.message}`
              : 'Transport module restricted.'
          );
          return null;
        }),
      ]);
      setHrData(hrRes);
      setPayrollData(payRes);
      setTransportData(trnRes);
      if (trnRes && trnRes.routes.length > 0 && !routeId) {
        setRouteId(trnRes.routes[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<LeaveRequest>('/api/v1/hr/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          leaveType,
          startDate,
          endDate,
          daysRequested: Number(daysRequested),
          reason: leaveReason,
        }),
      });
      onNotify(
        `Submitted leave request (${created.daysRequested}d ${created.leaveType}). Independent HR approval required.`
      );
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to submit leave request.';
      onNotify(msg, 'error');
    }
  }

  async function handleDecideLeave(leaveId: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiFetch(`/api/v1/hr/leave-requests/${leaveId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      onNotify(`Leave request ${decision.toLowerCase()}.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Decision blocked.';
      onNotify(msg, 'error');
    }
  }

  async function handleRecordTrip(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<TripEvent>('/api/v1/transport/trip-events', {
        method: 'POST',
        body: JSON.stringify({
          routeId,
          eventType,
          learnerCount: Number(learnerCount),
          note: tripNote,
        }),
      });
      onNotify(
        `Recorded ${created.eventType} for ${created.routeName} (${created.learnerCount} learners).`
      );
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Trip event rejected.';
      onNotify(msg, 'error');
    }
  }

  async function handlePreparePayroll(e: React.FormEvent) {
    e.preventDefault();
    try {
      const run = await apiFetch<PayrollRun>('/api/v1/hr/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({ monthLabel: payrollMonthLabel }),
      });
      onNotify(
        `Prepared ${run.monthLabel} payroll draft (${run.staffCount} payslips · Net ${formatKes(run.totalNetKes)}). Independent approval required.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Payroll draft failed.',
        'error'
      );
    }
  }

  async function handleApprovePayroll(runId: string) {
    try {
      const updated = await apiFetch<PayrollRun>(`/api/v1/hr/payroll/runs/${runId}/approve`, {
        method: 'POST',
      });
      onNotify(`Approved payroll run ${updated.monthLabel} (${formatKes(updated.totalNetKes)}).`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Approval blocked.',
        'error'
      );
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'hr', label: 'Staff HR & Leave Approvals' },
              { id: 'payroll', label: 'Kenya Statutory Payroll' },
              { id: 'transport', label: 'Transport Routes & Trip Events' },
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
          {tab === 'hr'
            ? 'HR-002 Guardrail: Self-approval of leave requests is blocked'
            : tab === 'payroll'
              ? 'PAYE, NSSF, SHIF (2.75%) & Affordable Housing Levy (1.5%) · Dual-control sign-off'
              : 'TRN-005 Guardrail: Supervised boarding/dropoff checkpoints · Zero continuous child GPS'}
        </div>
      </div>

      {/* TAB 1: HR & LEAVE */}
      {tab === 'hr' && (
        <div className="space-y-6">
          {hrError || !hrData ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
              {hrError || 'HR & staff leave records are restricted for this persona.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Staff Roster &amp; Contract Directory (HR-001)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Tenant-isolated personnel records with annual leave entitlements.
                      </p>
                    </div>
                    <Users className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4">Department</th>
                          <th className="py-2.5 px-4">Contract</th>
                          <th className="py-2.5 px-4 text-right">Leave Balance</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {hrData.staff.map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4">
                              <div className="font-medium text-sm text-slate-900">
                                {st.fullName}
                              </div>
                              <div className="font-mono text-slate-500">
                                {st.staffNo} · {st.designation}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-700">{st.department}</td>
                            <td className="py-3 px-4 font-mono text-slate-600">
                              {st.contractType}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {st.leaveBalanceDays} days
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                              {st.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Leave Requests &amp; Independent Approvals (HR-002)
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {hrData.leaveRequests.map((lv) => (
                      <div key={lv.id} className="p-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-sm font-semibold text-slate-900">
                              {lv.staffName}
                            </span>{' '}
                            <span className="font-mono text-slate-500">
                              · {lv.leaveType} ({lv.daysRequested} days)
                            </span>
                          </div>
                          <span
                            className={`font-mono font-semibold ${
                              lv.status === 'APPROVED'
                                ? 'text-emerald-700'
                                : lv.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {lv.status}
                          </span>
                        </div>
                        <div className="text-slate-600">{lv.reason}</div>
                        <div className="font-mono text-slate-500">
                          Dates: {lv.startDate} to {lv.endDate}
                        </div>
                        {lv.status === 'PENDING' ? (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => handleDecideLeave(lv.id, 'APPROVED')}
                              className="px-3 py-1.5 bg-slate-900 text-white rounded hover:bg-slate-800 font-medium"
                            >
                              Approve Leave
                            </button>
                            <button
                              onClick={() => handleDecideLeave(lv.id, 'REJECTED')}
                              className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 font-medium"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          lv.approverName && (
                            <div className="text-emerald-700">
                              Decided by {lv.approverName} ({formatUtcTime(lv.decidedAt)})
                            </div>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Request Staff Leave
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates a pending leave workflow. Independent reviewer required (Principal or School Admin).
                  </p>
                </div>
                <form onSubmit={handleSubmitLeave} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Leave Type
                    </label>
                    <select
                      value={leaveType}
                      onChange={(e) =>
                        setLeaveType(e.target.value as LeaveRequest['leaveType'])
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="ANNUAL">ANNUAL</option>
                      <option value="SICK">SICK</option>
                      <option value="COMPASSIONATE">COMPASSIONATE</option>
                      <option value="STUDY">STUDY</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Days Requested
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={daysRequested}
                      onChange={(e) => setDaysRequested(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Handover &amp; Reason
                    </label>
                    <textarea
                      rows={3}
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                  >
                    Submit Leave Request
                  </button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KENYA STATUTORY PAYROLL */}
      {tab === 'payroll' && (
        <div className="space-y-6">
          {payrollError || !payrollData ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
              {payrollError || 'Statutory payroll is restricted to Bursar, Finance Approver, Principal, School Admin, and DPO Reviewer.'}
            </div>
          ) : (
            <>
              <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Banknote className="w-5 h-5 text-slate-700 shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Prepare Kenya Monthly Statutory Payroll Run
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Computes KRA PAYE bands (after KES 2,400 relief), NSSF Tier, SHIF (2.75%), and Affordable Housing Levy (1.5%). Preparer cannot approve own payroll run.
                    </p>
                  </div>
                </div>
                <form onSubmit={handlePreparePayroll} className="flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    required
                    value={payrollMonthLabel}
                    onChange={(e) => setPayrollMonthLabel(e.target.value)}
                    placeholder="e.g. December 2026"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                  >
                    Generate Draft Payroll
                  </button>
                </form>
              </section>

              {payrollData.runs.map((run) => (
                <section key={run.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{run.monthLabel}</h4>
                        <span
                          className={`text-xs font-mono font-semibold ${
                            run.status === 'APPROVED_PAID' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {run.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        Prepared by {run.preparedByName} · Gross {formatKes(run.totalGrossKes)} · Deductions {formatKes(run.totalDeductionsKes)} · Net {formatKes(run.totalNetKes)}
                      </div>
                      {run.approvedByName && (
                        <div className="text-xs text-emerald-700 font-mono mt-0.5">
                          Approved for disbursement by {run.approvedByName} ({formatUtcTime(run.approvedAt)})
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setBreakdownTarget({ run, staffId: null })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        <span>Statutory Breakdown</span>
                      </button>
                      {run.status === 'DRAFT' && (
                        <button
                          onClick={() => handleApprovePayroll(run.id)}
                          className="px-3.5 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Approve &amp; Disburse Payroll
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4 text-right">Basic + Allow</th>
                          <th className="py-2.5 px-4 text-right">Gross Pay</th>
                          <th className="py-2.5 px-4 text-right">NSSF</th>
                          <th className="py-2.5 px-4 text-right">SHIF (2.75%)</th>
                          <th className="py-2.5 px-4 text-right">AHL (1.5%)</th>
                          <th className="py-2.5 px-4 text-right">PAYE</th>
                          <th className="py-2.5 px-4 text-right">Net Pay</th>
                          <th className="py-2.5 px-4 text-right">Breakdown</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {run.payslips.map((ps) => (
                          <tr key={ps.staffId} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-slate-900">{ps.fullName}</div>
                              <div className="font-mono text-slate-500">
                                {ps.staffNo} · {ps.designation}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatKes(ps.basicSalaryKes)} + {formatKes(ps.allowancesKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                              {formatKes(ps.grossPayKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatKes(ps.nssfKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatKes(ps.shifKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatKes(ps.housingLevyKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                              {formatKes(ps.payeKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                              {formatKes(ps.netPayKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setBreakdownTarget({ run, staffId: ps.staffId })}
                                className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-100 whitespace-nowrap"
                              >
                                View Bands
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      )}

      {/* TAB 3: TRANSPORT */}
      {tab === 'transport' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">
                Child-Safe Transport Architecture (TRN-001, TRN-005):
              </span>{' '}
              Tracks licensed vehicle capacity, NTSA inspection dates, and supervised boarding/dropoff headcounts without continuous child GPS tracking.
            </div>
          </div>

          {transportError || !transportData ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
              {transportError || 'Transport routes are unavailable for this persona.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Active School Bus Fleet &amp; Route Capacity
                    </h3>
                    <Bus className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="py-2.5 px-4">Route &amp; Code</th>
                          <th className="py-2.5 px-4">Vehicle &amp; Driver</th>
                          <th className="py-2.5 px-4 text-right">Assigned / Capacity</th>
                          <th className="py-2.5 px-4">NTSA Inspection</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {transportData.routes.map((rt) => (
                          <tr key={rt.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4">
                              <div className="font-medium text-sm text-slate-900">
                                {rt.name}
                              </div>
                              <div className="font-mono text-slate-500">{rt.routeCode}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-mono text-slate-900">{rt.vehicleReg}</div>
                              <div className="text-slate-500">{rt.driverName}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {rt.assignedLearners} / {rt.capacity}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600">
                              {rt.inspectionExpiry}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                              {rt.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Supervised Trip Checkpoint Events
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {transportData.tripEvents.map((ev) => (
                      <div key={ev.id} className="p-4 flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div>
                          <div className="font-mono font-semibold text-slate-900">
                            {ev.routeName} · {ev.eventType}
                          </div>
                          <div className="text-slate-600 mt-0.5">{ev.note}</div>
                          <div className="text-slate-500 mt-0.5">
                            Supervisor: {ev.supervisorName}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-semibold text-slate-900">
                            {ev.learnerCount} learners
                          </div>
                          <div className="text-slate-500">
                            {formatUtcTime(ev.recordedAt)}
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
                    Record Supervised Trip Checkpoint
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enforces licensed vehicle seat capacity ceiling (TRN-001).
                  </p>
                </div>
                <form onSubmit={handleRecordTrip} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Route
                    </label>
                    <select
                      value={routeId}
                      onChange={(e) => setRouteId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {transportData.routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.routeCode} — {r.name} (Cap {r.capacity})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Checkpoint Event
                    </label>
                    <select
                      value={eventType}
                      onChange={(e) =>
                        setEventType(e.target.value as TripEvent['eventType'])
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                    >
                      <option value="MORNING_BOARDING">MORNING_BOARDING</option>
                      <option value="SCHOOL_ARRIVAL">SCHOOL_ARRIVAL</option>
                      <option value="AFTERNOON_DROPOFF">AFTERNOON_DROPOFF</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Supervised Learner Headcount
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={learnerCount}
                      onChange={(e) => setLearnerCount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Supervisor Note
                    </label>
                    <textarea
                      rows={2}
                      value={tripNote}
                      onChange={(e) => setTripNote(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!routeId}
                    className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
                  >
                    Log Trip Checkpoint
                  </button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}

      {breakdownTarget && (
        <StatutoryBreakdownModal
          run={breakdownTarget.run}
          initialStaffId={breakdownTarget.staffId}
          onClose={() => setBreakdownTarget(null)}
        />
      )}
    </div>
  );
}
