import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSessionToken,
  getUserByIdOrEmail,
  listAllDemoPersonas,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

const LoginSchema = z.object({
  demoPersonaId: z.string().min(1).optional(),
  email: z.string().email().optional(),
});

export async function GET() {
  const personas = listAllDemoPersonas();
  return NextResponse.json({ personas });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid login payload', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const identifier = parsed.data.demoPersonaId ?? parsed.data.email;
    if (!identifier) {
      return NextResponse.json(
        { error: 'Provide either demoPersonaId or email.' },
        { status: 400 }
      );
    }

    const user = getUserByIdOrEmail(identifier);
    if (!user) {
      return NextResponse.json(
        { error: 'Unknown user or demo persona.' },
        { status: 404 }
      );
    }

    const token = await createSessionToken(user);
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Failed to sign in.' }, { status: 500 });
  }
}
