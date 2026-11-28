import { redirect } from 'next/navigation';
import { getCurrentUser, listAllDemoPersonas } from '@/lib/auth';
import { Navbar } from '@/components/Navbar';
import { AnalyticsClient } from '@/components/AnalyticsClient';
import { ShieldAlert } from 'lucide-react';

export default async function AnalyticsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const allPersonas = listAllDemoPersonas();

  const allowed = ['VP_OPERATIONS', 'SITE_MANAGER', 'SYSTEM_ADMIN'].includes(user.role);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} allPersonas={allPersonas} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {allowed ? (
          <AnalyticsClient user={user} />
        ) : (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
            <h1 className="mt-3 text-lg font-bold text-red-900">
              RBAC Access Restricted
            </h1>
            <p className="mt-1 text-sm text-red-800">
              Your role ({user.role}) does not have permission to view live warehouse KPI telemetry.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
