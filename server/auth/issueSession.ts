import 'server-only';
import type { Connection } from 'mongoose';
import { NextResponse, type NextRequest } from 'next/server';
import { getClearLockoutPatch } from '@/server/auth/securityPolicy';
import {
  attachSessionCookie,
  signSessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getUserSessionModel } from '@/server/models/UserSession';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';

export async function finalizeAuthenticatedSession(params: {
  conn: Connection;
  account: AccountDoc & { _id: { toString: () => string } };
  req: NextRequest;
  requestId: string;
  baseHeaders: Record<string, string>;
  extraPayload?: Record<string, unknown>;
  accountExtraSet?: Record<string, unknown>;
  accountExtraUnset?: Record<string, unknown>;
}): Promise<{ response: NextResponse; user: SessionUser }> {
  const { conn, account, req, requestId, baseHeaders, extraPayload, accountExtraSet, accountExtraUnset } =
    params;

  const Account = getAccountModel(conn);
  const updateQuery: Record<string, unknown> = {
    $set: {
      lastLoginAt: new Date(),
      ...getClearLockoutPatch(),
      ...(accountExtraSet ?? {}),
    },
  };
  if (accountExtraUnset && Object.keys(accountExtraUnset).length > 0) {
    updateQuery.$unset = accountExtraUnset;
  }

  await Account.updateOne({ _id: account._id }, updateQuery).catch(() => undefined);

  const user: SessionUser = {
    id: account._id.toString(),
    email: account.email,
    username: account.username,
    displayName: account.displayName,
    avatar: account.avatar ?? '',
    phone: account.phone ?? '',
    bio: account.bio ?? '',
    role: account.role,
    roleCodes: Array.isArray(account.roleCodes) ? account.roleCodes : [],
    linkedEntityCode: account.linkedEntityCode ?? '',
    provider: 'local',
  };

  const permissions = await resolveUserPermissions(user, conn);
  const session = signSessionToken(user);
  const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);
  const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  const clientIp = (forwardedFor || req.headers.get('x-real-ip') || '').slice(0, 80);
  const UserSession = getUserSessionModel(conn);

  await UserSession.create({
    jti: session.jti,
    accountId: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    userAgent,
    ip: clientIp,
    expiresAt: new Date(session.expiresAt),
  }).catch(() => undefined);

  const response = attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user,
        permissions,
        homeRoute: getHomeRouteForRole(user.role),
        token: session.token,
        expiresAt: session.expiresAt,
        requestId,
        ...(extraPayload ?? {}),
      },
      { headers: baseHeaders }
    ),
    session.token,
    req
  );

  return { response, user };
}
