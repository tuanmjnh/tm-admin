import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { isCrossOriginCookieMutation } from '@/server/auth/guard';
import {
  attachSessionCookie,
  extractBearerToken,
  revokeSessionTokenPersistent,
  signSessionToken,
  verifySessionTokenVerified,
  type SessionUser,
} from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Rotates an active standalone session token, reloading current account status and roles from MongoDB.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  if (isCrossOriginCookieMutation(req)) {
    return NextResponse.json(
      { error: 'Cross-origin cookie mutation rejected' },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, 'auth:refresh', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many refresh requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const currentToken = extractBearerToken(req);
  if (!currentToken) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401, headers: baseHeaders }
    );
  }

  const verified = await verifySessionTokenVerified(currentToken);
  if (!verified) {
    return NextResponse.json(
      { error: 'Session expired or revoked' },
      { status: 401, headers: baseHeaders }
    );
  }

  let nextUser: SessionUser = verified.user;
  const conn = await getMongoConnection();
  if (conn && Types.ObjectId.isValid(verified.user.id)) {
    try {
      const Account = getAccountModel(conn);
      const doc = (await Account.findById(verified.user.id)
        .select('-passwordHash')
        .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;
      if (!doc || !doc.active) {
        await revokeSessionTokenPersistent(currentToken, verified.user.email, 'account_disabled');
        return NextResponse.json(
          { error: 'Account is inactive or no longer exists' },
          { status: 401, headers: baseHeaders }
        );
      }
      nextUser = {
        id: doc._id.toString(),
        email: doc.email,
        username: doc.username,
        displayName: doc.displayName,
        role: doc.role,
        roleCodes: Array.isArray(doc.roleCodes) ? doc.roleCodes : [],
        linkedEntityCode: doc.linkedEntityCode ?? '',
        provider: 'local',
      };
    } catch {
      // Keep verified claims if DB lookup transiently fails
    }
  }

  await revokeSessionTokenPersistent(currentToken, nextUser.email, 'refresh_rotation');
  const permissions = await resolveUserPermissions(nextUser, conn);
  const rotated = signSessionToken(nextUser);

  return attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user: nextUser,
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
