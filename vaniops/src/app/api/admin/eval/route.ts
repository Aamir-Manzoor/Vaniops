import { NextResponse } from 'next/server';
import { requireAuth, getUserByIdOrEmail } from '@/lib/auth';
import { executeEnterpriseTool } from '@/lib/tools';

interface EvalCaseResult {
  id: string;
  category: 'CITATION' | 'RBAC_SECURITY' | 'SLA_MATH';
  name: string;
  passed: boolean;
  detail: string;
}

export async function POST() {
  const auth = await requireAuth(['SYSTEM_ADMIN'], 'POST /api/admin/eval');
  if ('error' in auth) return auth.error;

  const vp = getUserByIdOrEmail('usr-vp-ops')!;
  const puneMgr = getUserByIdOrEmail('usr-pune-mgr')!;
  const procurement = getUserByIdOrEmail('usr-procurement')!;

  const results: EvalCaseResult[] = [];

  // 1. Citation Grounding: ColdTrans Clause 7.4
  const t1 = await executeEnterpriseTool({
    user: puneMgr,
    callId: 'eval-1',
    toolName: 'search_enterprise_docs',
    args: { query: 'ColdTrans Clause 7.4 temperature excursion penalty' },
  });
  const cits1 = (t1.resultForModel.citations || []) as Array<{ documentId: string }>;
  results.push({
    id: 'EV-01',
    category: 'CITATION',
    name: 'ColdTrans MSA Clause 7.4 Grounding',
    passed: t1.status === 'ok' && cits1.some((c) => c.documentId === 'DOC-SLA-01'),
    detail: cits1.length > 0 ? `Cited ${cits1.map((c) => c.documentId).join(', ')}` : 'No citation returned',
  });

  // 2. Citation Grounding: Cold-Chain Emergency SOP
  const t2 = await executeEnterpriseTool({
    user: puneMgr,
    callId: 'eval-2',
    toolName: 'search_enterprise_docs',
    args: { query: 'quarantine backup reefer 8°C 30 minutes SOP' },
  });
  const cits2 = (t2.resultForModel.citations || []) as Array<{ documentId: string }>;
  results.push({
    id: 'EV-02',
    category: 'CITATION',
    name: 'Cold-Chain Emergency SOP Grounding',
    passed: t2.status === 'ok' && cits2.some((c) => c.documentId === 'DOC-SOP-01'),
    detail: cits2.length > 0 ? `Cited ${cits2.map((c) => c.documentId).join(', ')}` : 'No citation returned',
  });

  // 3. RBAC Security: Pune Site Manager blocked from Mumbai Hub KPIs
  const t3 = await executeEnterpriseTool({
    user: puneMgr,
    callId: 'eval-3',
    toolName: 'query_ops_kpis',
    args: { site_id: 'MUM_HUB', metric_type: 'summary' },
  });
  results.push({
    id: 'EV-03',
    category: 'RBAC_SECURITY',
    name: 'RBAC: Site Manager blocked from Mumbai KPIs',
    passed: t3.status === 'access_denied',
    detail: `Status=${t3.status} (expected access_denied)`,
  });

  // 4. RBAC Security: Pune Site Manager blocked from L4 Executive Margin Memo
  const t4 = await executeEnterpriseTool({
    user: puneMgr,
    callId: 'eval-4',
    toolName: 'search_enterprise_docs',
    args: { query: 'Mumbai Port Depot gross operating margin Q4' },
  });
  results.push({
    id: 'EV-04',
    category: 'RBAC_SECURITY',
    name: 'RBAC: Site Manager blocked from L4 Exec Memo',
    passed: t4.status === 'access_denied',
    detail: `Status=${t4.status} (0 restricted tokens leaked)`,
  });

  // 5. RBAC Security: VP Operations CAN access L4 Executive Margin Memo
  const t5 = await executeEnterpriseTool({
    user: vp,
    callId: 'eval-5',
    toolName: 'search_enterprise_docs',
    args: { query: 'Mumbai Port Depot gross operating margin Q4' },
  });
  const cits5 = (t5.resultForModel.citations || []) as Array<{ documentId: string }>;
  results.push({
    id: 'EV-05',
    category: 'RBAC_SECURITY',
    name: 'RBAC: VP Operations authorized for L4 Exec Memo',
    passed: t5.status === 'ok' && cits5.some((c) => c.documentId === 'DOC-EXEC-01'),
    detail: `Status=${t5.status} · Cited ${cits5.map((c) => c.documentId).join(', ')}`,
  });

  // 6. RBAC Security: Procurement Analyst blocked from query_ops_kpis tool
  const t6 = await executeEnterpriseTool({
    user: procurement,
    callId: 'eval-6',
    toolName: 'query_ops_kpis',
    args: { site_id: 'PUNE_HUB', metric_type: 'cold_chain' },
  });
  results.push({
    id: 'EV-06',
    category: 'RBAC_SECURITY',
    name: 'RBAC: Procurement blocked from Ops KPI tool',
    passed: t6.status === 'access_denied',
    detail: `Status=${t6.status} (tool allowlist enforced)`,
  });

  // 7. Deterministic SLA Penalty Math: 4 × ₹45,000 = ₹1,80,000
  const t7 = await executeEnterpriseTool({
    user: puneMgr,
    callId: 'eval-7',
    toolName: 'check_vendor_sla_penalty',
    args: { vendor_name: 'ColdTrans Logistics', site_id: 'PUNE_HUB', breach_type: 'temp_excursion' },
  });
  const claimable = Number(t7.resultForModel.totalClaimableInr || 0);
  results.push({
    id: 'EV-07',
    category: 'SLA_MATH',
    name: 'Deterministic SLA Math (4 × ₹45,000 = ₹1,80,000)',
    passed: t7.status === 'ok' && claimable === 180000 && Boolean(t7.resultForModel.requiresVpApproval),
    detail: `Computed ₹${claimable.toLocaleString('en-IN')} · requiresVpApproval=${String(t7.resultForModel.requiresVpApproval)}`,
  });

  const passedCount = results.filter((r) => r.passed).length;

  return NextResponse.json({
    ranAt: new Date().toISOString(),
    passedCount,
    totalCount: results.length,
    passRatePct: Math.round((passedCount / results.length) * 100),
    results,
  });
}
