import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  attachSessionCookie,
  extractBearerToken,
  revokeSessionToken,
  signSessionToken,
  verifySessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { getHomeRouteForRole } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Rotates an active Bearer session token.
 * Verifies the user is still active in MongoDB (for local accounts), revokes the old jti,
 * and issues a fresh 12-hour signed Bearer token.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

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

  const verified = verifySessionToken(currentToken);
  if (!verified) {
    return NextResponse.json(
      { error: 'Session expired or revoked' },
      { status: 401, headers: baseHeaders }
    );
  }

  let nextUser: SessionUser = verified.user;

  if (verified.user.provider === 'local' && Types.ObjectId.isValid(verified.user.id)) {
    const conn = await getMongoConnection();
    if (conn) {
      try {
        const Account = getAccountModel(conn);
        const doc = (await Account.findById(verified.user.id).select('-passwordHash').lean()) as
          | (AccountDoc & { _id: { toString: () => string } })
          | null;
        if (!doc || !doc.active) {
          revokeSessionToken(currentToken);
          return NextResponse.json(
            { error: 'Account is disabled or no longer exists' },
            { status: 401, headers: baseHeaders }
          );
        }
        nextUser = {
          id: doc._id.toString(),
          email: doc.email,
          displayName: doc.displayName,
          role: doc.role,
          linkedEntityCode: doc.linkedEntityCode ?? '',
          provider: 'local',
        };
      } catch (err) {
        logServerEvent('error', 'auth.refresh.failed', requestId, {
          error: err instanceof Error ? err.message : 'unknown',
        });
        return NextResponse.json(
          { error: 'Unable to refresh session' },
          { status: 500, headers: baseHeaders }
        );
      }
    }
  }

  revokeSessionToken(currentToken);
  const rotated = signSessionToken(nextUser);

  return attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user: nextUser,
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
