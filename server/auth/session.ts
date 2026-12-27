import 'server-only';
import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import {
  unauthenticatedSession,
  type AuthSession,
  type AuthUser as TmAuthUser,
} from '@tuanmjnh/tm-auth';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRevokedSessionModel } from '@/server/models/RevokedSession';
import type { AccountRole } from '@/server/policies/permissions';

export interface SessionUser {
  id: string;
  email: string;
  username?: string;
  displayName: string;
  avatar?: string;
  phone?: string;
  bio?: string;
  role: AccountRole;
  roleCodes: string[];
  linkedEntityCode: string;
  provider: 'local' | 'google';
}

export type MfaChallengeMode = 'mfa_verify' | 'mfa_setup';

interface MfaChallengePayload {
  sub: string;
  email: string;
  role: AccountRole;
  typ: MfaChallengeMode;
  jti: string;
  iat: number;
  exp: number;
}

const MFA_CHALLENGE_TTL_SEC = 60 * 10; // 10 minutes

interface TokenPayload {
  sub: string;
  email: string;
  username?: string;
  name: string;
  role: AccountRole;
  roles?: string[];
  code: string;
  prv: 'local' | 'google';
  jti: string;
  iat: number;
  exp: number;
}

declare global {
  var __tmRevokedJtis: Map<string, number> | undefined;
}

export const SESSION_COOKIE_NAME = 'tm_admin_session';
const SESSION_TTL_SEC = 60 * 60 * 12; // 12 hours
const MIN_SESSION_SECRET_LENGTH = 32;

function getSigningKey(): Buffer {
  const envSecret = process.env.AUTH_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= MIN_SESSION_SECRET_LENGTH) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    // Fail closed: production must never sign or verify sessions with a derived or per-process key.
    throw new Error(
      `AUTH_SESSION_SECRET must be set to at least ${MIN_SESSION_SECRET_LENGTH} characters in production.`
    );
  }
  // Development only: a stable key, so restarting the dev server does not invalidate every session.
  return crypto.createHash('sha256').update(`tm-admin-dev:${process.cwd()}`).digest();
}

function getRevokedStore(): Map<string, number> {
  if (!global.__tmRevokedJtis) {
    global.__tmRevokedJtis = new Map<string, number>();
  }
  return global.__tmRevokedJtis;
}

function pruneRevokedMemoryStore(): void {
  const store = getRevokedStore();
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of store.entries()) {
    if (exp <= nowSec) store.delete(jti);
  }
}

/**
 * Adapts a verified TM-Admin `SessionUser` into the canonical `@tuanmjnh/tm-auth`
 * `AuthSession` contract for cross-module interoperability.
 */
export function toTmAuthSession(
  user: SessionUser | null,
  expiresAt?: string,
  options?: { mfaEnabled?: boolean }
): AuthSession {
  if (!user) return unauthenticatedSession(false);
  const authUser: TmAuthUser = {
    id: user.id,
    provider: user.provider,
    email: user.email,
    name: user.displayName,
    avatarUrl: user.avatar || undefined,
    claims: {
      role: user.role,
      roles: [user.role, ...user.roleCodes],
      roleCodes: user.roleCodes,
      linkedEntityCode: user.linkedEntityCode,
      username: user.username ?? '',
      ...(typeof options?.mfaEnabled === 'boolean'
        ? { mfaEnabled: options.mfaEnabled, totpEnabled: options.mfaEnabled }
        : {}),
    },
  };
  return {
    user: authUser,
    state: 'authenticated',
    expiresAt,
    canRefresh: true,
  };
}

export function signSessionToken(user: SessionUser): {
  token: string;
  jti: string;
  expiresAt: string;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + SESSION_TTL_SEC;
  const normalizedRoles = Array.isArray(user.roleCodes) ? user.roleCodes.filter(Boolean) : [];
  const jti = crypto.randomBytes(12).toString('hex');

  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    username: user.username,
    name: user.displayName,
    role: user.role,
    roles: normalizedRoles,
    code: user.linkedEntityCode,
    prv: user.provider,
    jti,
    iat: nowSec,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    jti,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySessionToken(
  token: string
): { user: SessionUser; jti: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp <= nowSec) return null;
    if (parsed.prv !== 'local' && parsed.prv !== 'google') return null;
    // Reject any MFA challenge token presented as a regular session token.
    if ((parsed as unknown as { typ?: string }).typ) return null;

    const revoked = getRevokedStore();
    if (revoked.has(parsed.jti)) return null;

    const roleCodes = Array.isArray(parsed.roles) ? parsed.roles : [];

    return {
      jti: parsed.jti,
      exp: parsed.exp,
      user: {
        id: parsed.sub,
        email: parsed.email,
        username: parsed.username,
        displayName: parsed.name,
        role: parsed.role,
        roleCodes,
        linkedEntityCode: parsed.code ?? '',
        provider: parsed.prv,
      },
    };
  } catch {
    return null;
  }
}

export async function isJtiRevokedPersistent(jti: string): Promise<boolean> {
  const store = getRevokedStore();
  if (store.has(jti)) return true;

  const conn = await getMongoConnection();
  // Fail closed: if MongoDB is unreachable (getMongoConnection returns null instead of throwing),
  // revocation state cannot be verified, so the session must be treated as revoked.
  if (!conn) return true;
  try {
    const RevokedSession = getRevokedSessionModel(conn);
    const hit = await RevokedSession.findOne({ jti }).select('expiresAt').lean();
    if (hit) {
      const expSec = Math.floor(new Date(hit.expiresAt).getTime() / 1000);
      store.set(jti, expSec);
      return true;
    }
    return false;
  } catch {
    // Fail closed: if revocation state cannot be read, the session is treated as revoked.
    return true;
  }
}

export async function verifySessionTokenVerified(
  token: string
): Promise<{ user: SessionUser; jti: string; exp: number } | null> {
  const verified = verifySessionToken(token);
  if (!verified) return null;
  if (await isJtiRevokedPersistent(verified.jti)) {
    return null;
  }
  return verified;
}

export async function revokeJtiPersistent(
  jti: string,
  expiresAt: Date,
  revokedBy = '',
  reason = 'admin_revoke'
): Promise<void> {
  if (!jti) return;
  const expSec = Math.floor(expiresAt.getTime() / 1000);
  const store = getRevokedStore();
  store.set(jti, expSec);
  pruneRevokedMemoryStore();

  const conn = await getMongoConnection();
  if (!conn) return;
  try {
    const RevokedSession = getRevokedSessionModel(conn);
    await RevokedSession.updateOne(
      { jti },
      {
        $setOnInsert: {
          jti,
          expiresAt,
          revokedBy,
          reason,
        },
      },
      { upsert: true }
    );
  } catch {
    // Memory revocation already applied; DB TTL persistence is best-effort if DB momentarily unavailable
  }
}

export async function revokeSessionTokenPersistent(
  token: string,
  revokedBy = '',
  reason = 'logout'
): Promise<void> {
  const verified = verifySessionToken(token);
  if (!verified) return;

  await revokeJtiPersistent(
    verified.jti,
    new Date(verified.exp * 1000),
    revokedBy || verified.user.email,
    reason
  );
}

export function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')?.trim();
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token.length > 0) return token;
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  return cookieToken && cookieToken.length > 0 ? cookieToken : null;
}

function isHttpsRequest(req?: NextRequest): boolean {
  const origin = req?.headers.get('origin') || req?.headers.get('referer') || '';
  if (origin.startsWith('https://')) return true;

  const forwardedProto = req?.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (req?.nextUrl?.protocol === 'https:') return true;

  const host = (req?.headers.get('x-forwarded-host') || req?.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    return true;
  }

  return process.env.NODE_ENV === 'production';
}

function buildSessionCookieOptions(req: NextRequest | undefined, maxAge: number) {
  const https = isHttpsRequest(req);
  return {
    httpOnly: true,
    sameSite: (https ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    secure: https,
    partitioned: https ? true : undefined,
    maxAge,
  };
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  req?: NextRequest
): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(req, SESSION_TTL_SEC));
  return res;
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, '', buildSessionCookieOptions(req, 0));
  return res;
}

export function signMfaChallengeToken(params: {
  accountId: string;
  email: string;
  role: AccountRole;
  mode: MfaChallengeMode;
}): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + MFA_CHALLENGE_TTL_SEC;
  const payload: MfaChallengePayload = {
    sub: params.accountId,
    email: params.email,
    role: params.role,
    typ: params.mode,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: nowSec,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyMfaChallengeToken(
  token: string,
  expectedMode: MfaChallengeMode
): { accountId: string; email: string; role: AccountRole; mode: MfaChallengeMode; jti: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as MfaChallengePayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp <= nowSec) return null;
    if (parsed.typ !== expectedMode) return null;
    if (!parsed.sub || !parsed.email || !parsed.jti) return null;
    return {
      accountId: parsed.sub,
      email: parsed.email,
      role: parsed.role,
      mode: parsed.typ,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedUserVerified(req: NextRequest): Promise<SessionUser | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const verified = await verifySessionTokenVerified(token);
  return verified?.user ?? null;
}
