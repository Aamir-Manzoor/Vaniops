import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/auth';
import { executeEnterpriseTool } from '@/lib/tools';

const ExecuteToolSchema = z.object({
  sessionId: z.string().optional(),
  callId: z.string().default(() => `call-${Date.now()}`),
  toolName: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(request: Request) {
  const auth = await requireAuth(undefined, 'POST /api/tools/execute');
  if ('error' in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = ExecuteToolSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid tool execution payload', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = await executeEnterpriseTool({
      user: auth.user,
      sessionId: parsed.data.sessionId,
      callId: parsed.data.callId,
      toolName: parsed.data.toolName,
      args: parsed.data.args,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('Tool execution error:', err);
    return NextResponse.json({ error: 'Tool execution failed.' }, { status: 500 });
  }
}
