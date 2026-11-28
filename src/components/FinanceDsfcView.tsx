import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Building,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Receipt as ReceiptIcon,
  Search,
  Wallet,
  Webhook,
} from 'lucide-react';
import {
  ApiClientError,
  apiFetch,
  formatKes,
  formatUtcTime,
} from '../api/client';
import type {
  AuthSession,
  BankAccount,
  BookkeepingSummary,
  ChartAccount,
  DailyCloseRun,
  FeeSchedule,
  FeeWriteOffRequest,
  Invoice,
  JournalEntry,
  PaymentGatewayChannel,
  PaymentIntent,
  Receipt,
  RefundRequest,
  SettlementLine,
  SupplierAccount,
  SupplierPayment,
  VoteheadCategory,
  WebhookInboxItem,
} from '../types';

export type FinanceTab =
  | 'dsfc'
  | 'receipts'
  | 'structures'
  | 'webhooks'
  | 'payables'
  | 'ledger';

interface FinanceDsfcProps {
  session: AuthSession;
  initialTab?: FinanceTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface FinanceOverviewPayload {
  feeSchedules: FeeSchedule[];
  invoices: Invoice[];
  paymentIntents: PaymentIntent[];
  webhookInbox: WebhookInboxItem[];
  receipts: Receipt[];
  settlementLines: SettlementLine[];
  journals: JournalEntry[];
  refundRequests: RefundRequest[];
  dailyCloses: DailyCloseRun[];
  voteheads: VoteheadCategory[];
  feeWriteOffs: FeeWriteOffRequest[];
  bankAccounts: BankAccount[];
  paymentChannels: PaymentGatewayChannel[];
  suppliers: SupplierAccount[];
  supplierPayments: SupplierPayment[];
  bookkeeping: BookkeepingSummary;
}

export function FinanceDsfcView({
  session,
  initialTab = 'dsfc',
  onNotify,
}: FinanceDsfcProps) {
  const [tab, setTab] = useState<FinanceTab>(initialTab);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [coaSearch, setCoaSearch] = useState('');
  const [data, setData] = useState<FinanceOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // DSFC sign-off control
  const [acceptExceptions, setAcceptExceptions] = useState(true);

  // Payment intent & callback simulation
  const [intentInvoiceId, setIntentInvoiceId] = useState('');
  const [intentAmount, setIntentAmount] = useState('12500.00');
  const [intentChannel] = useState('MOBILE_MONEY_PROVIDER_A');
  const [webhookEventId, setWebhookEventId] = useState('SYN-EVT-90041');
  const [webhookTxnRef, setWebhookTxnRef] = useState('SYN-TXN-70041');
  const [webhookMerchantRef, setWebhookMerchantRef] = useState('SYN-INV-2026-00041');
  const [webhookAmount, setWebhookAmount] = useState('12500.00');
  const [webhookSigValid, setWebhookSigValid] = useState(true);

  // Receipt allocation form
  const [allocReceiptId, setAllocReceiptId] = useState('');
  const [allocInvoiceId, setAllocInvoiceId] = useState('');
  const [allocAmount, setAllocAmount] = useState('2500.00');

  // Fee Structure + Votehead + Write-Off forms
  const [schedClassName, setSchedClassName] = useState('Grade 7–8 (Junior School)');
  const [schedTuitionKes, setSchedTuitionKes] = useState('24000.00');
  const [schedMealsKes, setSchedMealsKes] = useState('6500.00');
  const [schedActivityKes, setSchedActivityKes] = useState('2500.00');

  const [vhName, setVhName] = useState('');
  const [vhDescription, setVhDescription] = useState('');
  const [vhPriority, setVhPriority] = useState('5');

  const [woInvoiceId, setWoInvoiceId] = useState('');
  const [woAmount, setWoAmount] = useState('1500.00');
  const [woReason, setWoReason] = useState('Verified Board hardship bursary credit');
  const [woEvidence, setWoEvidence] = useState('BOG-BUR-2026-014');

  // Supplier Payment form
  const [supId, setSupId] = useState('');
  const [supBankId, setSupBankId] = useState('');
  const [supAgainstRef, setSupAgainstRef] = useState('PO-2026-TERM3-GRN');
  const [supRef, setSupRef] = useState('EFT-882410');
  const [supAmount, setSupAmount] = useState('5000.00');

  // Chart of Accounts Add form
  const [coaCode, setCoaCode] = useState('');
  const [coaName, setCoaName] = useState('');
  const [coaClass, setCoaClass] = useState<ChartAccount['classCode']>('5000');
  const [coaDesc, setCoaDesc] = useState('');

  // Refund request form
  const [refundReceiptId, setRefundReceiptId] = useState('');
  const [refundAmount, setRefundAmount] = useState('1500.00');
  const [refundReason, setRefundReason] = useState(
    'Verified duplicate payment against provider statement'
  );
  const [refundEvidence, setRefundEvidence] = useState('EVD-REF-2026-099');

  async function loadFinance() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<FinanceOverviewPayload>('/api/v1/finance/overview');
      setData(res);
      if (!intentInvoiceId && res.invoices.length > 0) setIntentInvoiceId(res.invoices[0].id);
      if (!allocInvoiceId && res.invoices.length > 0) setAllocInvoiceId(res.invoices[0].id);
      if (!woInvoiceId && res.invoices.length > 0) {
        const openInv = res.invoices.find((i) => Number(i.balanceAmount) > 0) ?? res.invoices[0];
        setWoInvoiceId(openInv.id);
      }
      const unalloc = res.receipts.find((r) => Number(r.unallocatedAmount) > 0);
      if (unalloc) {
        setAllocReceiptId(unalloc.id);
        setAllocAmount(unalloc.unallocatedAmount);
      } else if (!allocReceiptId && res.receipts.length > 0) {
        setAllocReceiptId(res.receipts[0].id);
      }
      if (!refundReceiptId && res.receipts.length > 0) setRefundReceiptId(res.receipts[0].id);
      if (!supId && res.suppliers.length > 0) setSupId(res.suppliers[0].id);
      if (!supBankId && res.bankAccounts.length > 0) setSupBankId(res.bankAccounts[0].id);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Failed to load finance module.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFinance();
  }, [session.user.id, session.tenant.id]);

  async function handleSubmitClose(closeId: string) {
    try {
      await apiFetch(`/api/v1/finance/daily-closes/${closeId}/submit`, {
        method: 'POST',
      });
      onNotify('Daily close submitted for independent sign-off.');
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Submit failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleSignOffClose(
    closeId: string,
    decision: 'SIGN_OFF' | 'RETURN_FOR_REVIEW'
  ) {
    try {
      await apiFetch(`/api/v1/finance/daily-closes/${closeId}/signoff`, {
        method: 'POST',
        body: JSON.stringify({ decision, acceptExceptions }),
      });
      onNotify(
        decision === 'SIGN_OFF'
          ? 'Daily School Financial Close signed off.'
          : 'Daily close returned for Bursar review.'
      );
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Sign-off failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateIntent(e: React.FormEvent) {
    e.preventDefault();
    const inv = data?.invoices.find((i) => i.id === intentInvoiceId);
    try {
      const created = await apiFetch<PaymentIntent>('/api/v1/payment-intents', {
        method: 'POST',
        headers: {
          'Idempotency-Key': `ui-intent-${intentInvoiceId}-${intentAmount}`,
        },
        body: JSON.stringify({
          schoolId: session.user.schoolIds[0] || 'school-1',
          invoiceId: intentInvoiceId,
          amount: intentAmount,
          channelCode: intentChannel,
          clientReference: inv?.invoiceNo || 'SYN-INV-2026-00041',
        }),
      });
      onNotify(
        `Payment intent ${created.id.slice(0, 8)} is PENDING_PROVIDER until authoritative callback.`
      );
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Intent failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleSimulateCallback(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ duplicate?: boolean; message?: string; receipt?: Receipt }>(
        `/api/v1/webhooks/${intentChannel}`,
        {
          method: 'POST',
          body: JSON.stringify({
            providerEventId: webhookEventId,
            providerTransactionRef: webhookTxnRef,
            eventType: 'PAYMENT_CONFIRMED',
            amount: webhookAmount,
            currency: 'KES',
            merchantReference: webhookMerchantRef,
            signatureValid: webhookSigValid,
          }),
        }
      );
      if (res.duplicate) {
        onNotify(
          'DUPLICATE_PROVIDER_EVENT: Callback acknowledged idempotently without creating another receipt.'
        );
      } else {
        onNotify(`Verified callback stored in webhook_inbox; receipt ${res.receipt?.receiptNo} created.`);
      }
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Callback rejected.';
      onNotify(msg, 'error');
    }
  }

  async function handleAllocateReceipt(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/receipts/${allocReceiptId}/allocations`, {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: allocInvoiceId,
          votehead: 'Meals & Kitchen Program',
          amount: allocAmount,
        }),
      });
      onNotify('Receipt allocated and balanced suspense-to-receivable journal posted.');
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Allocation failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateFeeSchedule(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<FeeSchedule>('/api/v1/finance/fee-schedules', {
        method: 'POST',
        body: JSON.stringify({
          className: schedClassName,
          tuitionKes: schedTuitionKes,
          mealsKes: schedMealsKes,
          activityKes: schedActivityKes,
        }),
      });
      onNotify(`Created fee structure for ${created.className} (Total ${formatKes(created.totalAmount)}).`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to create fee schedule.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateVotehead(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<VoteheadCategory>('/api/v1/finance/voteheads', {
        method: 'POST',
        body: JSON.stringify({
          name: vhName,
          description: vhDescription,
          priority: Number(vhPriority),
        }),
      });
      setVhName('');
      setVhDescription('');
      onNotify(`Added votehead "${created.name}" at priority #${created.priority}.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Votehead failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleRequestWriteOff(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<FeeWriteOffRequest>('/api/v1/finance/write-offs', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: woInvoiceId,
          amount: woAmount,
          reason: woReason,
          evidenceRef: woEvidence,
        }),
      });
      onNotify(`Fee write-off request ${created.id} submitted for independent approval.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Write-off failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleDecideWriteOff(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      const updated = await apiFetch<FeeWriteOffRequest>(
        `/api/v1/finance/write-offs/${id}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            decisionNote: `${decision} after reviewing Board/Bursary supporting reference.`,
          }),
        }
      );
      onNotify(
        `Fee write-off on ${updated.invoiceNo} ${decision.toLowerCase()} (Dr 5310 / Cr 1210 posted).`
      );
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Decision blocked.';
      onNotify(msg, 'error');
    }
  }

  async function handleToggleChannel(channelId: string) {
    try {
      const updated = await apiFetch<PaymentGatewayChannel>(
        `/api/v1/finance/payment-channels/${channelId}/toggle`,
        { method: 'POST' }
      );
      onNotify(`${updated.methodName} switched to ${updated.status}.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Channel toggle denied.';
      onNotify(msg, 'error');
    }
  }

  async function handleRecordSupplierPayment(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<SupplierPayment>('/api/v1/finance/supplier-payments', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: supId,
          bankAccountId: supBankId,
          againstRef: supAgainstRef,
          reference: supRef,
          amountKes: supAmount,
        }),
      });
      onNotify(
        `Recorded supplier disbursement of ${formatKes(created.amountKes)} to ${created.supplierName} (Journal ${created.journalNo}).`
      );
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Payment failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleAddChartAccount(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<ChartAccount>('/api/v1/finance/chart-of-accounts', {
        method: 'POST',
        body: JSON.stringify({
          code: coaCode,
          accountName: coaName,
          classCode: coaClass,
          description: coaDesc,
        }),
      });
      setCoaCode('');
      setCoaName('');
      setCoaDesc('');
      onNotify(`Added ledger account ${created.code} — ${created.accountName}.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Add account failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateRefund(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/refund-requests', {
        method: 'POST',
        body: JSON.stringify({
          sourceReceiptId: refundReceiptId,
          amount: refundAmount,
          reason: refundReason,
          evidenceRef: refundEvidence,
        }),
      });
      onNotify('Refund request created; independent Finance Approver decision required.');
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Refund request failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleDecideRefund(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiFetch(`/api/v1/refund-requests/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          decisionNote: `${decision} after verifying provider statement evidence.`,
        }),
      });
      onNotify(`Refund request ${decision.toLowerCase()}.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Decision blocked.';
      onNotify(msg, 'error');
    }
  }

  async function handleEscalateException(closeId: string, excId: string) {
    try {
      const res = await apiFetch<{ incident: { incidentNo: string } }>(
        `/api/v1/finance/daily-closes/${closeId}/exceptions/${excId}/escalate`,
        { method: 'POST' }
      );
      onNotify(`Escalated DSFC exception to SOC incident ${res.incident.incidentNo}.`);
      await loadFinance();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Escalation failed.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg ||
          'Finance module is restricted for this persona. Switch to Bursar, Finance Approver, or Principal.'}
      </div>
    );
  }

  const activeClose = data.dailyCloses[0];
  const bk = data.bookkeeping;

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'dsfc', label: 'Daily Close (DSFC)' },
              { id: 'receipts', label: 'Receipts & Suspense' },
              { id: 'structures', label: 'Structures, Invoices & Write-Offs' },
              { id: 'webhooks', label: 'Payments, Banks & Channels' },
              { id: 'payables', label: 'Expenses & Payables' },
              { id: 'ledger', label: 'Bookkeeping, COA & Statements' },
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
          Reporting Currency: <span className="font-mono font-semibold text-slate-800">KES</span> · Non-custodial software ledger
        </div>
      </div>

      {/* TAB 1: DAILY SCHOOL FINANCIAL CLOSE (DSFC) */}
      {tab === 'dsfc' && (
        <div className="space-y-6">
          {!activeClose ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
              No Daily School Financial Close run opened yet for this tenant.
            </div>
          ) : (
            <>
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {activeClose.schoolName} · Close Date {activeClose.closeDate} ({activeClose.cutoffTime}) · v{activeClose.version}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mt-1">
                      Daily School Financial Close — State:{' '}
                      <span
                        className={
                          activeClose.state === 'CLOSED' ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        {activeClose.state}
                      </span>
                    </h2>
                    <div className="text-xs text-slate-500 mt-1">
                      Preparer: {activeClose.preparerName} · Snapshot Hash:{' '}
                      <span className="font-mono">{activeClose.snapshotHash}</span>
                      {activeClose.approverName
                        ? ` · Signed off by ${activeClose.approverName} at ${formatUtcTime(activeClose.signedAt)}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeClose.state !== 'CLOSED' &&
                      activeClose.state !== 'READY_FOR_APPROVAL' && (
                        <button
                          onClick={() => handleSubmitClose(activeClose.id)}
                          className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                        >
                          Submit Close for Approval
                        </button>
                      )}
                    {activeClose.state !== 'CLOSED' && (
                      <>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 mr-2">
                          <input
                            type="checkbox"
                            checked={acceptExceptions}
                            onChange={(e) => setAcceptExceptions(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          Accept policy-permitted carry-forward exceptions
                        </label>
                        <button
                          onClick={() => handleSignOffClose(activeClose.id, 'SIGN_OFF')}
                          className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Independent Sign-Off
                        </button>
                        <button
                          onClick={() => handleSignOffClose(activeClose.id, 'RETURN_FOR_REVIEW')}
                          className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          Return
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500">Provider-Confirmed</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                      {formatKes(activeClose.summary.providerConfirmedTotal)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">Status: Recorded</div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500">Settlement Matched</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                      {formatKes(activeClose.summary.settlementMatchedTotal)}
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">Status: Review</div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500">Unmatched Variance</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-red-700">
                      {formatKes(activeClose.summary.unmatchedVarianceTotal)}
                    </div>
                    <div className="text-xs text-red-700 mt-0.5">Exception · No forced-zero</div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500">Unallocated Suspense</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-amber-700">
                      {formatKes(activeClose.summary.unallocatedReceiptsTotal)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Callback pending: {activeClose.summary.callbackInboxPendingCount}
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Visible Close Exceptions (No Forced-Zero Rule)
                  </h3>
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {activeClose.exceptions.map((exc) => (
                      <div
                        key={exc.id}
                        className="p-3.5 flex flex-wrap items-start justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-medium text-slate-900">
                            {exc.category} ·{' '}
                            <span className="font-mono text-red-700">
                              {formatKes(exc.amount)}
                            </span>{' '}
                            · Age: <span className="font-mono">{exc.ageHours}h</span>
                          </div>
                          <div className="text-xs text-slate-600">{exc.reason}</div>
                          <div className="text-xs text-slate-500">
                            Owner: {exc.owner} · Next action: {exc.nextAction}
                            {exc.linkedIncidentNo && (
                              <span className="ml-2 font-mono font-semibold text-sky-700">
                                · Linked SOC: {exc.linkedIncidentNo}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {!exc.linkedIncidentNo && (
                            <button
                              onClick={() => handleEscalateException(activeClose.id, exc.id)}
                              className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Escalate to SOC
                            </button>
                          )}
                          <span
                            className={`text-xs font-mono font-semibold ${
                              exc.status === 'ACCEPTED_EXCEPTION'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {exc.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    16-Point Daily Close Control Checklist (§6.7)
                  </h3>
                  <Landmark className="w-4 h-4 text-slate-400" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-2 px-4">#</th>
                        <th className="py-2 px-4">Control Check</th>
                        <th className="py-2 px-4">Observed Value</th>
                        <th className="py-2 px-4">Owner</th>
                        <th className="py-2 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {activeClose.checks.map((chk) => (
                        <tr key={chk.checkNo} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                            {String(chk.checkNo).padStart(2, '0')}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{chk.label}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">{chk.metricValue}</td>
                          <td className="py-2.5 px-4 text-slate-600">{chk.owner}</td>
                          <td className="py-2.5 px-4 font-mono font-semibold">
                            {chk.status === 'PASS' && (
                              <span className="text-emerald-700">PASS</span>
                            )}
                            {chk.status === 'RECORDED' && (
                              <span className="text-slate-700">RECORDED</span>
                            )}
                            {chk.status === 'REVIEW' && (
                              <span className="text-amber-700">REVIEW</span>
                            )}
                            {chk.status === 'EXCEPTION' && (
                              <span className="text-red-700">EXCEPTION</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: RECEIPTS, ALLOCATION & SUSPENSE QUEUE */}
      {tab === 'receipts' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Verified Receipts &amp; Separate State Dimensions (§10.1)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unallocated receipts remain visible in suspense with owner and ageing; never discarded.
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <ReceiptIcon className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={receiptSearch}
                    onChange={(e) => setReceiptSearch(e.target.value)}
                    placeholder="Find receipt no, ref, payer..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {data.receipts
                .filter((r) => {
                  const q = receiptSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    r.receiptNo.toLowerCase().includes(q) ||
                    r.providerTransactionRef.toLowerCase().includes(q) ||
                    r.payerHint.toLowerCase().includes(q) ||
                    r.providerCode.toLowerCase().includes(q)
                  );
                })
                .map((r) => (
                  <div key={r.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {r.receiptNo} · {r.providerCode} ({r.providerTransactionRef}) ·{' '}
                          {formatUtcTime(r.receivedAt)}
                        </div>
                        <div className="text-sm font-medium text-slate-900 mt-0.5">
                          {r.payerHint}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-slate-900">
                          {formatKes(r.amount)}
                        </div>
                        <div className="text-xs text-slate-500">
                          Unallocated: {formatKes(r.unallocatedAmount)}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Receipt: {r.receiptStatus}</span>
                      <span
                        className={
                          r.allocationStatus === 'UNALLOCATED'
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        Allocation: {r.allocationStatus}
                      </span>
                      <span
                        className={
                          r.settlementStatus === 'MATCHED' ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        Settlement: {r.settlementStatus}
                      </span>
                      <span>Ledger: {r.ledgerStatus}</span>
                    </div>
                    {r.suspenseReason && (
                      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">
                        Suspense: {r.suspenseReason} (Owner: {r.suspenseOwner})
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Allocate Receipt to Invoice
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Allocation total cannot exceed available receipt balance (FIN-004 / TEST-007).
              </p>
            </div>
            <form onSubmit={handleAllocateReceipt} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source Receipt
                </label>
                <select
                  value={allocReceiptId}
                  onChange={(e) => setAllocReceiptId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {data.receipts.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.receiptNo} — Unalloc {formatKes(r.unallocatedAmount)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Learner Invoice
                </label>
                <select
                  value={allocInvoiceId}
                  onChange={(e) => setAllocInvoiceId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {data.invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNo} ({inv.learnerName}) — Bal {formatKes(inv.balanceAmount)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Allocation Amount (KES)
                </label>
                <input
                  type="text"
                  value={allocAmount}
                  onChange={(e) => setAllocAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 px-4 text-sm font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Post Allocation &amp; Journal
              </button>
            </form>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-900">Student Invoices</div>
              {data.invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="text-xs flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0"
                >
                  <div>
                    <div className="font-mono text-slate-900">{inv.invoiceNo}</div>
                    <div className="text-slate-500">{inv.learnerName}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-slate-900">Bal {formatKes(inv.balanceAmount)}</div>
                    <div className="text-slate-500">{inv.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: FEE STRUCTURES, VOTEHEADS, INVOICES & MAKER-CHECKER WRITE-OFFS */}
      {tab === 'structures' && (
        <div className="space-y-6">
          {/* Fee Structures & Voteheads */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Term Fee Structures (Class Group Billing Templates)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Versioned fee schedules broken down by institutional revenue votehead.
                  </p>
                </div>
                <FileSpreadsheet className="w-4 h-4 text-slate-400" />
              </div>

              <div className="space-y-3">
                {data.feeSchedules.map((fs) => (
                  <div key={fs.id} className="border border-slate-200 rounded-md p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {fs.className} · {fs.termName}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatKes(fs.totalAmount)} · v{fs.version}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {fs.lines.map((ln, idx) => (
                        <div key={idx} className="py-1 flex items-center justify-between text-slate-600">
                          <span>{ln.votehead}</span>
                          <span className="font-mono tabular-nums">{formatKes(ln.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateFeeSchedule} className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">Create Fee Structure</div>
                <input
                  type="text"
                  required
                  value={schedClassName}
                  onChange={(e) => setSchedClassName(e.target.value)}
                  placeholder="Class Group (e.g. Grade 7–8 Junior School)"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Tuition (KES)</label>
                    <input
                      type="text"
                      value={schedTuitionKes}
                      onChange={(e) => setSchedTuitionKes(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Meals (KES)</label>
                    <input
                      type="text"
                      value={schedMealsKes}
                      onChange={(e) => setSchedMealsKes(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Activity (KES)</label>
                    <input
                      type="text"
                      value={schedActivityKes}
                      onChange={(e) => setSchedActivityKes(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Save Term Fee Structure
                </button>
              </form>
            </section>

            {/* Revenue Voteheads Priority */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Revenue Voteheads &amp; Allocation Priority
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Defines waterfall settlement priority when partial student fee payments arrive.
                </p>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2 px-3">Priority</th>
                      <th className="py-2 px-3">Votehead Name</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {[...data.voteheads]
                      .sort((a, b) => a.priority - b.priority)
                      .map((vh) => (
                        <tr key={vh.id}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-700">
                            #{vh.priority}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-slate-900">{vh.name}</div>
                            <div className="text-slate-500">{vh.description}</div>
                          </td>
                          <td className="py-2 px-3 font-mono text-emerald-700 font-semibold">
                            {vh.status}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleCreateVotehead} className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">Add Revenue Votehead</div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={vhName}
                    onChange={(e) => setVhName(e.target.value)}
                    placeholder="Votehead title"
                    className="col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={vhPriority}
                    onChange={(e) => setVhPriority(e.target.value)}
                    placeholder="Priority"
                    className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <input
                  type="text"
                  value={vhDescription}
                  onChange={(e) => setVhDescription(e.target.value)}
                  placeholder="Purpose / ledger mapping description"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium border border-slate-900 text-slate-900 rounded-md hover:bg-slate-50"
                >
                  Create Votehead
                </button>
              </form>
            </section>
          </div>

          {/* Student Invoices & Maker-Checker Fee Write-Offs */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Student Invoices &amp; Maker-Checker Fee Write-Offs (SEC-005)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Waivers and hardship write-offs require independent Finance Approver sign-off before posting Dr 5310 / Cr 1210 and reducing invoice balance.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {data.feeWriteOffs.map((wo) => (
                  <div key={wo.id} className="p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{wo.invoiceNo}</span> ·{' '}
                        <span className="font-medium text-slate-900">{wo.learnerName}</span> ({wo.learnerNumber})
                      </div>
                      <div className="font-mono tabular-nums font-semibold">
                        <span className="text-slate-900 mr-2">{formatKes(wo.amount)}</span>
                        <span
                          className={
                            wo.status === 'APPROVED'
                              ? 'text-emerald-700'
                              : wo.status === 'REJECTED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {wo.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-slate-600">{wo.reason}</div>
                    <div className="font-mono text-slate-500">
                      Evidence: {wo.evidenceRef} · Requested by {wo.requesterName}
                      {wo.approverName ? ` · Decided by ${wo.approverName}` : ''}
                    </div>
                    {wo.status === 'PENDING_APPROVAL' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleDecideWriteOff(wo.id, 'APPROVED')}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                        >
                          Approve Write-Off
                        </button>
                        <button
                          onClick={() => handleDecideWriteOff(wo.id, 'REJECTED')}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Request Fee Write-Off</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prepared by Bursar/Admin; self-approval is blocked server-side (403 APPROVAL_REQUIRED).
                </p>
              </div>
              <form onSubmit={handleRequestWriteOff} className="space-y-2.5">
                <select
                  value={woInvoiceId}
                  onChange={(e) => setWoInvoiceId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {data.invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNo} ({inv.learnerName}) — Bal {formatKes(inv.balanceAmount)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={woAmount}
                  onChange={(e) => setWoAmount(e.target.value)}
                  placeholder="Write-off amount KES"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={woEvidence}
                  onChange={(e) => setWoEvidence(e.target.value)}
                  placeholder="Board / Bursary approval ref"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={woReason}
                  onChange={(e) => setWoReason(e.target.value)}
                  placeholder="Write-off reason"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Submit Write-Off Request
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENTS, CALLBACK INBOX, BANKS & PAYMENT CHANNELS */}
      {tab === 'webhooks' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    1. Initiate Idempotent Payment Intent (§8.3)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Intent stays PENDING_PROVIDER until authoritative callback arrives.
                  </p>
                </div>
              </div>
              <form onSubmit={handleCreateIntent} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Invoice
                    </label>
                    <select
                      value={intentInvoiceId}
                      onChange={(e) => setIntentInvoiceId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                    >
                      {data.invoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amount (KES)
                    </label>
                    <input
                      type="text"
                      value={intentAmount}
                      onChange={(e) => setIntentAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Create Payment Intent
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-900">
                  Recorded Payment Intents
                </div>
                {data.paymentIntents.map((pi) => (
                  <div
                    key={pi.id}
                    className="text-xs font-mono border border-slate-200 rounded p-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-slate-900">{pi.clientReference}</div>
                      <div className="text-slate-500">
                        {pi.channelCode} · Key: {pi.idempotencyKey}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-900">{formatKes(pi.amount)}</div>
                      <div
                        className={
                          pi.status === 'CONFIRMED' ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        {pi.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    2. Simulate Authoritative Provider Callback (§8.4)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Submitting the same providerEventId twice proves idempotent deduplication (TEST-004). Unverified signatures quarantine without creating receipts (TEST-006).
                  </p>
                </div>
                <Webhook className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <form onSubmit={handleSimulateCallback} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Provider Event ID
                    </label>
                    <input
                      type="text"
                      value={webhookEventId}
                      onChange={(e) => setWebhookEventId(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Transaction Ref
                    </label>
                    <input
                      type="text"
                      value={webhookTxnRef}
                      onChange={(e) => setWebhookTxnRef(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Merchant Reference
                    </label>
                    <input
                      type="text"
                      value={webhookMerchantRef}
                      onChange={(e) => setWebhookMerchantRef(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amount (KES)
                    </label>
                    <input
                      type="text"
                      value={webhookAmount}
                      onChange={(e) => setWebhookAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={webhookSigValid}
                    onChange={(e) => setWebhookSigValid(e.target.checked)}
                  />
                  Valid cryptographic provider signature (uncheck to test quarantine TEST-006)
                </label>
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Deliver Provider Callback
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 space-y-2 max-h-52 overflow-y-auto">
                <div className="text-xs font-semibold text-slate-900">Durable Webhook Inbox</div>
                {data.webhookInbox.map((wh) => (
                  <div
                    key={wh.id}
                    className="text-xs font-mono border border-slate-200 rounded p-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-slate-900">
                        {wh.providerEventId} · {wh.merchantReference}
                      </div>
                      <div className="text-slate-500">
                        {wh.providerCode} · {wh.providerTransactionRef}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-900">{formatKes(wh.amount)}</div>
                      <div
                        className={
                          wh.processStatus === 'PROCESSED'
                            ? 'text-emerald-700'
                            : wh.processStatus === 'QUARANTINED_INVALID_SIG'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {wh.processStatus}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* School Bank Accounts & Payment Methods Registry */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">School Bank Accounts</h3>
                <Building className="w-4 h-4 text-slate-400" />
              </div>
              <div className="space-y-2.5">
                {data.bankAccounts.map((ba) => (
                  <div key={ba.id} className="border border-slate-200 rounded-md p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{ba.accountName}</span>
                      <span className="font-mono text-emerald-700 font-semibold">{ba.status}</span>
                    </div>
                    <div className="font-mono text-slate-500 mt-0.5">
                      {ba.bankName} · {ba.accountNumberMasked}
                    </div>
                    <div className="mt-2 font-mono font-semibold text-base tabular-nums text-slate-900">
                      {formatKes(ba.bookBalanceKes)}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Payment Methods &amp; Gateway Channels
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Non-custodial channel registry governed by Finance Approver or Principal.
                  </p>
                </div>
                <CreditCard className="w-4 h-4 text-slate-400" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Method &amp; Description</th>
                      <th className="py-2.5 px-4">Channel Code</th>
                      <th className="py-2.5 px-4">Provider Engine</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Governance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.paymentChannels.map((ch) => (
                      <tr key={ch.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {ch.methodName}
                            {ch.isDefault && (
                              <span className="ml-2 font-mono text-[11px] text-sky-700">
                                DEFAULT
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">{ch.description}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {ch.channelCode} · {ch.channelType}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{ch.providerEngine}</td>
                        <td className="py-3 px-4 font-mono font-semibold">
                          <span
                            className={
                              ch.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                            }
                          >
                            {ch.status}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => handleToggleChannel(ch.id)}
                            className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {ch.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 5: EXPENSES, CREDITORS & SUPPLIER PAYMENTS */}
      {tab === 'payables' && (
        <div className="space-y-6">
          {/* Creditors / Suppliers Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.suppliers.map((sup) => (
              <div key={sup.id} className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                  <span>{sup.category}</span>
                  <span className="text-emerald-700 font-semibold">{sup.status}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{sup.name}</div>
                <div className="text-xs font-mono text-slate-500 mt-0.5">{sup.contactMasked}</div>
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">Owed Balance</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-red-700">
                    {formatKes(sup.owedKes)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Supplier Disbursements &amp; Credited Ledger Entries
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every disbursement reduces creditor balance, updates the school bank account, and posts Dr 2010 / Cr Cash-at-Bank.
                  </p>
                </div>
                <Wallet className="w-4 h-4 text-slate-400" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Supplier</th>
                      <th className="py-2.5 px-4">Against PO / Bill</th>
                      <th className="py-2.5 px-4">Paid From</th>
                      <th className="py-2.5 px-4">EFT / Ref #</th>
                      <th className="py-2.5 px-4 text-right">Amount (KES)</th>
                      <th className="py-2.5 px-4">Journal #</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.supplierPayments.map((sp) => (
                      <tr key={sp.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-mono text-slate-600">{sp.paymentDate}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{sp.supplierName}</td>
                        <td className="py-3 px-4 text-slate-600">{sp.againstRef}</td>
                        <td className="py-3 px-4 text-slate-600">{sp.paidFromAccount}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{sp.reference}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatKes(sp.amountKes)}
                        </td>
                        <td className="py-3 px-4 font-mono text-emerald-700 font-semibold">
                          {sp.journalNo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Record Supplier Payment</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Posts balanced Dr 2010 (Payables) / Cr Bank Asset journal automatically.
                </p>
              </div>
              <form onSubmit={handleRecordSupplierPayment} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Creditor / Supplier
                  </label>
                  <select
                    value={supId}
                    onChange={(e) => setSupId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {data.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (Owed {formatKes(s.owedKes)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Disbursement Bank Account
                  </label>
                  <select
                    value={supBankId}
                    onChange={(e) => setSupBankId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {data.bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} ({formatKes(b.bookBalanceKes)})
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={supAgainstRef}
                  onChange={(e) => setSupAgainstRef(e.target.value)}
                  placeholder="Against PO / Invoice Ref"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={supRef}
                  onChange={(e) => setSupRef(e.target.value)}
                  placeholder="Bank EFT / Cheque Reference"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={supAmount}
                  onChange={(e) => setSupAmount(e.target.value)}
                  placeholder="Amount (KES)"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Record Supplier Payment &amp; Post Journal
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* TAB 6: BOOKKEEPING, CHART OF ACCOUNTS, STATEMENTS, JOURNALS & REFUNDS */}
      {tab === 'ledger' && (
        <div className="space-y-6">
          {/* 5-Class COA Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {(
              [
                { code: '1000', label: 'ASSETS', val: bk.classTotals.ASSETS, color: 'text-slate-900' },
                { code: '2000', label: 'LIABILITIES', val: bk.classTotals.LIABILITIES, color: 'text-amber-700' },
                { code: '3000', label: 'EQUITY', val: bk.classTotals.EQUITY, color: 'text-slate-900' },
                { code: '4000', label: 'REVENUE', val: bk.classTotals.REVENUE, color: 'text-emerald-700' },
                { code: '5000', label: 'EXPENSES', val: bk.classTotals.EXPENSES, color: 'text-red-700' },
              ] as const
            ).map((cls) => (
              <div key={cls.code} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-[11px] font-mono text-slate-500">
                  {cls.code} — {cls.label}
                </div>
                <div className={`mt-1.5 text-base font-bold font-mono tabular-nums ${cls.color}`}>
                  {formatKes(cls.val)}
                </div>
              </div>
            ))}
          </div>

          {/* Searchable Chart of Accounts + Add Account */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Chart of Accounts (5-Class Institutional Ledger)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time account balances rolled forward from opening balances + posted double-entry journals.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={coaSearch}
                    onChange={(e) => setCoaSearch(e.target.value)}
                    placeholder="Filter code or account..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2 px-4">Code</th>
                      <th className="py-2 px-4">Account Name</th>
                      <th className="py-2 px-4">Class</th>
                      <th className="py-2 px-4 text-right">Dr Movement</th>
                      <th className="py-2 px-4 text-right">Cr Movement</th>
                      <th className="py-2 px-4 text-right">Net Balance (KES)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {bk.accounts
                      .filter((acc) => {
                        const q = coaSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          acc.code.toLowerCase().includes(q) ||
                          acc.accountName.toLowerCase().includes(q) ||
                          acc.classification.toLowerCase().includes(q)
                        );
                      })
                      .map((acc) => (
                        <tr key={acc.code} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-4 font-mono text-slate-600">{acc.code}</td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{acc.accountName}</div>
                            <div className="text-[11px] text-slate-500">{acc.description}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">
                            {acc.classification}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                            {acc.debitMovementKes}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                            {acc.creditMovementKes}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatKes(acc.balanceKes)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Add Ledger Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Extend the 5-class chart of accounts (1000 Assets to 5000 Expenses).
                </p>
              </div>
              <form onSubmit={handleAddChartAccount} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    pattern="\d{4}"
                    value={coaCode}
                    onChange={(e) => setCoaCode(e.target.value)}
                    placeholder="4-digit Code (e.g. 5230)"
                    className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                  <select
                    value={coaClass}
                    onChange={(e) => setCoaClass(e.target.value as ChartAccount['classCode'])}
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="1000">1000 · ASSETS</option>
                    <option value="2000">2000 · LIABILITIES</option>
                    <option value="3000">3000 · EQUITY</option>
                    <option value="4000">4000 · REVENUE</option>
                    <option value="5000">5000 · EXPENSES</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={coaName}
                  onChange={(e) => setCoaName(e.target.value)}
                  placeholder="Account Name (e.g. ICT Infrastructure Maintenance)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  value={coaDesc}
                  onChange={(e) => setCoaDesc(e.target.value)}
                  placeholder="Account description"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  Add Account to Chart
                </button>
              </form>
            </section>
          </div>

          {/* Live Trial Balance & Financial Statements */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Live Trial Balance</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Closing Debit vs Credit balances computed live across all Chart of Accounts and posted journals.
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-semibold ${
                    bk.trialBalance.balanced ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {bk.trialBalance.balanced ? 'TRIAL_BALANCE_RECONCILED' : 'OUT_OF_BALANCE'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2 px-4">Code</th>
                      <th className="py-2 px-4">Account</th>
                      <th className="py-2 px-4 text-right">Debit (KES)</th>
                      <th className="py-2 px-4 text-right">Credit (KES)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                    {bk.trialBalance.rows.map((row) => (
                      <tr key={row.code}>
                        <td className="py-2 px-4 text-slate-600">{row.code}</td>
                        <td className="py-2 px-4 font-sans text-slate-900">{row.accountName}</td>
                        <td className="py-2 px-4 text-right text-slate-900">
                          {Number(row.debitKes) > 0 ? row.debitKes : '—'}
                        </td>
                        <td className="py-2 px-4 text-right text-slate-900">
                          {Number(row.creditKes) > 0 ? row.creditKes : '—'}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-semibold border-t border-slate-300">
                      <td className="py-2.5 px-4 font-sans text-slate-900" colSpan={2}>
                        Total Trial Balance
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-900">
                        {formatKes(bk.trialBalance.totalDebitKes)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-900">
                        {formatKes(bk.trialBalance.totalCreditKes)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Income Statement (Term-to-Date)
                </h3>
                <div className="mt-2 space-y-1.5 text-xs border border-slate-200 rounded-md p-3.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Operating Revenue</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      {formatKes(bk.financialStatements.totalRevenueKes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Less Total Operating Expenses</span>
                    <span className="font-mono tabular-nums text-red-700">
                      {formatKes(bk.financialStatements.totalExpensesKes)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex justify-between font-semibold text-slate-900">
                    <span>Net Surplus / (Deficit)</span>
                    <span className="font-mono tabular-nums">
                      {formatKes(bk.financialStatements.netSurplusKes)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Balance Sheet Position</h3>
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      bk.financialStatements.balanceSheetBalanced
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {bk.financialStatements.balanceSheetBalanced ? 'A = L + E' : 'VARIANCE'}
                  </span>
                </div>
                <div className="mt-2 space-y-1.5 text-xs border border-slate-200 rounded-md p-3.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Assets (1000)</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatKes(bk.financialStatements.totalAssetsKes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Liabilities (2000)</span>
                    <span className="font-mono tabular-nums text-amber-700">
                      {formatKes(bk.financialStatements.totalLiabilitiesKes)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100 font-semibold text-slate-900">
                    <span>Equity + Current Surplus</span>
                    <span className="font-mono tabular-nums">
                      {formatKes(bk.financialStatements.totalEquityAndSurplusKes)}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Immutable Double-Entry Journals + Maker-Checker Refunds */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Immutable Double-Entry Ledger Journals (FIN-007 / FIN-014)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Posted journals cannot be edited or deleted; corrections use linked counter-entries.
                  </p>
                </div>
                <BookOpenCheck className="w-4 h-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-200">
                {data.journals.map((j) => (
                  <div key={j.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {j.journalNo} · {j.entryDate} · Source: {j.sourceRef} · {j.status}
                        </div>
                        <div className="text-sm font-medium text-slate-900 mt-0.5">
                          {j.description}
                        </div>
                      </div>
                      <div className="text-xs font-mono text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Balanced ({formatKes(j.totalDebit)})
                      </div>
                    </div>
                    <table className="w-full text-xs border-t border-slate-100">
                      <thead>
                        <tr className="text-slate-500 text-left">
                          <th className="py-1.5 pr-3">Account</th>
                          <th className="py-1.5 px-3 text-right">Debit (KES)</th>
                          <th className="py-1.5 pl-3 text-right">Credit (KES)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50 font-mono tabular-nums">
                        {j.lines.map((ln, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 pr-3 font-sans text-slate-700">
                              <span className="font-mono text-slate-500 mr-1.5">
                                {ln.accountCode}
                              </span>
                              {ln.accountName}
                            </td>
                            <td className="py-1.5 px-3 text-right text-slate-900">{ln.debit}</td>
                            <td className="py-1.5 pl-3 text-right text-slate-900">{ln.credit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-slate-700" />
                  Refund Requests (Maker-Checker SEC-005)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bursar requests refund with evidence; independent Finance Approver decides (TEST-003).
                </p>
              </div>

              <div className="space-y-3">
                {data.refundRequests.map((ref) => (
                  <div
                    key={ref.id}
                    className="border border-slate-200 rounded-md p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold text-slate-900">
                        {ref.sourceReceiptNo}
                      </span>
                      <span
                        className={
                          ref.status === 'APPROVED'
                            ? 'text-emerald-700 font-semibold'
                            : ref.status === 'REJECTED'
                              ? 'text-red-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                        }
                      >
                        {ref.status}
                      </span>
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900">
                      {formatKes(ref.amount)}
                    </div>
                    <div className="text-slate-600">{ref.reason}</div>
                    <div className="text-slate-500 font-mono">
                      Evidence: {ref.evidenceRef} · Maker: {ref.requesterName}
                    </div>
                    {ref.status === 'PENDING_APPROVAL' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleDecideRefund(ref.id, 'APPROVED')}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleDecideRefund(ref.id, 'REJECTED')}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateRefund} className="pt-4 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  Request Refund (Bursar Maker)
                </div>
                <select
                  value={refundReceiptId}
                  onChange={(e) => setRefundReceiptId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {data.receipts.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.receiptNo} ({formatKes(r.amount)})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Amount e.g. 1500.00"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  value={refundEvidence}
                  onChange={(e) => setRefundEvidence(e.target.value)}
                  placeholder="Evidence reference"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Reason"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium border border-slate-900 text-slate-900 rounded-md hover:bg-slate-50"
                >
                  Request Refund
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
