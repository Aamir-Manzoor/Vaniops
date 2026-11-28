import { redirect } from 'next/navigation';
import { getCurrentUser, listAllDemoPersonas } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Navbar } from '@/components/Navbar';
import { KnowledgeVaultClient } from '@/components/KnowledgeVaultClient';
import type { DataTier, DocumentCategory, DocumentRecord, SiteId } from '@/lib/types';

export default async function KnowledgePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const allPersonas = listAllDemoPersonas();
  const db = getDb();

  const placeholders = user.allowedTiers.map(() => '?').join(', ');
  const params: unknown[] = [...user.allowedTiers];
  let sql = `
    SELECT d.id, d.title, d.category, d.tier, d.site_scope, d.uploaded_by, d.created_at,
           COUNT(c.id) as chunk_count
    FROM documents d
    LEFT JOIN document_chunks c ON d.id = c.document_id
    WHERE d.tier IN (${placeholders})
  `;
  if (user.role === 'SITE_MANAGER') {
    sql += ` AND (d.site_scope = 'ALL' OR d.site_scope = ?)`;
    params.push(user.siteId);
  }
  sql += ` GROUP BY d.id ORDER BY d.created_at DESC, d.id ASC`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const initialDocuments: DocumentRecord[] = rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    category: r.category as DocumentCategory,
    tier: r.tier as DataTier,
    siteScope: r.site_scope as SiteId,
    uploadedBy: String(r.uploaded_by),
    createdAt: String(r.created_at),
    chunkCount: Number(r.chunk_count || 0),
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} allPersonas={allPersonas} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <KnowledgeVaultClient user={user} initialDocuments={initialDocuments} />
      </main>
    </div>
  );
}
