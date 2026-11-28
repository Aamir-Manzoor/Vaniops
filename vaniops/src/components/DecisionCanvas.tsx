'use client';

import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  FileText,
  ShieldAlert,
  CheckCircle2,
  Scale,
  ArrowUpRight,
  BellRing,
} from 'lucide-react';
import { TIER_LABELS, type DataTier } from '@/lib/types';

export interface CanvasState {
  kpiData: {
    summary: Record<string, unknown>;
    series: Array<Record<string, unknown>>;
  } | null;
  slaCard: Record<string, unknown> | null;
  citations: Array<{
    chunkId: string;
    documentId: string;
    documentTitle: string;
    tier: DataTier;
    sectionRef: string;
    content: string;
  }>;
  decisionBrief: Record<string, unknown> | null;
  accessDenied: {
    toolName?: string;
    message: string;
  } | null;
  alertBanner: Record<string, unknown> | null;
}

export function DecisionCanvas({ canvas }: { canvas: CanvasState }) {
  const hasAny =
    canvas.kpiData ||
    canvas.slaCard ||
    canvas.citations.length > 0 ||
    canvas.decisionBrief ||
    canvas.accessDenied ||
    canvas.alertBanner;

  return (
    <div className="space-y-4">
      {/* RBAC Denial Banner */}
      {canvas.accessDenied && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 shadow-xs">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="text-xs text-red-900">
            <div className="font-bold uppercase tracking-wider text-red-800">
              RBAC Guardrail Triggered · ACCESS_DENIED Logged
            </div>
            <p className="mt-1 leading-relaxed">{canvas.accessDenied.message}</p>
          </div>
        </div>
      )}

      {/* Alert Escalation Banner */}
      {canvas.alertBanner && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="text-xs text-amber-950">
            <div className="font-bold uppercase tracking-wider text-amber-800">
              {String(canvas.alertBanner.severity)} Escalation Dispatched ·{' '}
              {String(canvas.alertBanner.siteId)}
            </div>
            <p className="mt-1">{String(canvas.alertBanner.summary)}</p>
          </div>
        </div>
      )}

      {/* Top Row: KPI Chart + SLA Penalty Card */}
      <div className="grid gap-4 md:grid-cols-12">
        {canvas.kpiData && (
          <div
            className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${
              canvas.slaCard ? 'md:col-span-7' : 'md:col-span-12'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Live Telemetry · {String(canvas.kpiData.summary.siteName || '')}
                </div>
                <div className="text-sm font-bold text-[#0F1E3D]">
                  Cold-Chain Compliance Trend (%)
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold text-red-600">
                  {String(canvas.kpiData.summary.latestColdChainPct ?? '—')}%
                </div>
                <div className="text-[10px] font-medium text-slate-500">
                  {String(canvas.kpiData.summary.totalExcursions ?? 0)} excursions ·{' '}
                  {String(canvas.kpiData.summary.primaryCarrier ?? '')}
                </div>
              </div>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={canvas.kpiData.series}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="coldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1A73E8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#1A73E8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="snapshot_date"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickFormatter={(v) => String(v).slice(5)}
                  />
                  <YAxis domain={[88, 100]} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '11px',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                    }}
                  />
                  <ReferenceLine
                    y={95}
                    stroke="#E37400"
                    strokeDasharray="4 4"
                    label={{ value: '95% SLA', position: 'insideTopRight', fontSize: 10, fill: '#E37400' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cold_chain_compliance_pct"
                    name="Cold-Chain %"
                    stroke="#1A73E8"
                    strokeWidth={2.2}
                    fill="url(#coldFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-slate-500">
              Source: {String(canvas.kpiData.summary.sourceCitation || 'SQL:kpi_snapshots')}
            </div>
          </div>
        )}

        {canvas.slaCard && (
          <div
            className={`flex flex-col justify-between rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-sm ${
              canvas.kpiData ? 'md:col-span-5' : 'md:col-span-12'
            }`}
          >
            <div>
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-red-800">
                <span>Vendor SLA Penalty</span>
                <Scale className="h-4 w-4 text-red-600" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-red-700">
                ₹{Number(canvas.slaCard.totalClaimableInr || 0).toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs font-semibold text-red-900">
                {String(canvas.slaCard.breachCount)} breaches × ₹
                {Number(canvas.slaCard.unitPenaltyInr || 0).toLocaleString('en-IN')}
              </div>
              <div className="mt-3 space-y-1 text-[11px] text-red-950/80">
                <div>
                  <span className="font-semibold">Vendor:</span>{' '}
                  {String(canvas.slaCard.vendorName)}
                </div>
                <div>
                  <span className="font-semibold">Contract:</span>{' '}
                  {String(canvas.slaCard.contractRef)} ·{' '}
                  {String(canvas.slaCard.clauseNumber)}
                </div>
                <div>
                  <span className="font-semibold">Rule:</span>{' '}
                  {String(canvas.slaCard.thresholdRule)}
                </div>
              </div>
            </div>

            {Boolean(canvas.slaCard.requiresVpApproval) && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-[11px] font-bold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                Exceeds ₹1,00,000 · VP Approval Required
              </div>
            )}
          </div>
        )}
      </div>

      {/* Grounded Citations */}
      {canvas.citations.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F1E3D]">
              <FileText className="h-4 w-4 text-[#1A73E8]" />
              Grounded Enterprise Citations ({canvas.citations.length})
            </h3>
            <span className="text-[11px] font-medium text-emerald-700">
              Verified RBAC-Filtered Excerpts
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {canvas.citations.map((c) => (
              <div
                key={c.chunkId}
                className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1A73E8]">
                    {c.documentId} · {c.sectionRef}
                  </span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    {TIER_LABELS[c.tier]}
                  </span>
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {c.documentTitle}
                </div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  &ldquo;{c.content}&rdquo;
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logged Decision Brief Confirmation */}
      {canvas.decisionBrief && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Decision Brief Logged · {String(canvas.decisionBrief.id)}
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-300">
              {String(canvas.decisionBrief.status)}
            </span>
          </div>
          <div className="mt-2 text-sm font-bold text-slate-900">
            {String(canvas.decisionBrief.title)}
          </div>
          <p className="mt-1 text-xs text-slate-700">
            {String(canvas.decisionBrief.recommendedAction)}
          </p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-900">
              Exposure: ₹
              {Number(canvas.decisionBrief.estimatedImpactInr || 0).toLocaleString('en-IN')}
            </span>
            <Link
              href="/decisions"
              className="inline-flex items-center gap-1 font-semibold text-[#1A73E8] hover:underline"
            >
              Open in Decision Briefs
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {!hasAny && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Start a **Gemini 3.8 Live** voice session or click a **Quick Demo Action** on the left to populate live KPI charts, SLA penalty math, and grounded policy citations here.
        </div>
      )}
    </div>
  );
}
