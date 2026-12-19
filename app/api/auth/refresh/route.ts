import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { isCrossOriginCookieMutation } from '@/server/auth/guard';
import {
  attachSessionCookie,
  extractBearerToken,
  revokeSessionTokenPersistent,
  signSessionToken,
  toTmAuthSession,
  verifySessionTokenVerified,
  type SessionUser,
} from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Rotates an active standalone session token, reloading current account status and roles from MongoDB.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  if (isCrossOriginCookieMutation(req)) {
    recordAuthMetric('refresh_failed');
    logServerEvent('warn', 'auth.refresh.cross_origin_rejected', requestId);
    return NextResponse.json(
      { error: 'Cross-origin cookie mutation rejected' },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = await checkRateLimitAsync(req, 'auth:refresh', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    recordAuthMetric('refresh_failed');
    logServerEvent('warn', 'auth.refresh.rate_limited', requestId, {
      retryAfterSec: rl.retryAfterSec,
    });
    return NextResponse.json(
      { error: 'Too many refresh requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const currentToken = extractBearerToken(req);
  if (!currentToken) {
    recordAuthMetric('refresh_failed');
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401, headers: baseHeaders }
    );
  }

  const verified = await verifySessionTokenVerified(currentToken);
  if (!verified) {
    recordAuthMetric('refresh_failed');
    logServerEvent('warn', 'auth.refresh.invalid_session', requestId);
    return NextResponse.json(
      { error: 'Session expired or revoked' },
      { status: 401, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    recordAuthMetric('refresh_failed');
    logServerEvent('warn', 'auth.refresh.db_unavailable', requestId, {
      accountId: verified.user.id,
    });
    return NextResponse.json(
      { error: 'Authentication service temporarily unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  if (!Types.ObjectId.isValid(verified.user.id)) {
    recordAuthMetric('refresh_failed');
    await revokeSessionTokenPersistent(currentToken, verified.user.email, 'invalid_subject');
    return NextResponse.json(
      { error: 'Session subject is invalid' },
      { status: 401, headers: baseHeaders }
    );
  }

  let nextUser: SessionUser;
  let mfaEnabled = false;
  try {
    const Account = getAccountModel(conn);
    const doc = (await Account.findById(verified.user.id)
      .select('-passwordHash -mfa.secretEnc -mfa.pendingSecretEnc -mfa.recoveryCodeHashes')
      .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;
    if (!doc || !doc.active) {
      recordAuthMetric('refresh_failed');
      await revokeSessionTokenPersistent(currentToken, verified.user.email, 'account_disabled');
      logServerEvent('warn', 'auth.refresh.account_disabled', requestId, {
        accountId: verified.user.id,
      });
      return NextResponse.json(
        { error: 'Account is inactive or no longer exists' },
        { status: 401, headers: baseHeaders }
      );
    }
    mfaEnabled = Boolean(doc.mfa?.enabled);
    nextUser = {
      id: doc._id.toString(),
      email: doc.email,
      username: doc.username,
      displayName: doc.displayName,
      avatar: doc.avatar ?? '',
      phone: doc.phone ?? '',
      bio: doc.bio ?? '',
      role: doc.role,
      roleCodes: Array.isArray(doc.roleCodes) ? doc.roleCodes : [],
      linkedEntityCode: doc.linkedEntityCode ?? '',
      provider: 'local',
    };
  } catch (err) {
    recordAuthMetric('refresh_failed');
    logServerEvent('error', 'auth.refresh.account_lookup_failed', requestId, {
      accountId: verified.user.id,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to verify account status' },
      { status: 503, headers: baseHeaders }
    );
  }

  await revokeSessionTokenPersistent(currentToken, nextUser.email, 'refresh_rotation');
  const permissions = await resolveUserPermissions(nextUser, conn);
  const rotated = signSessionToken(nextUser);
  const count = recordAuthMetric('refresh_success');
  logServerEvent('info', 'auth.refresh.succeeded', requestId, {
    accountId: nextUser.id,
    role: nextUser.role,
    count,
  });

  return attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user: nextUser,
        mfaEnabled,
        totpEnabled: mfaEnabled,
        session: toTmAuthSession(nextUser, rotated.expiresAt, { mfaEnabled }),
        permissions,
        homeRoute: getHomeRouteForRole(nextUser.role),
        token: rotated.token,
        expiresAt: rotated.expiresAt,
      },
      { headers: baseHeaders }
    ),
    rotated.token,
    req
  );
}
