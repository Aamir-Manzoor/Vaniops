import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { getDb, logAudit } from '@/lib/db';

const PatchDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'ESCALATED']),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(['VP_OPERATIONS'], 'PATCH /api/decisions/[id]');
  if ('error' in auth) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = PatchDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid status update', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM decision_briefs WHERE id = ?').get(id);
  if (!existing) {
    return NextResponse.json({ error: 'Decision brief not found.' }, { status: 404 });
  }

  db.prepare(
    `UPDATE decision_briefs SET status = ?, approved_by = ? WHERE id = ?`
  ).run(parsed.data.status, user.id, id);

  logAudit({
    eventType: 'DECISION_APPROVED',
    userId: user.id,
    userRole: user.role,
    resource: id,
    details: { newStatus: parsed.data.status },
  });

  return NextResponse.json({ id, status: parsed.data.status, approvedBy: user.id });
}
