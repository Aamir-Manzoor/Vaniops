'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import { Building2, Lock, Mic, AlertTriangle, TrendingUp } from 'lucide-react';
import { SITE_LABELS, type SiteId, type UserSession } from '@/lib/types';

interface KpiPoint {
  snapshotDate: string;
  coldChainCompliancePct: number;
  onTimeDispatchPct: number;
  tempExcursionsCount: number;
  stockoutSkusCount: number;
  primaryCarrier: string;
  financialRiskInr: number;
}

interface KpiResponse {
  siteId: SiteId;
  siteSummary: {
    latestDate: string;
    coldChainCompliancePct: number;
    onTimeDispatchPct: number;
    stockoutSkusCount: number;
    primaryCarrier: string;
    totalExcursions: number;
    totalFinancialRiskInr: number;
  } | null;
  dailySeries: KpiPoint[];
}

export function AnalyticsClient({ user }: { user: UserSession }) {
  const lockedSite = user.role === 'SITE_MANAGER' ? user.siteId : null;
  const [siteId, setSiteId] = useState<SiteId>(lockedSite || 'PUNE_HUB');
  const [data, setData] = useState<KpiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/kpis?siteId=${siteId}&days=14`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Failed to load KPIs');
        setData(body);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Error'))
      .finally(() => setLoading(false));
  }, [siteId]);

  const hubs: Array<Exclude<SiteId, 'ALL'>> = ['PUNE_HUB', 'BLR_HUB', 'MUM_HUB'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D]">
            Multi-Hub KPI & SLA Explorer
          </h1>
          <p className="text-sm text-slate-600">
            14-day warehouse telemetry enforced by server-side site RBAC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hubs.map((h) => {
            const disabled = Boolean(lockedSite && lockedSite !== h);
            const active = siteId === h;
            return (
              <button
                key={h}
                type="button"
                disabled={disabled}
                onClick={() => setSiteId(h)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0F1E3D] text-white shadow-xs'
                    : disabled
                    ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {disabled ? <Lock className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                {SITE_LABELS[h]}
              </button>
            );
          })}

          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A73E8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Mic className="h-3.5 w-3.5" />
            Ask VaniOps
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading || !data?.siteSummary ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading telemetry...
        </div>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Cold-Chain Compliance</div>
              <div
                className={`mt-1 text-2xl font-extrabold ${
                  data.siteSummary.coldChainCompliancePct < 95 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {data.siteSummary.coldChainCompliancePct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Target SLA: ≥ 95.0%</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">On-Time Dispatch</div>
              <div className="mt-1 text-2xl font-extrabold text-[#0F1E3D]">
                {data.siteSummary.onTimeDispatchPct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Carrier: {data.siteSummary.primaryCarrier}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">14-Day Excursions (&gt;8°C)</div>
              <div className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-amber-700">
                {data.siteSummary.totalExcursions}
                {data.siteSummary.totalExcursions > 0 && <AlertTriangle className="h-5 w-5 text-red-500" />}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Stockout SKUs: {data.siteSummary.stockoutSkusCount}
              </div>
            </div>

            <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 shadow-xs">
              <div className="text-xs font-semibold text-red-800">Estimated SLA Exposure</div>
              <div className="mt-1 text-2xl font-extrabold text-red-700">
                ₹{data.siteSummary.totalFinancialRiskInr.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-[11px] text-red-900/70">
                As of {data.siteSummary.latestDate}
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F1E3D]">
                <TrendingUp className="h-4 w-4 text-[#1A73E8]" />
                Cold-Chain Compliance (%) — {SITE_LABELS[siteId]}
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="snapshotDate" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis domain={[88, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <ReferenceLine y={95} stroke="#E37400" strokeDasharray="4 4" />
                    <Area
                      type="monotone"
                      dataKey="coldChainCompliancePct"
                      name="Cold-Chain %"
                      stroke="#1A73E8"
                      fill="#DBEAFE"
                      strokeWidth={2.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-[#0F1E3D]">
                On-Time Dispatch (%) — {SITE_LABELS[siteId]}
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="snapshotDate" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis domain={[90, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="onTimeDispatchPct" name="Dispatch %" fill="#0F1E3D" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
