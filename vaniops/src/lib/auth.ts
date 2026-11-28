import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb, logAudit } from './db';
import type { DataTier, Role, SiteId, UserSession } from './types';

export const SESSION_COOKIE_NAME = 'vaniops_session';

function getSecretKey() {
  const secret =
    process.env.JWT_SECRET || 'vaniops-hackathon-dev-secret-change-in-prod-2026';
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: UserSession): Promise<string> {
  return new SignJWT({
    id: user.id,
    email: user.email,
    name: user.name,
    title: user.title,
    role: user.role,
    siteId: user.siteId,
    allowedTiers: user.allowedTiers,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<UserSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return {
      id: String(payload.id),
      email: String(payload.email),
      name: String(payload.name),
      title: String(payload.title),
      role: payload.role as Role,
      siteId: payload.siteId as SiteId,
      allowedTiers: payload.allowedTiers as DataTier[],
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function getUserByIdOrEmail(identifier: string): UserSession | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, email, name, title, role, site_id, allowed_tiers FROM users WHERE id = ? OR email = ?')
    .get(identifier, identifier) as
    | {
        id: string;
        email: string;
        name: string;
        title: string;
        role: Role;
        site_id: SiteId;
        allowed_tiers: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    title: row.title,
    role: row.role,
    siteId: row.site_id,
    allowedTiers: JSON.parse(row.allowed_tiers) as DataTier[],
  };
}

export function listAllDemoPersonas(): UserSession[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, email, name, title, role, site_id, allowed_tiers FROM users ORDER BY rowid ASC')
    .all() as Array<{
    id: string;
    email: string;
    name: string;
    title: string;
    role: Role;
    site_id: SiteId;
    allowed_tiers: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    title: row.title,
    role: row.role,
    siteId: row.site_id,
    allowedTiers: JSON.parse(row.allowed_tiers) as DataTier[],
  }));
}

export async function requireAuth(
  allowedRoles?: Role[],
  resourceName = 'api_route'
): Promise<{ user: UserSession } | { error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: 'Authentication required. Please sign in at /login.' },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    logAudit({
      eventType: 'ACCESS_DENIED',
      userId: user.id,
      userRole: user.role,
      resource: resourceName,
      details: {
        reason: `Role ${user.role} is not permitted to access ${resourceName}`,
        requiredRoles: allowedRoles,
      },
    });
    return {
      error: NextResponse.json(
        {
          error: `Access denied: role ${user.role} cannot access ${resourceName}.`,
          code: 'RBAC_FORBIDDEN',
        },
        { status: 403 }
      ),
    };
  }

  return { user };
}
