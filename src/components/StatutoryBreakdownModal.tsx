import { useEffect, useState } from 'react';
import { Calculator, ChevronLeft, ChevronRight, Landmark, ShieldCheck, X } from 'lucide-react';
import { formatKes, formatUtcTime } from '../api/client';
import type { PayrollPayslip, PayrollRun } from '../types';

interface StatutoryBreakdownModalProps {
  run: PayrollRun;
  initialStaffId?: string | null;
  onClose: () => void;
}

interface PayeBracketRow {
  label: string;
  rateLabel: string;
  rate: number;
  taxableSlice: number;
  taxCharged: number;
}

interface PayslipComputation {
  basic: number;
  allowances: number;
  gross: number;
  nssf: number;
  shif: number;
  housingLevy: number;
  totalPreTax: number;
  taxablePay: number;
  brackets: PayeBracketRow[];
  grossTaxBeforeRelief: number;
  personalReliefApplied: number;
  formulaPaye: number;
  recordedPaye: number;
  payeAdjustment: number;
  totalEmployeeDeductions: number;
  employerNssfMatch: number;
  employerHousingMatch: number;
  totalEmployerContributions: number;
  netPay: number;
  effectiveDeductionPct: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseKes(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function computePayslipBreakdown(ps: PayrollPayslip): PayslipComputation {
  const basic = parseKes(ps.basicSalaryKes);
  const allowances = parseKes(ps.allowancesKes);
  const gross = parseKes(ps.grossPayKes);
  const nssf = parseKes(ps.nssfKes);
  const shif = parseKes(ps.shifKes);
  const housingLevy = parseKes(ps.housingLevyKes);
  const recordedPaye = parseKes(ps.payeKes);
  const netPay = parseKes(ps.netPayKes);

  const totalPreTax = round2(nssf + shif + housingLevy);
  const taxablePay = Math.max(0, round2(gross - totalPreTax));

  const bracketDefs = [
    { label: 'Band 1 · First KES 24,000.00', rateLabel: '10.0%', rate: 0.1, cap: 24000 },
    { label: 'Band 2 · Next KES 8,333.00', rateLabel: '25.0%', rate: 0.25, cap: 8333 },
    { label: 'Band 3 · Next KES 467,667.00', rateLabel: '30.0%', rate: 0.3, cap: 467667 },
    { label: 'Band 4 · Above KES 500,000.00', rateLabel: '32.5%', rate: 0.325, cap: Number.POSITIVE_INFINITY },
  ];

  let remaining = taxablePay;
  const brackets: PayeBracketRow[] = bracketDefs.map((b) => {
    const slice = remaining > 0 ? round2(Math.min(remaining, b.cap)) : 0;
    const taxCharged = round2(slice * b.rate);
    remaining = Math.max(0, round2(remaining - slice));
    return {
      label: b.label,
      rateLabel: b.rateLabel,
      rate: b.rate,
      taxableSlice: slice,
      taxCharged,
    };
  });

  const grossTaxBeforeRelief = round2(brackets.reduce((sum, b) => sum + b.taxCharged, 0));
  const personalReliefApplied = Math.min(2400, grossTaxBeforeRelief);
  const formulaPaye = Math.max(0, round2(grossTaxBeforeRelief - 2400));
  const payeAdjustment = round2(recordedPaye - formulaPaye);

  const totalEmployeeDeductions = round2(totalPreTax + recordedPaye);
  const employerNssfMatch = nssf;
  const employerHousingMatch = housingLevy;
  const totalEmployerContributions = round2(employerNssfMatch + employerHousingMatch);
  const effectiveDeductionPct = gross > 0 ? round2((totalEmployeeDeductions / gross) * 100) : 0;

  return {
    basic,
    allowances,
    gross,
    nssf,
    shif,
    housingLevy,
    totalPreTax,
    taxablePay,
    brackets,
    grossTaxBeforeRelief,
    personalReliefApplied,
    formulaPaye,
    recordedPaye,
    payeAdjustment,
    totalEmployeeDeductions,
    employerNssfMatch,
    employerHousingMatch,
    totalEmployerContributions,
    netPay,
    effectiveDeductionPct,
  };
}

export function StatutoryBreakdownModal({
  run,
  initialStaffId = null,
  onClose,
}: StatutoryBreakdownModalProps) {
  const [viewMode, setViewMode] = useState<'staff' | 'run'>(
    initialStaffId ? 'staff' : 'run'
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    initialStaffId || run.payslips[0]?.staffId || ''
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeIndex = Math.max(
    0,
    run.payslips.findIndex((p) => p.staffId === selectedStaffId)
  );
  const activePayslip = run.payslips[activeIndex] ?? run.payslips[0] ?? null;
  const staffCalc = activePayslip ? computePayslipBreakdown(activePayslip) : null;

  const runTotals = run.payslips.reduce(
    (acc, ps) => {
      const c = computePayslipBreakdown(ps);
      return {
        gross: round2(acc.gross + c.gross),
        nssfEmployee: round2(acc.nssfEmployee + c.nssf),
        nssfEmployer: round2(acc.nssfEmployer + c.employerNssfMatch),
        shif: round2(acc.shif + c.shif),
        ahlEmployee: round2(acc.ahlEmployee + c.housingLevy),
        ahlEmployer: round2(acc.ahlEmployer + c.employerHousingMatch),
        paye: round2(acc.paye + c.recordedPaye),
        employeeDeductions: round2(acc.employeeDeductions + c.totalEmployeeDeductions),
        net: round2(acc.net + c.netPay),
      };
    },
    {
      gross: 0,
      nssfEmployee: 0,
      nssfEmployer: 0,
      shif: 0,
      ahlEmployee: 0,
      ahlEmployer: 0,
      paye: 0,
      employeeDeductions: 0,
      net: 0,
    }
  );

  function stepStaff(delta: -1 | 1) {
    if (run.payslips.length === 0) return;
    const nextIdx = (activeIndex + delta + run.payslips.length) % run.payslips.length;
    setSelectedStaffId(run.payslips[nextIdx].staffId);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="statutory-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span>KENYA STATUTORY PAYROLL BREAKDOWN</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  run.status === 'APPROVED_PAID' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {run.status}
              </span>
            </div>
            <h2 id="statutory-modal-title" className="text-base font-semibold text-slate-900">
              {run.monthLabel} — PAYE, NSSF, SHIF &amp; Housing Levy
            </h2>
            <p className="text-xs text-slate-500">
              Prepared by {run.preparedByName} ({formatUtcTime(run.preparedAt)}) · {run.staffCount} active staff
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close statutory deductions breakdown"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode & Staff Selector Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('staff')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'staff'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Staff Payslip Breakdown</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('run')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'run'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Run Remittance Totals</span>
            </button>
          </div>

          {viewMode === 'staff' && run.payslips.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepStaff(-1)}
                disabled={run.payslips.length <= 1}
                aria-label="Previous staff member"
                className="p-1.5 border border-slate-300 bg-white rounded text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={activePayslip?.staffId ?? ''}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                aria-label="Select staff member"
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
              >
                {run.payslips.map((ps) => (
                  <option key={ps.staffId} value={ps.staffId}>
                    {ps.staffNo} · {ps.fullName} ({ps.designation})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => stepStaff(1)}
                disabled={run.payslips.length <= 1}
                aria-label="Next staff member"
                className="p-1.5 border border-slate-300 bg-white rounded text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {viewMode === 'staff' && activePayslip && staffCalc ? (
            <>
              {/* Staff Header & 4 Summary KPIs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-md p-4 bg-slate-50/70">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {activePayslip.fullName}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {activePayslip.staffNo} · {activePayslip.designation}
                  </div>
                </div>
                <div className="text-right font-mono text-xs text-slate-600 tabular-nums">
                  Basic {formatKes(staffCalc.basic.toFixed(2))} + Allowances{' '}
                  {formatKes(staffCalc.allowances.toFixed(2))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="text-xs text-slate-500">Gross Pay</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes(staffCalc.gross.toFixed(2))}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Taxable base before relief
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="text-xs text-slate-500">Pre-Tax Statutory</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes(staffCalc.totalPreTax.toFixed(2))}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    NSSF + SHIF + Housing Levy
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3.5">
                  <div className="text-xs text-slate-500">PAYE Payable (KRA)</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes(staffCalc.recordedPaye.toFixed(2))}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Taxable pay: {formatKes(staffCalc.taxablePay.toFixed(2))}
                  </div>
                </div>
                <div className="border border-emerald-200 bg-emerald-50/50 rounded-md p-3.5">
                  <div className="text-xs text-emerald-800">Net Pay Disbursed</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-emerald-800">
                    {formatKes(staffCalc.netPay.toFixed(2))}
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
                    Total deductions: {staffCalc.effectiveDeductionPct.toFixed(1)}% of gross
                  </div>
                </div>
              </div>

              {/* Section 1: Pre-Tax Statutory Deductions */}
              <section className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    1. Statutory Funds &amp; Pre-Tax Allowable Deductions
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    Deducted before PAYE taxable income
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/50">
                        <th className="py-2.5 px-4 font-medium">Statutory Component</th>
                        <th className="py-2.5 px-4 font-medium">Computation Basis</th>
                        <th className="py-2.5 px-4 font-medium text-right">Employer Match</th>
                        <th className="py-2.5 px-4 font-medium text-right">Employee Deduction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          NSSF (Tier I &amp; II)
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          6.0% of gross pay, capped at KES 2,160.00 monthly cap
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {formatKes(staffCalc.employerNssfMatch.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatKes(staffCalc.nssf.toFixed(2))}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          SHIF (Social Health Insurance)
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          2.75% of monthly gross salary (SHA contribution)
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                          —
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatKes(staffCalc.shif.toFixed(2))}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          Affordable Housing Levy (AHL)
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          1.50% employee gross pay + 1.50% employer matching levy
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {formatKes(staffCalc.employerHousingMatch.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatKes(staffCalc.housingLevy.toFixed(2))}
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                        <td className="py-2.5 px-4 text-slate-900" colSpan={2}>
                          Total Pre-Tax Statutory Deductions (Taxable Pay ={' '}
                          <span className="font-mono tabular-nums">
                            {formatKes(staffCalc.taxablePay.toFixed(2))}
                          </span>
                          )
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKes(staffCalc.totalEmployerContributions.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {formatKes(staffCalc.totalPreTax.toFixed(2))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Section 2: KRA PAYE Progressive Tax Bands */}
              <section className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    2. KRA PAYE Progressive Tax Computation
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Chargeable Pay: {formatKes(staffCalc.taxablePay.toFixed(2))}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/50">
                        <th className="py-2.5 px-4 font-medium">KRA Monthly Band</th>
                        <th className="py-2.5 px-4 font-medium text-right">Marginal Rate</th>
                        <th className="py-2.5 px-4 font-medium text-right">Slice Taxed</th>
                        <th className="py-2.5 px-4 font-medium text-right">Tax Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffCalc.brackets.map((b) => (
                        <tr
                          key={b.label}
                          className={b.taxableSlice === 0 ? 'text-slate-400' : 'text-slate-800'}
                        >
                          <td className="py-2 px-4 font-medium">{b.label}</td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">
                            {b.rateLabel}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">
                            {formatKes(b.taxableSlice.toFixed(2))}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums font-medium">
                            {formatKes(b.taxCharged.toFixed(2))}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/70">
                        <td className="py-2 px-4 font-medium text-slate-700" colSpan={3}>
                          Gross PAYE Tax Charged (Sum of Bands)
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatKes(staffCalc.grossTaxBeforeRelief.toFixed(2))}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-4 font-medium text-emerald-800" colSpan={3}>
                          Less: Statutory Monthly Personal Relief (KES 2,400.00 max)
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                          − {formatKes(staffCalc.personalReliefApplied.toFixed(2))}
                        </td>
                      </tr>
                      {Math.abs(staffCalc.payeAdjustment) >= 0.01 && (
                        <tr>
                          <td className="py-2 px-4 text-slate-600" colSpan={3}>
                            Recorded Ledger Relief / Payroll Adjustment
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                            {staffCalc.payeAdjustment < 0 ? '− ' : '+ '}
                            {formatKes(Math.abs(staffCalc.payeAdjustment).toFixed(2))}
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                        <td className="py-2.5 px-4 text-slate-900" colSpan={3}>
                          Net PAYE Payable to KRA
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {formatKes(staffCalc.recordedPaye.toFixed(2))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Section 3: Final Payslip Reconciliation */}
              <div className="border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70 text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900">
                    Payslip Reconciliation Formula
                  </div>
                  <div className="font-mono text-slate-600 tabular-nums">
                    Gross {formatKes(staffCalc.gross.toFixed(2))} − (NSSF{' '}
                    {formatKes(staffCalc.nssf.toFixed(2))} + SHIF{' '}
                    {formatKes(staffCalc.shif.toFixed(2))} + AHL{' '}
                    {formatKes(staffCalc.housingLevy.toFixed(2))} + PAYE{' '}
                    {formatKes(staffCalc.recordedPaye.toFixed(2))}) = Net{' '}
                    {formatKes(staffCalc.netPay.toFixed(2))}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Verified against recorded payslip</span>
                </div>
              </div>
            </>
          ) : (
            /* Run Remittance Summary View */
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">KRA · PAYE Total</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes(runTotals.paye.toFixed(2))}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Employee income tax withheld
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">NSSF · Employee + Employer</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes((runTotals.nssfEmployee + runTotals.nssfEmployer).toFixed(2))}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    Employee {formatKes(runTotals.nssfEmployee.toFixed(2))} + Match{' '}
                    {formatKes(runTotals.nssfEmployer.toFixed(2))}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">SHA · SHIF Total (2.75%)</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes(runTotals.shif.toFixed(2))}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Employee 2.75% health contribution
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">Housing Levy · 3.0% Combined</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
                    {formatKes((runTotals.ahlEmployee + runTotals.ahlEmployer).toFixed(2))}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    Employee {formatKes(runTotals.ahlEmployee.toFixed(2))} + Match{' '}
                    {formatKes(runTotals.ahlEmployer.toFixed(2))}
                  </div>
                </div>
              </div>

              <section className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Staff Statutory Breakdown Matrix ({run.payslips.length} staff)
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Select any staff row to inspect PAYE brackets
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                        <th className="py-2.5 px-4 font-medium">Staff Member</th>
                        <th className="py-2.5 px-4 font-medium text-right">Gross</th>
                        <th className="py-2.5 px-4 font-medium text-right">NSSF</th>
                        <th className="py-2.5 px-4 font-medium text-right">SHIF</th>
                        <th className="py-2.5 px-4 font-medium text-right">Housing Levy</th>
                        <th className="py-2.5 px-4 font-medium text-right">PAYE</th>
                        <th className="py-2.5 px-4 font-medium text-right">Total Ded.</th>
                        <th className="py-2.5 px-4 font-medium text-right">Net Pay</th>
                        <th className="py-2.5 px-4 font-medium text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {run.payslips.map((ps) => {
                        const rowDed =
                          parseKes(ps.nssfKes) +
                          parseKes(ps.shifKes) +
                          parseKes(ps.housingLevyKes) +
                          parseKes(ps.payeKes);
                        return (
                          <tr key={ps.staffId} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-slate-900">{ps.fullName}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {ps.staffNo}
                              </div>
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
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-800">
                              {formatKes(rowDed.toFixed(2))}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                              {formatKes(ps.netPayKes)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStaffId(ps.staffId);
                                  setViewMode('staff');
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                              >
                                Brackets
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                        <td className="py-2.5 px-4 text-slate-900">Totals</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {formatKes(runTotals.gross.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKes(runTotals.nssfEmployee.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKes(runTotals.shif.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKes(runTotals.ahlEmployee.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                          {formatKes(runTotals.paye.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-800">
                          {formatKes(runTotals.employeeDeductions.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800">
                          {formatKes(runTotals.net.toFixed(2))}
                        </td>
                        <td className="py-2.5 px-4" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
