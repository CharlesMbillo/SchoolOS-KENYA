import { useEffect, useState } from 'react';
import { Save, Settings, ShieldCheck } from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type { AuthSession, TenantSettings } from '../types';

interface SystemSettingsViewProps {
  session: AuthSession;
  scrollSection?: { id: string; seq: number } | null;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SystemSettingsView({ session, scrollSection, onNotify }: SystemSettingsViewProps) {
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [academicYear, setAcademicYear] = useState('2026');
  const [termName, setTermName] = useState('Term 3 — 2026');
  const [termStartDate, setTermStartDate] = useState('2026-09-01');
  const [termEndDate, setTermEndDate] = useState('2026-11-27');
  const [dsfcCutoffTime, setDsfcCutoffTime] = useState('17:00 EAT');
  const [carryForwardMaxHours, setCarryForwardMaxHours] = useState('24');
  const [gradingRulesVersion, setGradingRulesVersion] = useState('CBE-2026.3');
  const [aiDefaultEnabled, setAiDefaultEnabled] = useState(false);

  async function loadSettings() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<TenantSettings>('/api/v1/settings');
      setSettings(res);
      setAcademicYear(res.academicYear);
      setTermName(res.termName);
      setTermStartDate(res.termStartDate);
      setTermEndDate(res.termEndDate);
      setDsfcCutoffTime(res.dsfcCutoffTime);
      setCarryForwardMaxHours(String(res.carryForwardMaxHours));
      setGradingRulesVersion(res.gradingRulesVersion);
      setAiDefaultEnabled(res.aiDefaultEnabled);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Unable to load tenant system settings.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSettings();
  }, [session.user.id, session.tenant.id]);

  useEffect(() => {
    if (!scrollSection || loading) return;
    document
      .getElementById(scrollSection.id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scrollSection, loading]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<TenantSettings>('/api/v1/settings', {
        method: 'PUT',
        body: JSON.stringify({
          academicYear,
          termName,
          termStartDate,
          termEndDate,
          dsfcCutoffTime,
          carryForwardMaxHours: Number(carryForwardMaxHours),
          gradingRulesVersion,
          aiDefaultEnabled,
        }),
      });
      setSettings(updated);
      onNotify('Tenant academic term & governance settings saved and audited.');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Settings update denied.';
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !settings) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg || 'Settings unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Tenant Configuration &amp; Academic Governance:
            </span>{' '}
            Modifying active term dates, DSFC cutoffs, or CBE grading rule versions requires Principal or School Admin privileges and records a before/after audit entry.
          </div>
        </div>
        <div className="text-xs font-mono text-slate-500">
          Updated by {settings.updatedBy} · {formatUtcTime(settings.updatedAt)}
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        <section id="settings-term" className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 scroll-mt-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Academic Session &amp; Term Setup
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Synchronized across Dashboard headers, Assessment papers, and Fee schedules.
              </p>
            </div>
            <Settings className="w-4 h-4 text-slate-400" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Academic Year
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Active Term Label
              </label>
              <input
                type="text"
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Term Start Date
              </label>
              <input
                type="date"
                value={termStartDate}
                onChange={(e) => setTermStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Term End Date
              </label>
              <input
                type="date"
                value={termEndDate}
                onChange={(e) => setTermEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
          </div>
        </section>

        <section id="settings-governance" className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 scroll-mt-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Financial Close (DSFC), Grading &amp; AI Policy
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforces daily close cutoffs, reproducible grading rules, and §13 AI defaults.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                DSFC Daily Close Cutoff
              </label>
              <input
                type="text"
                value={dsfcCutoffTime}
                onChange={(e) => setDsfcCutoffTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Exception Carry-Forward Ceiling (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={carryForwardMaxHours}
                onChange={(e) => setCarryForwardMaxHours(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CBE Grading Rules Version
              </label>
              <input
                type="text"
                value={gradingRulesVersion}
                onChange={(e) => setGradingRulesVersion(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={aiDefaultEnabled}
                  onChange={(e) => setAiDefaultEnabled(e.target.checked)}
                />
                Allow Virtual Assistant External AI by default (§13)
              </label>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Settings...' : 'Save Tenant Configuration'}</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
