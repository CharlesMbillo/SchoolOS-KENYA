import { useEffect, useState } from 'react';
import { DataPrivacyAuditWidget } from './DataPrivacyAuditWidget';
import { OverviewSocView } from './OverviewSocView';
import { GrcAuditAiView } from './GrcAuditAiView';
import type { AuthSession } from '../types';

export type SocGrcTab = 'soc' | 'privacy' | 'ai' | 'audit' | 'grc' | 'prd';

interface SocGrcViewProps {
  session: AuthSession;
  initialTab?: SocGrcTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SocGrcView({
  session,
  initialTab = 'soc',
  onNotify,
}: SocGrcViewProps) {
  const [tab, setTab] = useState<SocGrcTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'soc', label: 'SOC Incidents & Changes' },
              { id: 'privacy', label: 'Data Privacy Audit' },
              { id: 'ai', label: 'Governed AI Advisory' },
              { id: 'audit', label: 'Append-Only Audit Trail' },
              { id: 'grc', label: 'GRC & Kenyan Legal Gates' },
              { id: 'prd', label: 'Architecture PRD v1.0' },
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
          {tab === 'soc'
            ? 'SPR1-007 & SPR1-011: SLA triage & independent change approval'
            : tab === 'privacy'
              ? 'ODPC DPA 2019 §30/§35 & Children Act 2022 · Zero prohibited learner PII'
              : 'GRC-004 & AI-003: Append-only audit trail · Zero autonomous approvals'}
        </div>
      </div>

      {tab === 'soc' ? (
        <div className="space-y-6">
          <OverviewSocView session={session} onNotify={onNotify} />
          <DataPrivacyAuditWidget
            session={session}
            compact
            onOpenFull={() => setTab('privacy')}
          />
        </div>
      ) : (
        <GrcAuditAiView
          session={session}
          initialTab={tab}
          hideTabBar
          onOpenPrivacyAudit={() => setTab('privacy')}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
