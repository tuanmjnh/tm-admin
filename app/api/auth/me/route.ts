import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getAuthenticatedUserVerified, toTmAuthSession } from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import { getRequestId } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:me', 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const [user, conn] = await Promise.all([
    getAuthenticatedUserVerified(req),
    getMongoConnection(),
  ]);

  let hydratedUser = user;
  let mfaEnabled = false;
  if (user && conn && Types.ObjectId.isValid(user.id)) {
    try {
      const Account = getAccountModel(conn);
      const doc = (await Account.findById(user.id)
        .select('displayName username avatar phone bio mfa.enabled')
        .lean()) as {
        displayName?: string;
        username?: string;
        avatar?: string;
        phone?: string;
        bio?: string;
        mfa?: { enabled?: boolean };
      } | null;
      mfaEnabled = Boolean(doc?.mfa?.enabled);
      if (doc) {
        hydratedUser = {
          ...user,
          displayName: doc.displayName || user.displayName,
          username: doc.username ?? user.username,
          avatar: doc.avatar ?? '',
          phone: doc.phone ?? '',
          bio: doc.bio ?? '',
        };
      }
    } catch {
      mfaEnabled = false;
    }
  }

  const permissions = hydratedUser ? await resolveUserPermissions(hydratedUser, conn) : {};

  return NextResponse.json(
    {
      authenticated: Boolean(hydratedUser),
      user: hydratedUser,
      mfaEnabled: hydratedUser ? mfaEnabled : false,
      totpEnabled: hydratedUser ? mfaEnabled : false,
      session: toTmAuthSession(hydratedUser, undefined, { mfaEnabled }),
      permissions,
      homeRoute: hydratedUser ? getHomeRouteForRole(hydratedUser.role) : null,
      authMode: 'standalone',
    },
    { headers: baseHeaders }
  );
}
