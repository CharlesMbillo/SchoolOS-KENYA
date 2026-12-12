import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '../api/client';
import type {
  AuthSession,
  ExeatCategory,
  ExeatOverviewPayload,
  ExeatRequestItem,
} from '../types';

export type ExeatTab = 'overview' | 'requests' | 'guardian' | 'gate' | 'overdue';

interface ExeatManagementViewProps {
  session: AuthSession;
  initialTab?: ExeatTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface GateVerificationResult {
  found: boolean;
  exeatRequestId: string;
  referenceCode: string;
  requestVersion: number;
  learnerId: string;
  learnerNumber: string;
  learnerName: string;
  className: string;
  category: ExeatCategory;
  authorizationStatus: string;
  movementStatus: string;
  isOverdue: boolean;
  expectedReturnAt: string;
  guardianConfirmationStatus: 'VERIFIED' | 'PENDING' | 'NOT_REQUIRED';
  collectorVerificationRequired: boolean;
  authorizedCollectorSummary?: string;
  pass: {
    passReference: string;
    status: string;
    validFrom: string;
    validUntil: string;
    requestVersion: number;
  } | null;
  canCheckout: boolean;
  canCheckin: boolean;
}

function formatEatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-KE', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatStatusLabel(raw: string): string {
  return raw
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Deterministic SVG matrix representing an opaque high-entropy pass token (zero PII). */
function OpaqueQrSvg({ token }: { token: string }) {
  const size = 21;
  const cells: Array<{ x: number; y: number }> = [];
  let seed = 2166136261;
  for (let i = 0; i < token.length; i++) {
    seed ^= token.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinder(r, c)) {
        const lr = r >= size - 7 ? r - (size - 7) : r;
        const lc = c >= size - 7 ? c - (size - 7) : c;
        const outer = lr === 0 || lr === 6 || lc === 0 || lc === 6;
        const inner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
        if (outer || inner) cells.push({ x: c, y: r });
      } else {
        const bitHash = Math.imul(seed ^ (r * 31 + c * 17), 2654435761) >>> 0;
        if ((bitHash & 3) === 0 || (bitHash & 5) === 5) {
          cells.push({ x: c, y: r });
        }
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size + 2} ${size + 2}`}
      className="w-28 h-28 bg-white border border-slate-200 rounded p-1 shrink-0"
      aria-label="Opaque encrypted gate pass QR code"
    >
      <rect x={0} y={0} width={size + 2} height={size + 2} fill="#ffffff" />
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + 1}
          y={cell.y + 1}
          width={0.92}
          height={0.92}
          fill="#0f172a"
        />
      ))}
    </svg>
  );
}

export function ExeatManagementView({
  session,
  initialTab = 'overview',
  onNotify,
}: ExeatManagementViewProps) {
  const [tab, setTab] = useState<ExeatTab>(initialTab);
  const [data, setData] = useState<ExeatOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create request form
  const [reqLearnerId, setReqLearnerId] = useState('');
  const [reqCategory, setReqCategory] = useState<ExeatCategory>('WEEKEND_HOME_VISIT');
  const [reqDestination, setReqDestination] = useState('Guardian Residence — Westlands');
  const [reqDepHours, setReqDepHours] = useState('2');
  const [reqRetHours, setReqRetHours] = useState('48');
  const [reqCollectorName, setReqCollectorName] = useState('Wambui Kariuki');
  const [reqCollectorRel, setReqCollectorRel] = useState('Mother');
  const [reqCollectorLast4, setReqCollectorLast4] = useState('4821');
  const [reqSensitiveNote, setReqSensitiveNote] = useState('');

  // Schedule edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDest, setEditDest] = useState('');
  const [editExtraHours, setEditExtraHours] = useState('6');

  // Gate Officer Console state
  const [gateTokenInput, setGateTokenInput] = useState('');
  const [gatePassRefInput, setGatePassRefInput] = useState('');
  const [gateVerify, setGateVerify] = useState<GateVerificationResult | null>(null);
  const [gateCollectorChecked, setGateCollectorChecked] = useState(false);
  const [gateCollectorNote, setGateCollectorNote] = useState('Verified physical national ID');
  const [lastCheckoutIdemKey, setLastCheckoutIdemKey] = useState('');

  // Emergency & Dual-Control Return Correction state
  const [showEmergencyForm, setShowEmergencyForm] = useState(false);
  const [emgLearnerId, setEmgLearnerId] = useState('');
  const [emgReasonCode, setEmgReasonCode] = useState('URGENT_CLINICAL_REFERRAL');
  const [emgDest, setEmgDest] = useState('Nairobi Hospital Emergency');
  const [emgEscort, setEmgEscort] = useState('School Matron');
  const [emgMedicalNote, setEmgMedicalNote] = useState('');

  const [correctionReqId, setCorrectionReqId] = useState('');
  const [correctionAuthorizerId, setCorrectionAuthorizerId] = useState('');
  const [correctionEvidence, setCorrectionEvidence] = useState('GATE-LOG-MANUAL-2026-12');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ExeatOverviewPayload>('/api/v1/exeat/overview');
      setData(res);
      if (res.learners.length > 0) {
        if (!reqLearnerId) setReqLearnerId(res.learners[0].id);
        if (!emgLearnerId) setEmgLearnerId(res.learners[0].id);
      }
      const checkedOut = res.requests.find((r) => r.movementStatus === 'CHECKED_OUT');
      if (checkedOut && !correctionReqId) {
        setCorrectionReqId(checkedOut.id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Unable to load Exeat Management module.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    try {
      const now = Date.now();
      const depIso = new Date(now + Number(reqDepHours || 1) * 3_600_000).toISOString();
      const retIso = new Date(now + Number(reqRetHours || 24) * 3_600_000).toISOString();
      const created = await apiFetch<ExeatRequestItem>('/api/v1/exeat/requests', {
        method: 'POST',
        body: JSON.stringify({
          learnerId: reqLearnerId,
          category: reqCategory,
          destinationSummary: reqDestination,
          expectedDepartureAt: depIso,
          expectedReturnAt: retIso,
          authorizedCollectorName: reqCollectorName,
          authorizedCollectorRelationship: reqCollectorRel,
          authorizedCollectorIdLast4: reqCollectorLast4,
          sensitiveReasonNote: reqSensitiveNote || undefined,
          submitImmediately: true,
        }),
      });
      setReqSensitiveNote('');
      onNotify(`Created ${created.referenceCode} (v1) in Pending Approval.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Failed to create exeat request.',
        'error'
      );
    }
  }

  async function handleStepDecision(
    req: ExeatRequestItem,
    stepOrder: number,
    decision: 'APPROVED' | 'REJECTED'
  ) {
    try {
      const updated = await apiFetch<ExeatRequestItem>(
        `/api/v1/exeat/requests/${req.id}/steps/${stepOrder}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            requestVersion: req.requestVersion,
            note: `${decision} via Exeat workflow preview`,
          }),
        }
      );
      onNotify(
        `${updated.referenceCode} step ${stepOrder} -> ${formatStatusLabel(updated.authorizationStatus)}.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Step decision blocked.',
        'error'
      );
    }
  }

  async function handleMaterialEdit(req: ExeatRequestItem) {
    try {
      const newReturn = new Date(
        Date.parse(req.expectedReturnAt) + Number(editExtraHours || 6) * 3_600_000
      ).toISOString();
      const updated = await apiFetch<ExeatRequestItem>(`/api/v1/exeat/requests/${req.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          expectedReturnAt: newReturn,
          destinationSummary: editDest.trim() || req.destinationSummary,
        }),
      });
      setEditingId(null);
      onNotify(
        `${updated.referenceCode} bumped to v${updated.requestVersion}; prior approvals and active passes superseded.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Unable to update schedule.',
        'error'
      );
    }
  }

  async function handleRevoke(req: ExeatRequestItem) {
    try {
      const updated = await apiFetch<ExeatRequestItem>(`/api/v1/exeat/requests/${req.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Revoked by school leadership before departure' }),
      });
      onNotify(`${updated.referenceCode} revoked before departure; gate pass invalidated.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Unable to revoke exeat.',
        'error'
      );
    }
  }

  async function handleGuardianDecision(
    req: ExeatRequestItem,
    decision: 'CONFIRMED' | 'DECLINED'
  ) {
    try {
      const updated = await apiFetch<ExeatRequestItem>(
        `/api/v1/exeat/requests/${req.id}/guardian-ack`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            requestVersion: req.requestVersion,
            collectorConfirmed: true,
          }),
        }
      );
      onNotify(
        decision === 'CONFIRMED'
          ? `Guardian confirmed ${updated.referenceCode}; single-use hashed QR pass issued.`
          : `Guardian declined ${updated.referenceCode}.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Guardian verification failed.',
        'error'
      );
    }
  }

  async function handleVerifyGate(overrides?: { qrToken?: string; passReference?: string; studentIdScanOnly?: boolean }) {
    try {
      const payload = overrides || {
        qrToken: gateTokenInput || undefined,
        passReference: gatePassRefInput || undefined,
      };
      const result = await apiFetch<GateVerificationResult>('/api/v1/exeat/gate/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setGateVerify(result);
      setGateCollectorChecked(!result.collectorVerificationRequired);
      onNotify(`Verified ${result.referenceCode}: ${formatStatusLabel(result.authorizationStatus)}.`);
    } catch (err) {
      setGateVerify(null);
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Gate verification failed.',
        'error'
      );
    }
  }

  async function handleGateCheckout(replayIdempotencyKey?: string) {
    if (!gateVerify) return;
    try {
      const idemKey = replayIdempotencyKey || `gate-out-${gateVerify.referenceCode}-${Date.now()}`;
      setLastCheckoutIdemKey(idemKey);
      const res = await apiFetch<{ idempotentReplay: boolean; request: ExeatRequestItem }>(
        '/api/v1/exeat/gate/checkout',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idemKey },
          body: JSON.stringify({
            qrToken: gateTokenInput || undefined,
            passReference: gateVerify.pass?.passReference || gateVerify.referenceCode,
            confirmedLearnerId: gateVerify.learnerId,
            collectorVerified: gateCollectorChecked,
            collectorVerificationNote: gateCollectorNote,
            idempotencyKey: idemKey,
          }),
        }
      );
      onNotify(
        res.idempotentReplay
          ? `Idempotent replay acknowledged safely for ${res.request.referenceCode} (no duplicate departure event).`
          : `Gate check-out recorded for ${res.request.learnerName} (${res.request.referenceCode}).`
      );
      await loadAll();
      await handleVerifyGate({ passReference: res.request.referenceCode });
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Gate checkout rejected.',
        'error'
      );
    }
  }

  async function handleGateCheckin(reqId: string, learnerId: string, refCode: string) {
    try {
      await apiFetch<ExeatRequestItem>('/api/v1/exeat/gate/checkin', {
        method: 'POST',
        body: JSON.stringify({
          exeatRequestId: reqId,
          confirmedLearnerId: learnerId,
        }),
      });
      onNotify(`Gate return verified for ${refCode}; boarding accountability restored to Resident.`);
      await loadAll();
      if (gateVerify?.exeatRequestId === reqId) {
        await handleVerifyGate({ passReference: refCode });
      }
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Gate return failed.',
        'error'
      );
    }
  }

  async function handleDualControlCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!correctionReqId) return;
    try {
      const updated = await apiFetch<ExeatRequestItem>(
        `/api/v1/exeat/requests/${correctionReqId}/return-correction`,
        {
          method: 'POST',
          body: JSON.stringify({
            secondaryAuthorizerUserId: correctionAuthorizerId,
            evidenceRef: correctionEvidence,
          }),
        }
      );
      onNotify(`Compensating RETURN_CORRECTION recorded on ${updated.referenceCode}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Return correction blocked.',
        'error'
      );
    }
  }

  async function handleCreateEmergency(e: React.FormEvent) {
    e.preventDefault();
    try {
      const retIso = new Date(Date.now() + 24 * 3_600_000).toISOString();
      const created = await apiFetch<ExeatRequestItem>('/api/v1/exeat/emergency-release', {
        method: 'POST',
        body: JSON.stringify({
          learnerId: emgLearnerId,
          emergencyReasonCode: emgReasonCode,
          destinationSummary: emgDest,
          expectedReturnAt: retIso,
          escortName: emgEscort,
          sensitiveMedicalNote: emgMedicalNote || undefined,
        }),
      });
      setEmgMedicalNote('');
      setShowEmergencyForm(false);
      onNotify(
        `Emergency release ${created.referenceCode} authorized; post-event Principal review flagged.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Emergency release rejected.',
        'error'
      );
    }
  }

  async function handleReviewEmergency(reqId: string) {
    try {
      const updated = await apiFetch<ExeatRequestItem>(
        `/api/v1/exeat/emergency-release/${reqId}/review`,
        { method: 'POST' }
      );
      onNotify(`Emergency release ${updated.referenceCode} post-event review completed.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Emergency review blocked.',
        'error'
      );
    }
  }

  async function handleAckEscalation(escId: string) {
    try {
      await apiFetch(`/api/v1/exeat/escalations/${escId}/acknowledge`, { method: 'POST' });
      onNotify('Overdue escalation acknowledged.');
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Unable to acknowledge.',
        'error'
      );
    }
  }

  async function handleResolveEscalation(escId: string) {
    try {
      await apiFetch(`/api/v1/exeat/escalations/${escId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote: 'Verified student return & custody check.' }),
      });
      onNotify('Overdue escalation resolved.');
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? err.apiError.message : 'Cannot resolve escalation yet.',
        'error'
      );
    }
  }

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-500">
        Loading Student Welfare &amp; Exeat Management console...
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-5 text-sm text-red-800 flex items-center justify-between gap-4">
        <span>{errorMsg || 'Failed to load Exeat overview.'}</span>
        <button
          onClick={() => void loadAll()}
          className="px-3 py-1.5 text-xs font-medium bg-white border border-red-200 rounded hover:bg-red-100"
        >
          Retry
        </button>
      </div>
    );
  }

  const activePassRequests = data.requests.filter((r) =>
    r.gatePasses.some((p) => p.status === 'ACTIVE')
  );
  const checkedOutRequests = data.requests.filter((r) => r.movementStatus === 'CHECKED_OUT');
  const pendingGuardianRequests = data.requests.filter(
    (r) =>
      r.authorizationStatus === 'PENDING_GUARDIAN_CONFIRMATION' ||
      r.guardianAcknowledgements.length > 0 ||
      r.notifications.length > 0
  );

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
            <span>Student Welfare</span>
            <span aria-hidden="true">/</span>
            <span>Boarding Management</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-700">Exeat Management</span>
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mt-1">
            Exeat Authorization, Guardian Verification &amp; Gate Accountability
          </h1>
          <p className="text-xs text-slate-600 mt-1 max-w-3xl">
            Every student departure and return is bound to an immutable request version, authenticated guardian confirmation where required, a single-use hashed gate pass, and boarding reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowEmergencyForm((v) => !v)}
            className="px-3 py-2 text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 rounded-md hover:bg-amber-100 transition-colors"
          >
            Emergency Break-Glass
          </button>
          <button
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Operational KPI Strip (Tabular Numerals, No Fake Scoreboards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Currently Out', value: data.metrics.currentlyOut, target: 'gate' as ExeatTab },
          { label: 'Due Back Today', value: data.metrics.dueBackToday, target: 'overview' as ExeatTab },
          { label: 'Overdue Returns', value: data.metrics.overdue, target: 'overdue' as ExeatTab },
          { label: 'Pending Approvals', value: data.metrics.pendingApprovals, target: 'requests' as ExeatTab },
          { label: 'Guardian Ack Pending', value: data.metrics.pendingGuardianConfirmation, target: 'guardian' as ExeatTab },
          { label: 'Emergency Review', value: data.metrics.emergencyPendingReview, target: 'requests' as ExeatTab },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => setTab(kpi.target)}
            className="text-left bg-white border border-slate-200 rounded-lg p-3.5 hover:border-slate-300 transition-colors"
          >
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Emergency Break-Glass Panel */}
      {showEmergencyForm && (
        <form
          onSubmit={(e) => void handleCreateEmergency(e)}
          className="bg-amber-50/70 border border-amber-300 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Emergency Break-Glass Release Authorization
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Bypasses standard multi-stage pre-approval only with a documented emergency reason, designated escort, and mandatory independent post-event review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEmergencyForm(false)}
              className="text-xs text-slate-600 hover:text-slate-900 underline"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Learner</label>
              <select
                value={emgLearnerId}
                onChange={(e) => setEmgLearnerId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                {data.learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.firstName} {l.lastName} ({l.learnerNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Emergency Reason Code
              </label>
              <input
                value={emgReasonCode}
                onChange={(e) => setEmgReasonCode(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Designated Escort
              </label>
              <input
                value={emgEscort}
                onChange={(e) => setEmgEscort(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Operational Destination Summary
              </label>
              <input
                value={emgDest}
                onChange={(e) => setEmgDest(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Restricted Clinical Note (Isolated)
              </label>
              <input
                value={emgMedicalNote}
                onChange={(e) => setEmgMedicalNote(e.target.value)}
                placeholder="Never exposed to Gate Console"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              Authorize Emergency Release &amp; Issue Pass
            </button>
          </div>
        </form>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
        {(
          [
            { id: 'overview', label: 'Accountability & Policies' },
            { id: 'requests', label: 'Requests & Multi-Stage Approvals' },
            { id: 'guardian', label: 'Guardian Verification' },
            { id: 'gate', label: 'Gate Officer Console' },
            { id: 'overdue', label: 'Overdue Monitoring' },
          ] as Array<{ id: ExeatTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ACCOUNTABILITY & POLICIES */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Boarding Presence &amp; Movement Reconciliation
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Derived directly from append-only Exeat movement events so dormitory attendance and gate movement records stay consistent without creating synthetic attendance rows.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Learner</th>
                    <th className="py-2 pr-4 font-medium">Dormitory &amp; Bed</th>
                    <th className="py-2 pr-4 font-medium">Accountability Status</th>
                    <th className="py-2 pr-4 font-medium">Active Exeat</th>
                    <th className="py-2 font-medium">Expected Return</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.reconciliation.map((row) => (
                    <tr key={row.learnerId}>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-slate-900">{row.learnerName}</div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {row.learnerNumber} · {row.className}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700">
                        {row.dormitoryName} · {row.bedNumber}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="font-medium text-slate-900">
                          {formatStatusLabel(row.accountabilityStatus)}
                        </span>
                        {row.isOverdue && (
                          <span className="ml-2 text-red-700 font-medium">· Overdue</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700">
                        {row.activeExeatRef || '—'}
                      </td>
                      <td className="py-2.5 font-mono tabular-nums text-slate-600">
                        {formatEatDateTime(row.expectedReturnAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                School-Level Exeat Policy Configuration
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Configurable routes enforce non-self-approval, distinct multi-stage officers, and per-request guardian confirmation rules.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.policies.map((pol) => (
                <div key={pol.id} className="border border-slate-200 rounded-md p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-sm text-slate-900">{pol.categoryLabel}</div>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      Policy v{pol.policyVersion}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Route: {pol.approvalRoute.map((s) => s.roleLabel).join(' -> ')}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                      Guardian Ack: {pol.guardianConfirmationRequired ? 'Mandatory' : 'Optional'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Collector Check: {pol.collectorVerificationRequired ? 'Required' : 'Optional'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Pass Window: {pol.passValidityMinutes} min</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: REQUESTS & MULTI-STAGE APPROVALS */}
      {tab === 'requests' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleCreateRequest(e)}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                New Exeat Request (Versioned Lifecycle)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Creates v1 with ordered approval stages. The requester is automatically blocked from self-approving any stage.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Learner</label>
                <select
                  value={reqLearnerId}
                  onChange={(e) => setReqLearnerId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.firstName} {l.lastName} ({l.className})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={reqCategory}
                  onChange={(e) => setReqCategory(e.target.value as ExeatCategory)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="WEEKEND_HOME_VISIT">Weekend / Home Visit</option>
                  <option value="MEDICAL">Medical Visit</option>
                  <option value="OFFICIAL_ASSIGNMENT">Official Assignment</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Operational Destination
                </label>
                <input
                  value={reqDestination}
                  onChange={(e) => setReqDestination(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Departure Offset (Hours from Now)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={reqDepHours}
                  onChange={(e) => setReqDepHours(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Return Offset (Hours from Now)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={reqRetHours}
                  onChange={(e) => setReqRetHours(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Authorized Collector Name
                </label>
                <input
                  value={reqCollectorName}
                  onChange={(e) => setReqCollectorName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Collector Relationship
                </label>
                <input
                  value={reqCollectorRel}
                  onChange={(e) => setReqCollectorRel(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Collector ID Last 4 Digits
                </label>
                <input
                  value={reqCollectorLast4}
                  maxLength={4}
                  onChange={(e) => setReqCollectorLast4(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Restricted Medical / Welfare Note
                </label>
                <input
                  value={reqSensitiveNote}
                  onChange={(e) => setReqSensitiveNote(e.target.value)}
                  placeholder="Optional · isolated from Gate & SMS"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Submit Exeat Request
              </button>
            </div>
          </form>

          {/* Exeat Request Ledger */}
          <div className="space-y-4">
            {data.requests.map((req) => {
              const activeSteps = req.approvalSteps.filter(
                (s) => s.requestVersion === req.requestVersion
              );
              const activePass = req.gatePasses.find((p) => p.status === 'ACTIVE');

              return (
                <article
                  key={req.id}
                  className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {req.referenceCode} — {req.learnerName}
                        </h3>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          v{req.requestVersion}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        <span>{req.className}</span>
                        <span aria-hidden="true">·</span>
                        <span>{req.dormitoryName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatStatusLabel(req.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Destination: {req.destinationSummary}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        Depart: {formatEatDateTime(req.expectedDepartureAt)} · Expected Return:{' '}
                        {formatEatDateTime(req.expectedReturnAt)}
                      </div>
                    </div>

                    <div className="text-xs space-y-1 lg:text-right shrink-0">
                      <div className="font-medium text-slate-900">
                        Authorization: {formatStatusLabel(req.authorizationStatus)}
                      </div>
                      <div className="text-slate-700">
                        Movement: {formatStatusLabel(req.movementStatus)}
                        {req.isOverdue && (
                          <span className="ml-1.5 font-semibold text-red-700">
                            (Overdue — Unreturned)
                          </span>
                        )}
                      </div>
                      {activePass && (
                        <div className="font-mono text-emerald-800">
                          Active Pass: {activePass.passReference}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sensitive reason confidentiality notice */}
                  {req.sensitiveReasonNote && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs text-slate-700 flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-medium text-slate-900">
                          Restricted Welfare / Clinical Detail:{' '}
                        </span>
                        <span>{req.sensitiveReasonNote}</span>
                      </div>
                    </div>
                  )}

                  {/* Multi-stage Approval Steps */}
                  {activeSteps.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <div className="text-xs font-medium text-slate-700">
                        Approval Stages (Version {req.requestVersion} · Requested by{' '}
                        {req.requesterName})
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeSteps.map((step) => {
                          const isNextPending =
                            req.authorizationStatus === 'PENDING_APPROVAL' &&
                            step.decision === 'PENDING' &&
                            !activeSteps.some(
                              (other) =>
                                other.stepOrder < step.stepOrder && other.decision === 'PENDING'
                            );
                          const isSelf = session.user.id === step.requesterUserId;
                          return (
                            <div
                              key={step.id}
                              className="border border-slate-200 rounded-md p-3 flex flex-col justify-between gap-2"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-slate-900">
                                    Stage {step.stepOrder}: {step.requiredRoleLabel}
                                  </span>
                                  <span className="font-mono text-slate-600">
                                    {formatStatusLabel(step.decision)}
                                  </span>
                                </div>
                                {step.approverName && (
                                  <div className="text-xs text-slate-500 mt-1">
                                    {step.approverName} · {formatEatDateTime(step.decidedAt)}
                                  </div>
                                )}
                              </div>

                              {isNextPending && (
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleStepDecision(req, step.stepOrder, 'APPROVED')}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                                  >
                                    {isSelf ? 'Approve (Self-Approval Blocked)' : 'Approve Stage'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleStepDecision(req, step.stepOrder, 'REJECTED')}
                                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Emergency review action */}
                  {req.isEmergency && req.emergencyReviewStatus === 'PENDING_REVIEW' && (
                    <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-3 text-xs">
                      <span className="text-amber-900 font-medium">
                        Emergency Release ({req.emergencyReasonCode}) awaits independent Principal review.
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleReviewEmergency(req.id)}
                        className="px-3 py-1.5 font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                      >
                        Complete Post-Event Review
                      </button>
                    </div>
                  )}

                  {/* Controls: Material Schedule Edit & Pre-Departure Revoke */}
                  {req.movementStatus === 'NOT_DEPARTED' &&
                    (req.authorizationStatus === 'PENDING_APPROVAL' ||
                      req.authorizationStatus === 'PENDING_GUARDIAN_CONFIRMATION' ||
                      req.authorizationStatus === 'APPROVED') && (
                      <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(editingId === req.id ? null : req.id);
                              setEditDest(req.destinationSummary);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Edit Schedule (Tests Version Invalidation)</span>
                          </button>

                          {req.authorizationStatus === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => void handleRevoke(req)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-300 text-red-700 rounded hover:bg-red-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Revoke Before Departure</span>
                            </button>
                          )}
                        </div>

                        {activePass && (
                          <button
                            type="button"
                            onClick={() => {
                              setGateTokenInput(activePass.opaqueQrToken);
                              setGatePassRefInput(activePass.passReference);
                              setTab('gate');
                              void handleVerifyGate({ qrToken: activePass.opaqueQrToken });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Open in Gate Console</span>
                          </button>
                        )}
                      </div>
                    )}

                  {editingId === req.id && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-3 flex flex-wrap items-end gap-3">
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Updated Destination
                        </label>
                        <input
                          value={editDest}
                          onChange={(e) => setEditDest(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div className="w-40">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Extend Return (+Hours)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={168}
                          value={editExtraHours}
                          onChange={(e) => setEditExtraHours(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleMaterialEdit(req)}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                      >
                        Save &amp; Bump to v{req.requestVersion + 1}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: GUARDIAN VERIFICATION (NOTIFICATION vs DELIVERY vs ACKNOWLEDGMENT) */}
      {tab === 'guardian' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Three-Record Guardian Verification Architecture
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              An SMS delivery receipt never approves an exeat. Notification dispatch, provider delivery evidence, and authenticated guardian confirmation tied to the exact request version remain three separate records. Current signed-in persona:{' '}
              <span className="font-medium text-slate-900">{session.user.fullName}</span>.
            </p>
          </div>

          {pendingGuardianRequests.map((req) => (
            <div
              key={req.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {req.referenceCode} — {req.learnerName} (v{req.requestVersion})
                  </h3>
                  <div className="text-xs text-slate-500">
                    {formatStatusLabel(req.category)} · Return: {formatEatDateTime(req.expectedReturnAt)}
                  </div>
                </div>
                <div className="text-xs font-medium text-slate-900">
                  {formatStatusLabel(req.authorizationStatus)}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Notification */}
                <div className="border border-slate-200 rounded-md p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">
                    1. Notification Dispatch
                  </div>
                  {req.notifications.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Dispatches once staff approval steps complete.
                    </div>
                  ) : (
                    req.notifications.map((n) => (
                      <div key={n.id} className="text-xs text-slate-600 space-y-1">
                        <div>
                          Channel: {n.channel} · Consent:{' '}
                          {n.consentVerified ? 'Verified' : 'Missing'}
                        </div>
                        <div className="text-slate-500">{n.payloadSummary}</div>
                      </div>
                    ))
                  )}
                </div>

                {/* 2. Delivery Evidence */}
                <div className="border border-slate-200 rounded-md p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">
                    2. Provider Delivery Evidence
                  </div>
                  {req.notifications.length === 0 ? (
                    <div className="text-xs text-slate-500">No carrier receipt recorded yet.</div>
                  ) : (
                    req.notifications.map((n) => (
                      <div key={n.id} className="text-xs text-slate-600 space-y-1">
                        <div className="font-mono text-slate-800">
                          {n.deliveryStatus} · {n.providerMessageRef || '—'}
                        </div>
                        <div className="text-slate-500">
                          Receipt: {formatEatDateTime(n.deliveryReceiptAt)}
                        </div>
                        <div className="text-amber-800 font-medium">
                          Delivery receipt only — does not authorize departure
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* 3. Authenticated Guardian Acknowledgment */}
                <div className="border border-slate-200 rounded-md p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    3. Authenticated Guardian Acknowledgment
                  </div>
                  {req.guardianAcknowledgements.length > 0 ? (
                    req.guardianAcknowledgements.map((ack) => (
                      <div key={ack.id} className="text-xs text-slate-700 space-y-1">
                        <div className="font-medium text-emerald-800">
                          {ack.decision} (v{ack.requestVersion}) by {ack.guardianName}
                        </div>
                        <div className="text-slate-500">
                          {ack.verificationChannel} · Authority: {ack.custodyAuthorityStatus}
                        </div>
                        <div className="font-mono text-slate-500 tabular-nums">
                          {formatEatDateTime(ack.acknowledgedAt)}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs text-slate-600">
                        Awaiting explicit confirmation from verified guardian for v{req.requestVersion}.
                      </div>
                      {req.authorizationStatus === 'PENDING_GUARDIAN_CONFIRMATION' && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleGuardianDecision(req, 'CONFIRMED')}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                          >
                            {session.user.role === 'PARENT'
                              ? 'Confirm Exeat Request'
                              : 'Confirm (Requires Parent Persona)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleGuardianDecision(req, 'DECLINED')}
                            className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: GATE OFFICER CONSOLE */}
      {tab === 'gate' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Scan & Verify Controls */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Gate Verification</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Scan an opaque QR pass token or enter an Exeat reference. A student ID scan alone never authorizes departure.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opaque QR Token (SHA-256 verified on server)
                  </label>
                  <input
                    value={gateTokenInput}
                    onChange={(e) => setGateTokenInput(e.target.value)}
                    placeholder="EXPASS-..."
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Or Enter Exeat / Pass Reference
                  </label>
                  <input
                    value={gatePassRefInput}
                    onChange={(e) => setGatePassRefInput(e.target.value)}
                    placeholder="EX-2026-000124"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVerifyGate()}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                  >
                    Verify Gate Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVerifyGate({ studentIdScanOnly: true })}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
                  >
                    Test Student-ID-Only Scan
                  </button>
                </div>
              </div>

              {/* Active Demo Passes quick-load */}
              {activePassRequests.length > 0 && (
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <div className="text-xs font-medium text-slate-700">
                    Active Issued QR Passes (Ready at Gate)
                  </div>
                  {activePassRequests.map((req) => {
                    const p = req.gatePasses.find((gp) => gp.status === 'ACTIVE')!;
                    return (
                      <div
                        key={p.id}
                        className="border border-slate-200 rounded-md p-3 flex items-center gap-3"
                      >
                        <OpaqueQrSvg token={p.opaqueQrToken} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {req.referenceCode} · {req.learnerName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            Token: {p.opaqueQrToken}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            SHA-256: {p.tokenHash.slice(0, 20)}...
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setGateTokenInput(p.opaqueQrToken);
                              setGatePassRefInput(p.passReference);
                              void handleVerifyGate({ qrToken: p.opaqueQrToken });
                            }}
                            className="mt-1 px-2.5 py-1 text-xs font-medium border border-slate-300 text-slate-800 rounded hover:bg-slate-50"
                          >
                            Load &amp; Verify Pass
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Minimal Gate Officer Result & Check-Out / Check-In */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">Gate Officer Console Result</h2>

              {!gateVerify ? (
                <div className="border border-dashed border-slate-200 rounded-md p-8 text-center text-xs text-slate-500">
                  Verify an opaque QR pass token or reference on the left to inspect authorization, guardian confirmation, collector identity, and record movement events.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border border-slate-200 rounded-md p-4">
                    <div>
                      <div className="text-[11px] text-slate-500">Exeat Reference</div>
                      <div className="text-sm font-semibold font-mono text-slate-900">
                        {gateVerify.referenceCode} (v{gateVerify.requestVersion})
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Learner</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {gateVerify.learnerName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {gateVerify.learnerNumber} · {gateVerify.className}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Approval Status</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {formatStatusLabel(gateVerify.authorizationStatus)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Guardian Confirmation</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {formatStatusLabel(gateVerify.guardianConfirmationStatus)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Movement State</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {formatStatusLabel(gateVerify.movementStatus)}
                        {gateVerify.isOverdue ? ' (Overdue)' : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Expected Return</div>
                      <div className="text-xs font-mono text-slate-800 tabular-nums mt-0.5">
                        {formatEatDateTime(gateVerify.expectedReturnAt)}
                      </div>
                    </div>
                  </div>

                  {gateVerify.authorizedCollectorSummary && (
                    <div className="text-xs text-slate-700 border border-slate-200 rounded-md p-3">
                      <span className="font-medium text-slate-900">Authorized Collector: </span>
                      <span>{gateVerify.authorizedCollectorSummary}</span>
                    </div>
                  )}

                  {gateVerify.canCheckout && (
                    <div className="border border-slate-200 rounded-md p-4 space-y-3 bg-slate-50">
                      {gateVerify.collectorVerificationRequired && (
                        <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={gateCollectorChecked}
                            onChange={(e) => setGateCollectorChecked(e.target.checked)}
                          />
                          <span>
                            I have physically verified the authorized collector&apos;s identity at the gate.
                          </span>
                        </label>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Gate Verification Note
                        </label>
                        <input
                          value={gateCollectorNote}
                          onChange={(e) => setGateCollectorNote(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleGateCheckout()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Authorize &amp; Record Check-Out</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {lastCheckoutIdemKey && gateVerify.movementStatus === 'CHECKED_OUT' && (
                    <div className="flex items-center justify-between gap-3 border border-slate-200 rounded-md p-3 text-xs">
                      <span className="text-slate-600">
                        Test atomic idempotency replay with the same gate submission key:
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleGateCheckout(lastCheckoutIdemKey)}
                        className="px-3 py-1.5 font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-50 shrink-0"
                      >
                        Replay Same Idempotency-Key
                      </button>
                    </div>
                  )}

                  {gateVerify.canCheckin && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleGateCheckin(
                          gateVerify.exeatRequestId,
                          gateVerify.learnerId,
                          gateVerify.referenceCode
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-800 text-white rounded-md hover:bg-emerald-900"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Verify Return &amp; Record Gate Check-In</span>
                    </button>
                  )}
                </div>
              )}

              {/* Quick Check-in for Currently Checked-Out Boarders + Dual Control Return Correction */}
              {checkedOutRequests.length > 0 && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-900">
                    Currently Checked-Out Students (Awaiting Return Check-In)
                  </div>
                  {checkedOutRequests.map((req) => (
                    <div
                      key={req.id}
                      className="border border-slate-200 rounded-md p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900">
                          {req.referenceCode} · {req.learnerName} ({req.className})
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          Checked out: {formatEatDateTime(req.checkedOutAt)} · Expected Return:{' '}
                          {formatEatDateTime(req.expectedReturnAt)}
                          {req.isOverdue && (
                            <span className="ml-1.5 text-red-700 font-semibold">· Overdue</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleGateCheckin(req.id, req.learnerId, req.referenceCode)
                        }
                        className="px-3 py-1.5 font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                      >
                        Record Gate Return
                      </button>
                    </div>
                  ))}

                  {/* Dual-Control Return Correction */}
                  <form
                    onSubmit={(e) => void handleDualControlCorrection(e)}
                    className="border border-slate-200 rounded-md p-4 bg-slate-50 space-y-3"
                  >
                    <div className="text-xs font-semibold text-slate-900">
                      Dual-Control Return Correction (Compensating Event Only)
                    </div>
                    <p className="text-xs text-slate-600">
                      Administrators cannot directly flip a checked-out learner to returned. When a physical return scan was missed, two distinct officers must co-authorize a compensating event.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={correctionReqId}
                        onChange={(e) => setCorrectionReqId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                      >
                        {checkedOutRequests.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.referenceCode} · {r.learnerName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={correctionAuthorizerId}
                        onChange={(e) => setCorrectionAuthorizerId(e.target.value)}
                        required
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                      >
                        <option value="">Select Secondary Authorizer...</option>
                        <option value="u-a-teacher">Peter Kamau (Class Teacher)</option>
                        <option value="u-a-soc">Faith Chebet (Boarding / SOC)</option>
                        <option value="u-a-principal">Dr. Grace Wanjiku (Principal)</option>
                      </select>
                      <input
                        value={correctionEvidence}
                        onChange={(e) => setCorrectionEvidence(e.target.value)}
                        placeholder="Evidence ref"
                        required
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded hover:bg-slate-100"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Submit Dual-Control Return Correction</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* Immutable Movement Event Log */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Append-Only Movement Events Ledger
              </h3>
              <span className="text-xs text-slate-500">
                Immutable events · compensating corrections preserve original checkout history
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Exeat &amp; Learner</th>
                    <th className="py-2 pr-4 font-medium">Event Type</th>
                    <th className="py-2 pr-4 font-medium">Capture Mode</th>
                    <th className="py-2 pr-4 font-medium">Recorded By</th>
                    <th className="py-2 pr-4 font-medium">Idempotency Key</th>
                    <th className="py-2 font-medium">Occurred At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.requests
                    .flatMap((r) =>
                      r.movementEvents.map((ev) => ({
                        refCode: r.referenceCode,
                        learnerName: r.learnerName,
                        ev,
                      }))
                    )
                    .map(({ refCode, learnerName, ev }) => (
                      <tr key={ev.id}>
                        <td className="py-2 pr-4 font-medium text-slate-900">
                          {refCode} · {learnerName}
                        </td>
                        <td className="py-2 pr-4 font-mono text-slate-800">{ev.eventType}</td>
                        <td className="py-2 pr-4 text-slate-600">{formatStatusLabel(ev.captureMode)}</td>
                        <td className="py-2 pr-4 text-slate-700">
                          {ev.recordedByName}
                          {ev.secondaryAuthorizerName
                            ? ` + ${ev.secondaryAuthorizerName}`
                            : ''}
                        </td>
                        <td className="py-2 pr-4 font-mono text-slate-500">{ev.idempotencyKey}</td>
                        <td className="py-2 font-mono tabular-nums text-slate-600">
                          {formatEatDateTime(ev.occurredAt)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: OVERDUE MONITORING & ADR-013 OUTAGE GOVERNANCE */}
      {tab === 'overdue' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tracked Overdue Escalations
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Overdue status is dynamically calculated while movement status remains Checked Out. Escalations remain open until explicitly acknowledged and resolved following a verified return.
              </p>
            </div>

            {data.escalations.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No overdue escalations recorded.</div>
            ) : (
              <div className="space-y-3">
                {data.escalations.map((esc) => (
                  <div
                    key={esc.id}
                    className="border border-slate-200 rounded-md p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          {esc.referenceCode} — {esc.learnerName} ({esc.className})
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {esc.dormitoryName} · Assigned Officer: {esc.assignedOfficerName} · Level{' '}
                        {esc.escalationLevel}
                      </div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        Expected Return: {formatEatDateTime(esc.expectedReturnAt)} · Detected:{' '}
                        {formatEatDateTime(esc.detectedAt)}
                      </div>
                      {esc.resolutionNote && (
                        <div className="text-xs text-emerald-800">
                          Resolution: {esc.resolutionNote} ({esc.resolvedByName})
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="text-xs font-mono text-slate-700 mr-2">
                        Status: {formatStatusLabel(esc.status)}
                      </span>
                      {esc.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => void handleAckEscalation(esc.id)}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-800 rounded hover:bg-slate-50"
                        >
                          Acknowledge
                        </button>
                      )}
                      {esc.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => void handleResolveEscalation(esc.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800"
                        >
                          Resolve Escalation
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-slate-700" />
              <span>Offline &amp; Outage Fail-Closed Boundary (ADR-013 Alignment)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Consistent with ADR-013 (restricting offline browser data strictly to attendance capture; pending formal repository location verification), this module maintains zero offline browser cache for exeat approvals or passes. During internet or Identity Provider outages, ordinary electronic gate check-out fails closed and transitions to the dual-signed Emergency Paper-Register procedure with supervised post-outage reconciliation.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
