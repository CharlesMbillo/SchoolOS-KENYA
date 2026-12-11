import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { ApiClientError, apiFetch } from '../api/client';
import type { AccessOverviewPayload, AuthSession } from '../types';

export type AccessTab = 'guardians' | 'users' | 'roles';

interface AccessVerificationViewProps {
  session: AuthSession;
  initialTab?: AccessTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function AccessVerificationView({
  session,
  initialTab = 'guardians',
  onNotify,
}: AccessVerificationViewProps) {
  const [tab, setTab] = useState<AccessTab>(initialTab);
  const [data, setData] = useState<AccessOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evidenceInputs, setEvidenceInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAccess() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AccessOverviewPayload>('/api/v1/access/overview');
      setData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to load access control & verification records.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAccess();
  }, [session.user.id, session.tenant.id]);

  async function handleVerifyGuardian(
    learnerId: string,
    guardianId: string,
    authorityStatus: 'VERIFIED' | 'REVOKED',
    fallbackRef: string
  ) {
    const key = `${learnerId}:${guardianId}`;
    const evidenceRef = evidenceInputs[key]?.trim() || fallbackRef;
    try {
      await apiFetch(`/api/v1/access/guardians/${learnerId}/${guardianId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ authorityStatus, evidenceRef }),
      });
      onNotify(
        `Guardian authority updated to ${authorityStatus} (Evidence: ${evidenceRef}).`
      );
      await loadAccess();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Guardian verification action denied.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg || 'Access control overview unavailable.'}
      </div>
    );
  }

  const pendingCount =
    data.guardianVerifications?.filter((g) => g.authorityStatus === 'PENDING_VERIFICATION')
      .length ?? 0;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              {
                id: 'guardians',
                label: `Guardian Verification (${pendingCount} Pending)`,
              },
              { id: 'users', label: `Tenant Users (${data.users.length})` },
              { id: 'roles', label: `RBAC Matrix (${data.totalRoles} Roles)` },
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
          SEC-005 Single-Role Segregation · Every role change &amp; verification is audited
        </div>
      </div>

      {/* TAB 1: GUARDIAN AUTHORITY VERIFICATION */}
      {tab === 'guardians' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Identity &amp; Guardian Authority Verification (LRN-004 / ODPC 2019)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify legal authority evidence before activating guardian pickup, portal access, or consent-gated notifications.
              </p>
            </div>
            <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
          </div>

          {!data.guardianVerifications ? (
            <div className="p-6 text-xs text-red-700">
              Child-sensitive guardian verification records are restricted for {session.user.roleLabel}. Switch to Principal or School Admin to verify guardian documents.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.guardianVerifications.map((gv) => {
                const key = `${gv.learnerId}:${gv.guardianId}`;
                const isPending = gv.authorityStatus === 'PENDING_VERIFICATION';
                return (
                  <div
                    key={key}
                    className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {gv.fullName}
                        </span>
                        <span className="text-slate-500">
                          ({gv.relationship}) · Learner: {gv.learnerName} ({gv.learnerNumber})
                        </span>
                      </div>
                      <div className="text-slate-500 font-mono">
                        {gv.className} · {gv.maskedPhone} · Consent: {gv.consentPurpose}
                      </div>
                      <div className="text-slate-600 font-mono">
                        Evidence Ref: {gv.evidenceRef}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono font-semibold mr-2 ${
                          gv.authorityStatus === 'VERIFIED'
                            ? 'text-emerald-700'
                            : gv.authorityStatus === 'PENDING_VERIFICATION'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {gv.authorityStatus}
                      </span>

                      {isPending && (
                        <>
                          <input
                            type="text"
                            value={evidenceInputs[key] ?? ''}
                            onChange={(e) =>
                              setEvidenceInputs((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                            placeholder="Verified ID / Court Ref..."
                            className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md w-44"
                          />
                          <button
                            onClick={() =>
                              handleVerifyGuardian(
                                gv.learnerId,
                                gv.guardianId,
                                'VERIFIED',
                                'AUTH-EVD-2026-VERIFIED'
                              )
                            }
                            className="px-3 py-1.5 bg-slate-900 text-white rounded-md font-medium hover:bg-slate-800 whitespace-nowrap"
                          >
                            Verify Authority
                          </button>
                        </>
                      )}

                      {gv.authorityStatus === 'VERIFIED' && (
                        <button
                          onClick={() =>
                            handleVerifyGuardian(
                              gv.learnerId,
                              gv.guardianId,
                              'REVOKED',
                              gv.evidenceRef
                            )
                          }
                          className="px-2.5 py-1.5 border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: TENANT USERS & SCOPE */}
      {tab === 'users' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Active Tenant Identities &amp; Scoped Assignments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Each user holds exactly one functional role with explicit school, class, or service-point boundaries.
              </p>
            </div>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Identity</th>
                  <th className="py-2.5 px-4">Assigned Role</th>
                  <th className="py-2.5 px-4">Scope Boundary</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-sm text-slate-900">{u.fullName}</div>
                      <div className="font-mono text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{u.roleLabel}</div>
                      <div className="font-mono text-slate-500">{u.role}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {u.assignedClassIds.length > 0
                        ? `Classes: ${u.assignedClassIds.join(', ')}`
                        : u.assignedServicePointIds.length > 0
                          ? `Service Points: ${u.assignedServicePointIds.join(', ')}`
                          : `${u.schoolIds.length} school(s)`}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                      {u.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: RBAC MATRIX */}
      {tab === 'roles' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Server-Enforced RBAC Role &amp; Permission Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live authorization matrix enforcing maker-checker separation (`finance.prepare` vs `finance.approve`) and child-data protection.
              </p>
            </div>
            <KeyRound className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {data.roleMatrix.map((entry) => (
              <div key={entry.role} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-[200px]">
                  <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
                  <span className="text-sm font-mono font-semibold text-slate-900">
                    {entry.role}
                  </span>
                </div>
                <div className="flex-1 text-xs font-mono text-slate-600 leading-relaxed">
                  {entry.permissions.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
