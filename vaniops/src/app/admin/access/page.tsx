import { redirect } from 'next/navigation';
import { getCurrentUser, listAllDemoPersonas } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Navbar } from '@/components/Navbar';
import { AdminAccessClient } from '@/components/AdminAccessClient';
import { ShieldAlert } from 'lucide-react';

export default async function AdminAccessPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const allPersonas = listAllDemoPersonas();

  if (user.role !== 'SYSTEM_ADMIN') {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar user={user} allPersonas={allPersonas} />
        <main className="mx-auto max-w-3xl px-4 py-12">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
            <h1 className="mt-3 text-lg font-bold text-red-900">
              Admin Clearance Required
            </h1>
            <p className="mt-1 text-sm text-red-800">
              Switch to <strong>Governance &amp; IT Admin</strong> in the top-right persona switcher to inspect immutable audit logs and run the automated RBAC eval suite.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.*, u.name as user_name
       FROM audit_logs a
       LEFT JOIN users u ON a.user_id = u.id
       ORDER BY a.created_at DESC
       LIMIT 60`
    )
    .all() as Array<Record<string, unknown>>;

  const initialLogs = rows.map((r) => ({
    id: String(r.id),
    eventType: String(r.event_type),
    userId: String(r.user_id),
    userName: r.user_name ? String(r.user_name) : undefined,
    userRole: String(r.user_role),
    resource: String(r.resource),
    details: JSON.parse(String(r.details_json || '{}')),
    createdAt: String(r.created_at),
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} allPersonas={allPersonas} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <AdminAccessClient initialLogs={initialLogs} />
      </main>
    </div>
  );
}
