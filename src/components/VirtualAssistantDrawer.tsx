import { useState } from 'react';
import { Bot, Database, Send, Shield, X } from 'lucide-react';
import { ApiClientError, apiFetch } from '../api/client';
import type { AuthSession, VirtualAssistantReply } from '../types';

interface VirtualAssistantDrawerProps {
  session: AuthSession;
  open: boolean;
  onClose: () => void;
}

interface ChatTurn {
  id: string;
  question: string;
  reply?: VirtualAssistantReply;
  error?: string;
}

const CONTEXTUAL_ACTIONS = [
  { label: 'Student Count', prompt: 'How many active students are enrolled?' },
  { label: 'Fee Summary', prompt: 'What is our total outstanding fee balance?' },
  { label: 'Executive KPI Summary', prompt: 'Give me an executive KPI and fee summary' },
  { label: 'System Health', prompt: 'Check system health and SOC status' },
];

const PREPARED_QUERIES = [
  'How many active students are enrolled?',
  'What is our total outstanding fee balance?',
  'Check academic session & term setup',
  'Show active buses and transport routes',
];

export function VirtualAssistantDrawer({
  session,
  open,
  onClose,
}: VirtualAssistantDrawerProps) {
  // PRD §13: AI disabled by default pending approval (Direct Query Mode works deterministically)
  const [aiEnabled, setAiEnabled] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  if (!open) return null;

  async function runQuery(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setInput('');
    const turnId = `turn-${Date.now()}`;
    setTurns((prev) => [...prev, { id: turnId, question: trimmed }]);

    try {
      const reply = await apiFetch<VirtualAssistantReply>('/api/v1/assistant/query', {
        method: 'POST',
        body: JSON.stringify({ prompt: trimmed, aiEnabled }),
      });
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, reply } : t))
      );
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Query failed.';
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, error: msg } : t))
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="w-full sm:w-[380px] shrink-0 bg-slate-900 text-slate-100 border-l border-slate-800 flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-slate-800 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              School Virtual Assistant
            </div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {aiEnabled ? 'Governed Gemini Advisory' : 'Database Direct Query Mode'}
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-white"
          aria-label="Close Virtual Assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Banner & Governance Toggle */}
      <div className="p-4 border-b border-slate-800 space-y-2.5">
        <div className="bg-slate-800/80 border border-slate-700 rounded-md p-3 text-xs text-slate-200 leading-relaxed">
          {aiEnabled ? (
            <span>
              <strong className="text-amber-300">Governed AI Mode:</strong> Calls{' '}
              <span className="font-mono">gemini-4-hydrogen</span> with PII-redacted
              tenant aggregates. Outputs are advisory only.
            </span>
          ) : (
            <span>
              <strong className="text-emerald-300">
                Operating in Database Direct Query Mode
              </strong>{' '}
              (AI disabled by default per §13). Natural-language and quick queries execute deterministically against tenant-scoped records.
            </span>
          )}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">External AI Advisory</span>
          <button
            onClick={() => setAiEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              aiEnabled
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:text-white'
            }`}
          >
            {aiEnabled ? 'Enabled (Advisory Only)' : 'Disabled (Direct Mode)'}
          </button>
        </div>
      </div>

      {/* Contextual Actions */}
      <div className="px-4 py-3 border-b border-slate-800 space-y-2">
        <div className="text-[11px] font-mono text-slate-400">
          Contextual Actions
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONTEXTUAL_ACTIONS.map((act) => (
            <button
              key={act.label}
              onClick={() => runQuery(act.prompt)}
              disabled={busy}
              className="px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded border border-slate-700 transition-colors whitespace-nowrap"
            >
              {act.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation / Query Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {turns.length === 0 ? (
          <div className="bg-white text-slate-900 rounded-md p-4 space-y-3">
            <div>
              <div className="text-sm font-semibold">
                Hello {session.tenant.name}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Ask operational questions scoped strictly to your active role (
                {session.user.roleLabel}) and tenant.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-amber-700">
                Prepared Queries for This View:
              </div>
              {PREPARED_QUERIES.map((q) => (
                <button
                  key={q}
                  onClick={() => runQuery(q)}
                  className="block w-full text-left text-xs text-sky-700 hover:underline py-0.5"
                >
                  • {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-2">
              <div className="text-xs bg-slate-800 text-slate-100 rounded-md px-3 py-2 ml-6">
                {turn.question}
              </div>
              {turn.error ? (
                <div className="text-xs bg-red-950/80 border border-red-800 text-red-200 rounded-md p-3">
                  {turn.error}
                </div>
              ) : turn.reply ? (
                <div className="bg-white text-slate-900 rounded-md p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Database className="w-3 h-3" />
                      {turn.reply.mode}
                    </span>
                    <span>{turn.reply.correlationId}</span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {turn.reply.title}
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    {turn.reply.answer}
                  </p>
                  {turn.reply.uncertaintyNote && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                      {turn.reply.uncertaintyNote}
                    </div>
                  )}
                  <div className="text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-100">
                    Sources: {turn.reply.sources.join(', ')}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic">
                  Querying scoped tenant records...
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input Footer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runQuery(input);
        }}
        className="p-3 border-t border-slate-800 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask School Virtual Assistant..."
            className="flex-1 bg-white text-slate-900 placeholder:text-slate-400 text-xs px-3 py-2.5 rounded-md focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="p-2.5 bg-amber-500 text-slate-950 rounded-md hover:bg-amber-400 disabled:opacity-50"
            aria-label="Send Virtual Assistant query"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Shield className="w-3 h-3 text-amber-400" />
            Strictly Tenant-Isolated &amp; Role-Guarded
          </span>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="hover:text-white underline"
            >
              Clear
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
