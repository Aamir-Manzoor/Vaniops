import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { ingestDocument } from '@/lib/rag';

const UploadDocSchema = z.object({
  title: z.string().min(3).max(160),
  category: z.enum(['SOP', 'VENDOR_SLA', 'COMPLIANCE', 'EXEC_MEMO']),
  tier: z.enum(['L1_PUBLIC', 'L2_SITE_OPS', 'L3_CONTRACT_SLA', 'L4_EXECUTIVE']),
  siteScope: z.enum(['PUNE_HUB', 'BLR_HUB', 'MUM_HUB', 'ALL']).default('ALL'),
  content: z.string().min(20),
});

export async function GET() {
  const auth = await requireAuth(undefined, 'GET /api/documents');
  if ('error' in auth) return auth.error;
  const { user } = auth;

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
  const documents = rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    tier: r.tier,
    siteScope: r.site_scope,
    uploadedBy: r.uploaded_by,
    createdAt: r.created_at,
    chunkCount: Number(r.chunk_count || 0),
  }));

  return NextResponse.json({ documents });
}

export async function POST(request: Request) {
  const auth = await requireAuth(
    ['PROCUREMENT_COMPLIANCE', 'SYSTEM_ADMIN'],
    'POST /api/documents'
  );
  if ('error' in auth) return auth.error;

  try {
    const contentType = request.headers.get('content-type') || '';
    let payload: unknown;

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');
      const fileText =
        file && typeof file === 'object' && 'text' in file
          ? await (file as File).text()
          : String(form.get('content') || '');
      payload = {
        title: String(form.get('title') || ''),
        category: String(form.get('category') || 'SOP'),
        tier: String(form.get('tier') || 'L1_PUBLIC'),
        siteScope: String(form.get('siteScope') || 'ALL'),
        content: fileText,
      };
    } else {
      payload = await request.json();
    }

    const parsed = UploadDocSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid document payload', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = await ingestDocument({
      ...parsed.data,
      uploadedBy: auth.user,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('Document upload error:', err);
    return NextResponse.json({ error: 'Failed to ingest document.' }, { status: 500 });
  }
}
