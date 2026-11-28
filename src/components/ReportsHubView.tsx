import { useEffect, useState } from 'react';
import { Download, FileBarChart2, ShieldCheck } from 'lucide-react';
import { ApiClientError, apiFetch, formatKes, formatUtcTime } from '../api/client';
import type { AuthSession, ReportsOverviewPayload } from '../types';

export type ReportTab =
  | 'overview'
  | 'students'
  | 'staff'
  | 'finance'
  | 'exams'
  | 'transport'
  | 'comms';

interface ReportsHubViewProps {
  session: AuthSession;
  initialTab?: ReportTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    return `"${s.replaceAll('"', '""')}"`;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ReportsHubView({
  session,
  initialTab = 'overview',
  onNotify,
}: ReportsHubViewProps) {
  const [tab, setTab] = useState<ReportTab>(initialTab);
  const [data, setData] = useState<ReportsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadReports() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ReportsOverviewPayload>('/api/v1/reports/overview');
      setData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Unable to load role-scoped reports.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReports();
  }, [session.user.id, session.tenant.id]);

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg || 'Reports unavailable.'}
      </div>
    );
  }

  function handleExportActiveCsv() {
    if (!data) return;
    if (tab === 'students' && data.students) {
      downloadCsv(
        'schoolos-students-report.csv',
        ['Learner No', 'First Name', 'Last Name', 'Gender', 'Class', 'Enrolment Status'],
        data.students.map((s) => [
          s.learnerNumber,
          s.firstName,
          s.lastName,
          s.gender,
          s.className,
          s.enrolmentStatus,
        ])
      );
      onNotify('Exported tenant-scoped student enrolment report CSV.');
      return;
    }
    if (tab === 'staff' && data.staff) {
      downloadCsv(
        'schoolos-staff-hr-report.csv',
        ['Staff No', 'Full Name', 'Department', 'Designation', 'Contract', 'Leave Balance Days'],
        data.staff.map((st) => [
          st.staffNo,
          st.fullName,
          st.department,
          st.designation,
          st.contractType,
          st.leaveBalanceDays,
        ])
      );
      onNotify('Exported Staff & HR report CSV.');
      return;
    }
    if (tab === 'finance' && data.receipts) {
      downloadCsv(
        'schoolos-finance-receipts-report.csv',
        ['Receipt No', 'Provider', 'Txn Ref', 'Amount (KES)', 'Allocation Status', 'Settlement'],
        data.receipts.map((r) => [
          r.receiptNo,
          r.providerCode,
          r.providerTransactionRef,
          r.amount,
          r.allocationStatus,
          r.settlementStatus,
        ])
      );
      onNotify('Exported Finance & DSFC receipts CSV.');
      return;
    }
    if (tab === 'exams' && data.results) {
      downloadCsv(
        'schoolos-examination-results.csv',
        ['Learner No', 'Learner Name', 'Score', 'Grade', 'CBC Level', 'Recorded By'],
        data.results.map((r) => [
          r.learnerNumber,
          r.learnerName,
          r.score,
          r.grade,
          r.cbcLevel,
          r.recordedBy,
        ])
      );
      onNotify('Exported Examination results CSV.');
      return;
    }
    if (tab === 'transport' && data.transportRoutes) {
      downloadCsv(
        'schoolos-transport-fleet.csv',
        ['Route Code', 'Route Name', 'Vehicle Reg', 'Driver', 'Assigned', 'Capacity'],
        data.transportRoutes.map((rt) => [
          rt.routeCode,
          rt.name,
          rt.vehicleReg,
          rt.driverName,
          rt.assignedLearners,
          rt.capacity,
        ])
      );
      onNotify('Exported Transport fleet CSV.');
      return;
    }
    if (tab === 'comms' && data.deliveries) {
      downloadCsv(
        'schoolos-guardian-comms-log.csv',
        ['Template', 'Channel', 'Purpose', 'Recipient (Masked)', 'Status', 'Timestamp'],
        data.deliveries.map((d) => [
          d.templateCode,
          d.channel,
          d.purpose,
          d.recipientMasked,
          d.status,
          d.dispatchedAt,
        ])
      );
      onNotify('Exported masked Guardian Communications log CSV.');
      return;
    }
    onNotify('Select a specific permitted report tab to export CSV.', 'error');
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'overview', label: 'Overview Hub' },
              { id: 'students', label: 'Students' },
              { id: 'staff', label: 'Staff & HR' },
              { id: 'finance', label: 'Finance & Fees' },
              { id: 'exams', label: 'Examination' },
              { id: 'transport', label: 'Transport' },
              { id: 'comms', label: 'Communication' },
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
        {tab !== 'overview' && (
          <button
            onClick={handleExportActiveCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* OVERVIEW HUB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">
                Role-Gated Reporting Hub ({session.user.roleLabel}):
              </span>{' '}
              Each operational report checks server-side permissions before releasing student, HR, or financial rows. Restricted modules appear locked below.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                {
                  id: 'students',
                  title: 'Students & Enrolment Report',
                  allowed: data.permissions.canLearners,
                  metric: data.students ? `${data.students.length} records` : 'Restricted',
                },
                {
                  id: 'staff',
                  title: 'Staff & Leave Balances',
                  allowed: data.permissions.canHr,
                  metric: data.staff ? `${data.staff.length} staff` : 'Restricted',
                },
                {
                  id: 'finance',
                  title: 'Finance, Receipts & Invoices',
                  allowed: data.permissions.canFinance,
                  metric: data.receipts ? `${data.receipts.length} receipts` : 'Restricted',
                },
                {
                  id: 'exams',
                  title: 'Examination & CBE Grades',
                  allowed: data.permissions.canExams,
                  metric: data.results ? `${data.results.length} marks` : 'Restricted',
                },
                {
                  id: 'transport',
                  title: 'Transport Fleet & Checkpoints',
                  allowed: data.permissions.canTransport,
                  metric: data.transportRoutes
                    ? `${data.transportRoutes.length} routes`
                    : 'Restricted',
                },
                {
                  id: 'comms',
                  title: 'Consent-Gated Comms Log',
                  allowed: data.permissions.canComms,
                  metric: data.deliveries ? `${data.deliveries.length} logs` : 'Restricted',
                },
              ] as const
            ).map((card) => (
              <button
                key={card.id}
                onClick={() => setTab(card.id)}
                className="bg-white border border-slate-200 rounded-lg p-5 text-left hover:border-slate-400 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <FileBarChart2 className="w-4 h-4 text-slate-500" />
                  <span
                    className={`text-xs font-mono font-semibold ${
                      card.allowed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {card.allowed ? 'AUTHORIZED' : 'RESTRICTED'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{card.title}</div>
                <div className="text-xs font-mono text-slate-500">{card.metric}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'students' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.students ? (
            <div className="p-6 text-sm text-red-700">
              Student report restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Admission No</th>
                    <th className="py-2.5 px-4">Learner</th>
                    <th className="py-2.5 px-4">Gender</th>
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.students.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {s.learnerNumber}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {s.firstName} {s.lastName}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{s.gender}</td>
                      <td className="py-2.5 px-4 text-slate-700">{s.className}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-emerald-700">
                        {s.enrolmentStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'staff' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.staff ? (
            <div className="p-6 text-sm text-red-700">
              Staff &amp; HR report restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Staff No</th>
                    <th className="py-2.5 px-4">Full Name</th>
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-4">Contract</th>
                    <th className="py-2.5 px-4 text-right">Leave Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.staff.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{st.staffNo}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {st.fullName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{st.department}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {st.contractType}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {st.leaveBalanceDays} days
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'finance' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.receipts ? (
            <div className="p-6 text-sm text-red-700">
              Finance report restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Receipt No</th>
                    <th className="py-2.5 px-4">Provider</th>
                    <th className="py-2.5 px-4">Payer Hint</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4">Allocation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.receipts.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{r.receiptNo}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {r.providerCode}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{r.payerHint}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatKes(r.amount)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {r.allocationStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'exams' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.results ? (
            <div className="p-6 text-sm text-red-700">
              Examination report restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Learner</th>
                    <th className="py-2.5 px-4 text-right">Score</th>
                    <th className="py-2.5 px-4">Grade</th>
                    <th className="py-2.5 px-4">CBE Level</th>
                    <th className="py-2.5 px-4">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.results.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {r.learnerName} ({r.learnerNumber})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {r.score}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-emerald-700">
                        {r.grade}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{r.cbcLevel}</td>
                      <td className="py-2.5 px-4 text-slate-500">{r.recordedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'transport' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.transportRoutes ? (
            <div className="p-6 text-sm text-red-700">
              Transport report restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Route</th>
                    <th className="py-2.5 px-4">Vehicle</th>
                    <th className="py-2.5 px-4">Driver</th>
                    <th className="py-2.5 px-4 text-right">Assigned / Cap</th>
                    <th className="py-2.5 px-4">Inspection Expiry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.transportRoutes.map((rt) => (
                    <tr key={rt.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {rt.name} ({rt.routeCode})
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {rt.vehicleReg}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{rt.driverName}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {rt.assignedLearners} / {rt.capacity}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {rt.inspectionExpiry}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'comms' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!data.deliveries ? (
            <div className="p-6 text-sm text-red-700">
              Communications log restricted for {session.user.roleLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Template</th>
                    <th className="py-2.5 px-4">Purpose</th>
                    <th className="py-2.5 px-4">Masked Recipient</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Dispatched (UTC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-900">
                        {d.templateCode}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{d.purpose}</td>
                      <td className="py-2.5 px-4 text-slate-700">{d.recipientMasked}</td>
                      <td
                        className={`py-2.5 px-4 font-mono font-semibold ${
                          d.status === 'DELIVERED' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {d.status}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {formatUtcTime(d.dispatchedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
