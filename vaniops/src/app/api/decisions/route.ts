import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { getDb, logAudit } from '@/lib/db';

const CreateDecisionSchema = z.object({
  title: z.string().min(4).max(160),
  siteId: z.enum(['PUNE_HUB', 'BLR_HUB', 'MUM_HUB', 'ALL']),
  rootCause: z.string().min(8),
  recommendedAction: z.string().min(8),
  estimatedImpactInr: z.number().int().min(0),
  citationIds: z.array(z.string()).default([]),
  sessionId: z.string().optional(),
});

export async function GET() {
  const auth = await requireAuth(undefined, '/api/decisions');
  if ('error' in auth) return auth.error;
  const { user } = auth;

  const db = getDb();
  const baseSql = `
    SELECT d.*, u1.name as created_by_name, u2.name as approved_by_name
    FROM decision_briefs d
    LEFT JOIN users u1 ON d.created_by = u1.id
    LEFT JOIN users u2 ON d.approved_by = u2.id
  `;

  const rows =
    user.role === 'SITE_MANAGER'
      ? (db
          .prepare(`${baseSql} WHERE d.site_id = ? ORDER BY d.created_at DESC`)
          .all(user.siteId) as Array<Record<string, unknown>>)
      : (db.prepare(`${baseSql} ORDER BY d.created_at DESC`).all() as Array<Record<string, unknown>>);

  const decisions = rows.map((r) => ({
    id: r.id,
    sessionId: r.session_id,
    title: r.title,
    siteId: r.site_id,
    rootCause: r.root_cause,
    recommendedAction: r.recommended_action,
    estimatedImpactInr: r.estimated_impact_inr,
    citationIds: JSON.parse(String(r.citation_ids || '[]')),
    status: r.status,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    approvedBy: r.approved_by,
    approvedByName: r.approved_by_name,
    createdAt: r.created_at,
  }));

  return NextResponse.json({ decisions });
}

export async function POST(request: Request) {
  const auth = await requireAuth(
    ['VP_OPERATIONS', 'SITE_MANAGER', 'PROCUREMENT_COMPLIANCE'],
    'POST /api/decisions'
  );
  if ('error' in auth) return auth.error;
  const { user } = auth;

  const body = await request.json();
  const parsed = CreateDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid decision brief payload', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (user.role === 'SITE_MANAGER' && data.siteId !== user.siteId) {
    logAudit({
      eventType: 'ACCESS_DENIED',
      userId: user.id,
      userRole: user.role,
      resource: `DECISION:${data.siteId}`,
      details: { reason: `Site Manager cannot create decisions for ${data.siteId}` },
    });
    return NextResponse.json(
      { error: `Access denied: you can only log decisions for ${user.siteId}.` },
      { status: 403 }
    );
  }

  // BR-04: High-impact actions (> ₹1,00,000) require VP_OPERATIONS approval
  const status =
    data.estimatedImpactInr > 100000 && user.role !== 'VP_OPERATIONS'
      ? 'PENDING_APPROVAL'
      : user.role === 'VP_OPERATIONS'
      ? 'APPROVED'
      : 'DRAFT';

  const id = `DB-2026-${crypto.randomInt(100, 999)}`;
  const db = getDb();
  db.prepare(
    `INSERT INTO decision_briefs
      (id, session_id, title, site_id, root_cause, recommended_action, estimated_impact_inr, citation_ids, status, created_by, approved_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    data.sessionId ?? null,
    data.title,
    data.siteId,
    data.rootCause,
    data.recommendedAction,
    data.estimatedImpactInr,
    JSON.stringify(data.citationIds),
    status,
    user.id,
    status === 'APPROVED' ? user.id : null
  );

  logAudit({
    eventType: 'DECISION_CREATED',
    userId: user.id,
    userRole: user.role,
    resource: id,
    details: {
      siteId: data.siteId,
      estimatedImpactInr: data.estimatedImpactInr,
      status,
    },
  });

  return NextResponse.json(
    {
      decision: {
        id,
        ...data,
        status,
        createdBy: user.id,
        approvedBy: status === 'APPROVED' ? user.id : null,
      },
    },
    { status: 201 }
  );
}
