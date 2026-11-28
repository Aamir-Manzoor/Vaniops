import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ROLE_META } from '@/lib/types';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const meta = ROLE_META[user.role];
  return NextResponse.json({
    user,
    allowedRoutes: meta.allowedRoutes,
    allowedTools: meta.allowedTools,
    canApproveHighValue: meta.canApproveHighValue,
    canUploadDocs: meta.canUploadDocs,
  });
}
