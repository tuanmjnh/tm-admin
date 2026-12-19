import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import {
  clearSessionCookie,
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
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const revokeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('revoke_session'),
    jti: z.string().trim().min(8).max(80),
  }),
  z.object({
    action: z.literal('revoke_other_sessions'),
  }),
  z.object({
    action: z.literal('revoke_all_sessions'),
  }),
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const token = extractBearerToken(req);
    const currentJti = token ? verifySessionToken(token)?.jti ?? null : null;

    const UserSession = getUserSessionModel(conn);
    const RevokedSession = getRevokedSessionModel(conn);

    // Strictly scoped to the authenticated user's own accountId.
    const docs = (await UserSession.find({ accountId: auth.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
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
    const otherActiveCount = items.filter((s) => s.status === 'active' && !s.isCurrent).length;

    return NextResponse.json(
      {
        ok: true,
        currentJti,
        activeCount,
        otherActiveCount,
        items,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.sessions.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load your active sessions.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:my-sessions-write', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many session requests. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAuthenticatedUser(req);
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

  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid session revocation payload.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const token = extractBearerToken(req);
    const currentJti = token ? verifySessionToken(token)?.jti ?? null : null;
    const UserSession = getUserSessionModel(conn);
    const now = new Date();
    const actor = auth.user.displayName || auth.user.email;

    if (parsed.data.action === 'revoke_session') {
      // Strictly scoped by both jti and authenticated user's accountId.
      const target = (await UserSession.findOne({
        jti: parsed.data.jti,
        accountId: auth.user.id,
      }).lean()) as (UserSessionDoc & { _id: { toString: () => string } }) | null;

      if (!target) {
        return NextResponse.json(
          { error: 'Session not found.', requestId },
          { status: 404, headers: baseHeaders }
        );
      }

      await revokeJtiPersistent(
        target.jti,
        new Date(target.expiresAt),
        actor,
        'self_revoke_session'
      );
      await UserSession.updateOne(
        { jti: target.jti, accountId: auth.user.id },
        { $set: { revokedAt: now, revokedBy: actor } }
      );

      const signedOutCurrent = Boolean(currentJti && target.jti === currentJti);
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'accounts',
        action: 'self_session_revoked',
        targetCode: target.jti.slice(0, 12),
        summary: `Revoked own session (${target.ip || 'unknown IP'})`,
        severity: 'info',
        requestId,
      });

      const res = NextResponse.json(
        { ok: true, revokedCount: 1, signedOutCurrent, requestId },
        { headers: baseHeaders }
      );
      return signedOutCurrent ? clearSessionCookie(res, req) : res;
    }

    const filter: Record<string, unknown> = {
      accountId: auth.user.id,
      revokedAt: null,
      expiresAt: { $gt: now },
    };
    const isRevokeAll = parsed.data.action === 'revoke_all_sessions';
    if (!isRevokeAll && currentJti) {
      filter.jti = { $ne: currentJti };
    }

    const targets = (await UserSession.find(filter)
      .select('jti expiresAt')
      .lean()) as Array<{ jti: string; expiresAt: Date }>;

    for (const s of targets) {
      await revokeJtiPersistent(
        s.jti,
        new Date(s.expiresAt),
        actor,
        isRevokeAll ? 'self_revoke_all_sessions' : 'self_revoke_other_sessions'
      );
    }

    if (targets.length > 0) {
      await UserSession.updateMany(
        { jti: { $in: targets.map((t) => t.jti) }, accountId: auth.user.id },
        { $set: { revokedAt: now, revokedBy: actor } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: isRevokeAll ? 'self_all_sessions_revoked' : 'self_other_sessions_revoked',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `${isRevokeAll ? 'Revoked all' : 'Revoked other'} sessions (${targets.length})`,
      severity: 'warning',
      requestId,
    });

    const res = NextResponse.json(
      { ok: true, revokedCount: targets.length, signedOutCurrent: isRevokeAll, requestId },
      { headers: baseHeaders }
    );
    return isRevokeAll ? clearSessionCookie(res, req) : res;
  } catch (err) {
    logServerEvent('error', 'auth.sessions.revoke_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to revoke sessions right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
