import { redirect } from 'next/navigation';
import { getCurrentUser, listAllDemoPersonas } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Navbar } from '@/components/Navbar';
import { VoiceStudioClient } from '@/components/VoiceStudioClient';
import { SITE_LABELS } from '@/lib/types';

export default async function WorkspacePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const allPersonas = listAllDemoPersonas();
  const db = getDb();

  const targetSite = user.siteId === 'ALL' ? 'PUNE_HUB' : user.siteId;
  const rows = db
    .prepare(
      `SELECT snapshot_date, cold_chain_compliance_pct, on_time_dispatch_pct,
              temp_excursions_count, stockout_skus_count, primary_carrier, financial_risk_inr
       FROM kpi_snapshots
       WHERE site_id = ?
       ORDER BY snapshot_date DESC
       LIMIT 14`
    )
    .all(targetSite) as Array<Record<string, unknown>>;

  const series = rows.reverse().map((r) => ({ ...r }));
  const latest = series[series.length - 1] ?? null;
  const totalExcursions = series.reduce((s, r) => s + Number(r.temp_excursions_count || 0), 0);

  const initialKpiData = latest
    ? {
        summary: {
          siteId: targetSite,
          siteName: SITE_LABELS[targetSite],
          latestColdChainPct: latest.cold_chain_compliance_pct,
          totalExcursions,
          primaryCarrier: latest.primary_carrier,
          sourceCitation: `SQL:kpi_snapshots (${targetSite}, as of ${latest.snapshot_date})`,
        },
        series,
      }
    : null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} allPersonas={allPersonas} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <VoiceStudioClient user={user} initialKpiData={initialKpiData} />
      </main>
    </div>
  );
}
