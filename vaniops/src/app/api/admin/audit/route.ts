import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET(request: Request) {
  const auth = await requireAuth(['SYSTEM_ADMIN'], '/api/admin/audit');
  if ('error' in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const eventType = searchParams.get('eventType');
  const limit = Math.min(Math.max(Number(searchParams.get('limit') || '50'), 1), 200);

  const db = getDb();
  const rows = eventType
    ? (db
        .prepare(
          `SELECT a.*, u.name as user_name
           FROM audit_logs a
           LEFT JOIN users u ON a.user_id = u.id
           WHERE a.event_type = ?
           ORDER BY a.created_at DESC
           LIMIT ?`
        )
        .all(eventType, limit) as Array<Record<string, unknown>>)
    : (db
        .prepare(
          `SELECT a.*, u.name as user_name
           FROM audit_logs a
           LEFT JOIN users u ON a.user_id = u.id
           ORDER BY a.created_at DESC
           LIMIT ?`
        )
        .all(limit) as Array<Record<string, unknown>>);

  const logs = rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    userId: r.user_id,
    userName: r.user_name,
    userRole: r.user_role,
    resource: r.resource,
    details: JSON.parse(String(r.details_json || '{}')),
    createdAt: r.created_at,
  }));

  return NextResponse.json({ logs });
}
