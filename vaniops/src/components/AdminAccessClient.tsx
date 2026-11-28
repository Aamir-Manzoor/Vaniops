'use client';

import { useState } from 'react';
import {
  ShieldAlert,
  PlayCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ScrollText,
} from 'lucide-react';

interface AuditItem {
  id: string;
  eventType: string;
  userId: string;
  userName?: string;
  userRole: string;
  resource: string;
  details: Record<string, unknown>;
  createdAt: string;
}

interface EvalCase {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

interface EvalReport {
  ranAt: string;
  passedCount: number;
  totalCount: number;
  passRatePct: number;
  results: EvalCase[];
}

export function AdminAccessClient({ initialLogs }: { initialLogs: AuditItem[] }) {
  const [logs, setLogs] = useState<AuditItem[]>(initialLogs);
  const [filter, setFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [runningEval, setRunningEval] = useState(false);
  const [evalReport, setEvalReport] = useState<EvalReport | null>(null);

  async function refreshLogs(eventType = filter) {
    setRefreshing(true);
    try {
      const qs = eventType === 'ALL' ? '' : `?eventType=${eventType}`;
      const res = await fetch(`/api/admin/audit${qs}`);
      const data = await res.json();
      if (res.ok) setLogs(data.logs || []);
    } finally {
      setRefreshing(false);
    }
  }

  async function runEvalSuite() {
    setRunningEval(true);
    try {
      const res = await fetch('/api/admin/eval', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setEvalReport(data);
        await refreshLogs(filter);
      }
    } finally {
      setRunningEval(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D]">
            Governance, RBAC &amp; Audit Console
          </h1>
          <p className="text-sm text-slate-600">
            Immutable enterprise audit stream &amp; automated RBAC/Citation verification suite.
          </p>
        </div>

        <button
          type="button"
          disabled={runningEval}
          onClick={runEvalSuite}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1A73E8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
        >
          <PlayCircle className="h-4 w-4" />
          {runningEval ? 'Running Verification Suite...' : 'Run Automated RBAC & Citation Eval'}
        </button>
      </div>

      {/* Eval Report Panel */}
      {evalReport && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <h2 className="text-sm font-bold text-[#0F1E3D]">
                Automated Verification Results: {evalReport.passedCount}/{evalReport.totalCount} Passed ({evalReport.passRatePct}%)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {new Date(evalReport.ranAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {evalReport.results.map((r) => (
              <div
                key={r.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  r.passed
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-red-200 bg-red-50/50'
                }`}
              >
                {r.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div>
                  <div className="font-bold text-slate-900">
                    <span className="mr-1.5 font-mono text-[10px] text-slate-500">
                      {r.id}
                    </span>
                    {r.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">{r.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Audit Log Stream */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F1E3D]">
            <ScrollText className="h-4 w-4 text-[#1A73E8]" />
            Immutable Audit Logs ({logs.length})
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'ACCESS_DENIED', 'TOOL_CALL', 'DECISION_CREATED', 'DECISION_APPROVED', 'VOICE_SESSION', 'DOC_UPLOADED'].map(
              (ev) => (
                <button
                  key={ev}
                  type="button"
                  onClick={() => {
                    setFilter(ev);
                    void refreshLogs(ev);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    filter === ev
                      ? ev === 'ACCESS_DENIED'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#0F1E3D] text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {ev}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => refreshLogs(filter)}
              className="rounded-lg bg-white p-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              title="Refresh logs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {logs.map((log) => {
            const isDenied = log.eventType === 'ACCESS_DENIED';
            return (
              <div
                key={log.id}
                className={`flex flex-col justify-between gap-2 px-5 py-3 text-xs sm:flex-row sm:items-center ${
                  isDenied ? 'bg-red-50/50' : ''
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        isDenied
                          ? 'bg-red-100 text-red-800'
                          : 'bg-blue-50 text-[#1A73E8]'
                      }`}
                    >
                      {isDenied && <ShieldAlert className="h-3 w-3" />}
                      {log.eventType}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {log.userName || log.userId} ({log.userRole})
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      → {log.resource}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">
                    {JSON.stringify(log.details)}
                  </div>
                </div>
                <div className="shrink-0 font-mono text-[10px] text-slate-400">
                  {log.createdAt}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
