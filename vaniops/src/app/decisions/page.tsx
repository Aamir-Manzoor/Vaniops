import { redirect } from 'next/navigation';
import { getCurrentUser, listAllDemoPersonas } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Navbar } from '@/components/Navbar';
import { DecisionsClient } from '@/components/DecisionsClient';
import type { DecisionBrief, DecisionStatus, SiteId } from '@/lib/types';

export default async function DecisionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const allPersonas = listAllDemoPersonas();
  const db = getDb();

  const baseSql = `
    SELECT d.*, u1.name as created_by_name, u2.name as approved_by_name
    FROM decision_briefs d
    LEFT JOIN users u1 ON d.created_by = u1.id
    LEFT JOIN users u2 ON d.approved_by = u2.id
  `;
  const rows =
    user.role === 'SITE_MANAGER'
      ? (db.prepare(`${baseSql} WHERE d.site_id = ? ORDER BY d.created_at DESC`).all(user.siteId) as Array<Record<string, unknown>>)
      : (db.prepare(`${baseSql} ORDER BY d.created_at DESC`).all() as Array<Record<string, unknown>>);

  const initialDecisions: DecisionBrief[] = rows.map((r) => ({
    id: String(r.id),
    sessionId: r.session_id ? String(r.session_id) : null,
    title: String(r.title),
    siteId: r.site_id as SiteId,
    rootCause: String(r.root_cause),
    recommendedAction: String(r.recommended_action),
    estimatedImpactInr: Number(r.estimated_impact_inr || 0),
    citationIds: JSON.parse(String(r.citation_ids || '[]')),
    status: r.status as DecisionStatus,
    createdBy: String(r.created_by),
    createdByName: r.created_by_name ? String(r.created_by_name) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : null,
    approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
    createdAt: String(r.created_at),
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} allPersonas={allPersonas} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <DecisionsClient user={user} initialDecisions={initialDecisions} />
      </main>
    </div>
  );
}
