import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminUser } from '@/server/auth/guard';
import {
  extractBearerToken,
  revokeJtiPersistent,
  verifySessionToken,
} from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRevokedSessionModel } from '@/server/models/RevokedSession';
import {
  getUserSessionModel,
  serializeUserSession,
  type UserSessionDoc,
} from '@/server/models/UserSession';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const revokeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('revoke_session'),
    jti: z.string().trim().min(8).max(80),
  }),
  z.object({
    action: z.literal('revoke_user_sessions'),
    accountId: z.string().trim().min(1).max(80),
  }),
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], activeCount: 0, revokedCount: 0 },
      { headers: baseHeaders }
    );
  }

  try {
    const rawAccountId = req.nextUrl.searchParams.get('accountId')?.trim() || '';
    const filter: Record<string, unknown> = {};
    if (rawAccountId) {
      filter.accountId = rawAccountId;
    }

    const token = extractBearerToken(req);
    const verifiedCurrent = token ? verifySessionToken(token) : null;
    const currentJti = verifiedCurrent?.jti ?? null;

    const UserSession = getUserSessionModel(conn);
    const RevokedSession = getRevokedSessionModel(conn);

    const docs = (await UserSession.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()) as unknown as Array<UserSessionDoc & { _id: { toString: () => string } }>;

    const jtis = docs.map((d) => d.jti);
    const revokedDocs = jtis.length
      ? await RevokedSession.find({ jti: { $in: jtis } })
          .select('jti revokedBy createdAt')
          .lean()
      : [];
    const revokedMap = new Map(
      revokedDocs.map((r) => [
        r.jti,
        {
          revokedAt: r.createdAt ? new Date(r.createdAt) : new Date(),
          revokedBy: r.revokedBy || '',
        },
      ])
    );

    const items = docs.map((doc) => {
      const revokedMatch = !doc.revokedAt ? revokedMap.get(doc.jti) : undefined;
      const mergedDoc = revokedMatch
        ? { ...doc, revokedAt: revokedMatch.revokedAt, revokedBy: revokedMatch.revokedBy }
        : doc;
      return serializeUserSession(mergedDoc, currentJti);
    });

    const activeCount = items.filter((s) => s.status === 'active').length;
    const revokedCount = items.filter((s) => s.status === 'revoked').length;

    return NextResponse.json(
      {
        connected: true,
        currentJti,
        activeCount,
        revokedCount,
        items,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'accounts.sessions.get_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load user sessions' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:sessions-write', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many session revocation requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid session revocation payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const UserSession = getUserSessionModel(conn);
    const now = new Date();
    const actor = auth.user.displayName || auth.user.email;

    if (parsed.data.action === 'revoke_session') {
      const target = (await UserSession.findOne({ jti: parsed.data.jti }).lean()) as
        | (UserSessionDoc & { _id: { toString: () => string } })
        | null;

      if (!target) {
        return NextResponse.json(
          { error: 'Session not found' },
          { status: 404, headers: baseHeaders }
        );
      }

      if (target.role === 'root' && auth.user.role !== 'root') {
        return NextResponse.json(
          { error: 'Only root administrators can revoke root sessions.' },
          { status: 403, headers: baseHeaders }
        );
      }

      await revokeJtiPersistent(
        target.jti,
        new Date(target.expiresAt),
        actor,
        'admin_revoke_session'
      );
      await UserSession.updateOne(
        { jti: target.jti },
        { $set: { revokedAt: now, revokedBy: actor } }
      );

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'accounts',
        action: 'Thu hồi phiên đăng nhập',
        summary: `${target.email} (${target.ip || 'unknown IP'})`,
        targetCode: target.jti.slice(0, 12),
        severity: 'warning',
        requestId,
      });

      return NextResponse.json(
        { ok: true, revokedCount: 1 },
        { headers: baseHeaders }
      );
    }

    // action === 'revoke_user_sessions'
    const targets = (await UserSession.find({
      accountId: parsed.data.accountId,
      revokedAt: null,
      expiresAt: { $gt: now },
    }).lean()) as unknown as Array<UserSessionDoc & { _id: { toString: () => string } }>;

    if (targets.some((s) => s.role === 'root') && auth.user.role !== 'root') {
      return NextResponse.json(
        { error: 'Only root administrators can revoke root sessions.' },
        { status: 403, headers: baseHeaders }
      );
    }

    for (const target of targets) {
      await revokeJtiPersistent(
        target.jti,
        new Date(target.expiresAt),
        actor,
        'admin_force_logout_all'
      );
    }

    if (targets.length > 0) {
      await UserSession.updateMany(
        { jti: { $in: targets.map((t) => t.jti) } },
        { $set: { revokedAt: now, revokedBy: actor } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'Đăng xuất toàn bộ thiết bị',
      summary: `${targets[0]?.email || parsed.data.accountId} (${targets.length} phiên)`,
      targetCode: parsed.data.accountId,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { ok: true, revokedCount: targets.length },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'accounts.sessions.revoke_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to revoke session' },
      { status: 500, headers: baseHeaders }
    );
  }
}
