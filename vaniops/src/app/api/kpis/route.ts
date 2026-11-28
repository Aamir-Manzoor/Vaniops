import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb, logAudit } from '@/lib/db';

export async function GET(request: Request) {
  const auth = await requireAuth(
    ['VP_OPERATIONS', 'SITE_MANAGER', 'SYSTEM_ADMIN'],
    '/api/kpis'
  );
  if ('error' in auth) return auth.error;
  const { user } = auth;

  const { searchParams } = new URL(request.url);
  const requestedSite = searchParams.get('siteId') || (user.siteId === 'ALL' ? 'PUNE_HUB' : user.siteId);
  const days = Math.min(Math.max(Number(searchParams.get('days') || '14'), 1), 30);

  // Strict server-side RBAC site scope enforcement
  if (user.role === 'SITE_MANAGER' && requestedSite !== user.siteId) {
    logAudit({
      eventType: 'ACCESS_DENIED',
      userId: user.id,
      userRole: user.role,
      resource: `KPI:${requestedSite}`,
      details: {
        reason: `Site Manager (${user.siteId}) attempted to query KPIs for ${requestedSite}`,
      },
    });
    return NextResponse.json(
      {
        error: `Access denied: your role is scoped to ${user.siteId} only.`,
        code: 'RBAC_SITE_FORBIDDEN',
      },
      { status: 403 }
    );
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, site_id, snapshot_date, cold_chain_compliance_pct, on_time_dispatch_pct,
              temp_excursions_count, stockout_skus_count, primary_carrier, financial_risk_inr
       FROM kpi_snapshots
       WHERE site_id = ?
       ORDER BY snapshot_date DESC
       LIMIT ?`
    )
    .all(requestedSite, days) as Array<{
    id: string;
    site_id: string;
    snapshot_date: string;
    cold_chain_compliance_pct: number;
    on_time_dispatch_pct: number;
    temp_excursions_count: number;
    stockout_skus_count: number;
    primary_carrier: string;
    financial_risk_inr: number;
  }>;

  const dailySeries = rows.reverse().map((r) => ({
    id: r.id,
    siteId: r.site_id,
    snapshotDate: r.snapshot_date,
    coldChainCompliancePct: r.cold_chain_compliance_pct,
    onTimeDispatchPct: r.on_time_dispatch_pct,
    tempExcursionsCount: r.temp_excursions_count,
    stockoutSkusCount: r.stockout_skus_count,
    primaryCarrier: r.primary_carrier,
    financialRiskInr: r.financial_risk_inr,
  }));

  const latest = dailySeries[dailySeries.length - 1] ?? null;
  const totalExcursions = dailySeries.reduce((sum, d) => sum + d.tempExcursionsCount, 0);
  const totalFinancialRiskInr = dailySeries.reduce((sum, d) => sum + d.financialRiskInr, 0);

  return NextResponse.json({
    siteId: requestedSite,
    siteSummary: latest
      ? {
          latestDate: latest.snapshotDate,
          coldChainCompliancePct: latest.coldChainCompliancePct,
          onTimeDispatchPct: latest.onTimeDispatchPct,
          stockoutSkusCount: latest.stockoutSkusCount,
          primaryCarrier: latest.primaryCarrier,
          totalExcursions,
          totalFinancialRiskInr,
        }
      : null,
    dailySeries,
  });
}
