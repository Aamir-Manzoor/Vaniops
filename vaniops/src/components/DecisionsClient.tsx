'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCheck2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { SITE_LABELS, type DecisionBrief, type DecisionStatus, type UserSession } from '@/lib/types';

interface Props {
  user: UserSession;
  initialDecisions: DecisionBrief[];
}

export function DecisionsClient({ user, initialDecisions }: Props) {
  const [decisions, setDecisions] = useState<DecisionBrief[]>(initialDecisions);
  const [filter, setFilter] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const isVp = user.role === 'VP_OPERATIONS';

  async function updateStatus(id: string, status: DecisionStatus) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/decisions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setDecisions((prev) =>
          prev.map((d) =>
            d.id === id ? { ...d, status, approvedBy: user.id, approvedByName: user.name } : d
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  const visible =
    filter === 'ALL' ? decisions : decisions.filter((d) => d.status === filter);

  const badgeStyle = (s: DecisionStatus) => {
    if (s === 'APPROVED') return 'bg-emerald-50 text-emerald-800 ring-emerald-200';
    if (s === 'PENDING_APPROVAL') return 'bg-amber-50 text-amber-800 ring-amber-200';
    if (s === 'REJECTED') return 'bg-red-50 text-red-800 ring-red-200';
    if (s === 'ESCALATED') return 'bg-purple-50 text-purple-800 ring-purple-200';
    return 'bg-slate-100 text-slate-700 ring-slate-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D]">
            Auditable Decision Brief Log
          </h1>
          <p className="text-sm text-slate-600">
            Voice-captured operational decisions with cited evidence &amp; BR-04 VP
            approval governance (&gt; ₹1,00,000).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'PENDING_APPROVAL', 'APPROVED', 'DRAFT', 'ESCALATED'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === f
                  ? 'bg-[#0F1E3D] text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {!isVp && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          <ShieldCheck className="h-4 w-4 text-[#1A73E8]" />
          <span>
            Switch to <strong>VP of Operations</strong> in the top-right Persona Switcher to approve or escalate briefs exceeding ₹1,00,000.
          </span>
        </div>
      )}

      <div className="space-y-4">
        {visible.map((d) => (
          <div
            key={d.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#1A73E8]">
                    {d.id}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${badgeStyle(
                      d.status
                    )}`}
                  >
                    {d.status.replace('_', ' ')}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {SITE_LABELS[d.siteId]}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-slate-900">
                  {d.title}
                </h2>
              </div>

              <div className="text-right">
                <div className="text-lg font-extrabold text-red-700">
                  ₹{d.estimatedImpactInr.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-500">
                  Logged by {d.createdByName || d.createdBy}
                </div>
              </div>
            </div>

            <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="font-bold text-slate-700">Root Cause</div>
                <p className="mt-1 leading-relaxed text-slate-600">{d.rootCause}</p>
              </div>
              <div className="rounded-xl bg-blue-50/50 p-3">
                <div className="font-bold text-[#0F1E3D]">Recommended Action</div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {d.recommendedAction}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                <span className="font-semibold text-slate-600">Citations:</span>
                {d.citationIds.map((cid) => (
                  <span
                    key={cid}
                    className="rounded bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-800 ring-1 ring-emerald-200"
                  >
                    {cid}
                  </span>
                ))}
                {d.approvedByName && (
                  <span className="ml-2 inline-flex items-center gap-1 text-emerald-700">
                    <Clock className="h-3 w-3" /> Signed off by {d.approvedByName}
                  </span>
                )}
              </div>

              {isVp && d.status !== 'APPROVED' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => updateStatus(d.id, 'APPROVED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Brief
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => updateStatus(d.id, 'ESCALATED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Escalate
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => updateStatus(d.id, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
