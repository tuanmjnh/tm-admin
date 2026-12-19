import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAdminUser } from '@/server/auth/guard';
import { loadSecurityPolicy, saveSecurityPolicy } from '@/server/auth/securityPolicyStore';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const policySchema = z.object({
  mfaEnforcement: z.enum(['off', 'privileged', 'all_staff']).optional(),
  maxFailedAttempts: z.number().int().min(3).max(15).optional(),
  baseLockMinutes: z.number().int().min(5).max(120).optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  const policy = await loadSecurityPolicy(conn);
  return NextResponse.json({ ok: true, policy, requestId }, { headers: baseHeaders });
}

export async function PUT(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = policySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid security policy values.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const policy = await saveSecurityPolicy(conn, parsed.data);

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'update_security_policy',
      targetCode: 'security_policy',
      summary: `Updated security policy: mfaEnforcement=${policy.mfaEnforcement}, maxFailedAttempts=${policy.maxFailedAttempts}, baseLockMinutes=${policy.baseLockMinutes}`,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json({ ok: true, policy, requestId }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'security_policy.update_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update security policy.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
