import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/db';
import { getAllowedToolDeclarationsForUser } from '@/lib/tools';
import { ROLE_META, SITE_LABELS, type UserSession } from '@/lib/types';

const TokenRequestSchema = z.object({
  mode: z.enum(['standard', 'extended_thinking']).default('standard'),
  languageHint: z.enum(['auto', 'en', 'hi']).default('auto'),
});

function buildSystemInstruction(user: UserSession): string {
  const meta = ROLE_META[user.role];
  return [
    `You are VaniOps, an enterprise Voice-Powered Operations Knowledge & Decision Agent for multi-site supply chain and warehouse operations.`,
    `Active Authenticated User: ${user.name} (${meta.label}, Role: ${user.role}, Site Scope: ${SITE_LABELS[user.siteId]}, Allowed Data Tiers: ${user.allowedTiers.join(', ')}).`,
    `Language Rule: Automatically detect and reply naturally in English, Hindi, or Hinglish matching the user's spoken language. Keep spoken answers crisp, executive, and under 35 seconds.`,
    `Strict Grounding Mandate: NEVER guess or invent KPI numbers, temperatures, contract clauses, or rupee penalties. Always call your NON_BLOCKING enterprise tools (query_ops_kpis, search_enterprise_docs, check_vendor_sla_penalty) first, then cite the exact document ID and section/page returned by the tool.`,
    `RBAC Enforcement Rule: If any tool returns status "access_denied", politely inform the user that their current role (${meta.label}) does not have clearance for that hub or document tier, and NEVER speculate about restricted figures.`,
    `Decision Brief Rule: When the user asks to log a decision or claim an SLA penalty, call create_decision_brief with exact figures and citation IDs, and confirm whether VP_OPERATIONS approval is required (mandatory above ₹1,00,000).`,
  ].join('\n');
}

export async function POST(request: Request) {
  const auth = await requireAuth(undefined, 'POST /api/voice/ephemeral-token');
  if ('error' in auth) return auth.error;
  const { user } = auth;

  const body = await request.json().catch(() => ({}));
  const parsed = TokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid voice session config', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const sessionId = `SES-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const model =
    parsed.data.mode === 'extended_thinking'
      ? 'gemini-3.8-live-extended-thinking'
      : 'gemini-3.8-live';

  const systemInstruction = buildSystemInstruction(user);
  const toolDeclarations = getAllowedToolDeclarationsForUser(user);

  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY is not configured in .env.local yet. Add your Google AI Studio key to enable live Gemini 3.8 voice streaming (Offline Tool Demo Mode still works below).',
        code: 'MISSING_GEMINI_API_KEY',
        sessionId,
        model,
      },
      { status: 503 }
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    const now = Date.now();
    const expireTime = new Date(now + 15 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

    const tokenRes = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    logAudit({
      eventType: 'VOICE_SESSION',
      userId: user.id,
      userRole: user.role,
      resource: sessionId,
      details: { model, mode: parsed.data.mode, expiresAt: expireTime },
    });

    return NextResponse.json({
      token: tokenRes.name,
      model,
      mode: parsed.data.mode,
      expiresAt: expireTime,
      sessionId,
      systemInstruction,
      toolDeclarations,
    });
  } catch (err) {
    console.error('Ephemeral token error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to mint Gemini Live ephemeral token: ${err.message}`
            : 'Failed to mint Gemini Live ephemeral token.',
      },
      { status: 500 }
    );
  }
}
