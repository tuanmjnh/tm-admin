import 'server-only';
import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { AccountRole } from '@/server/policies/permissions';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  linkedEntityCode: string;
  provider: 'local' | 'passcode' | 'tm-hub';
}

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  role: AccountRole;
  code: string;
  prv: SessionUser['provider'];
  jti: string;
  iat: number;
  exp: number;
}

interface FallbackAccountRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: AccountRole;
  linkedEntityCode: string;
}

declare global {
  var __tmSessionSecret: Buffer | undefined;
  var __tmRevokedJtis: Map<string, number> | undefined;
  var __tmFallbackAccounts: Map<string, FallbackAccountRecord> | undefined;
}

export const SESSION_COOKIE_NAME = 'tm_admin_session';
const SESSION_TTL_SEC = 60 * 60 * 12; // 12 hours

function getSigningKey(): Buffer {
  const envSecret =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.TM_HUB_APP_SECRET?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    process.env.MONGODB_URI?.trim() ||
    (process.env.NODE_ENV !== 'production' ? `tm-admin-dev:${process.cwd()}` : '');
  if (envSecret && envSecret.length >= 8) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (!global.__tmSessionSecret) {
    global.__tmSessionSecret = crypto.randomBytes(32);
  }
  return global.__tmSessionSecret;
}

function getRevokedStore(): Map<string, number> {
  if (!global.__tmRevokedJtis) {
    global.__tmRevokedJtis = new Map<string, number>();
  }
  return global.__tmRevokedJtis;
}

export function getFallbackAccounts(): Map<string, FallbackAccountRecord> {
  if (!global.__tmFallbackAccounts) {
    global.__tmFallbackAccounts = new Map<string, FallbackAccountRecord>();
  }
  return global.__tmFallbackAccounts;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyConfiguredAdminPasscode(input: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured) return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function isAdminPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE?.trim());
}

export function signSessionToken(user: SessionUser): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + SESSION_TTL_SEC;
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.displayName,
    role: user.role,
    code: user.linkedEntityCode,
    prv: user.provider,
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

export function verifySessionToken(token: string): { user: SessionUser; jti: string; exp: number } | null {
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

    const revoked = getRevokedStore();
    if (revoked.has(parsed.jti)) return null;

    return {
      jti: parsed.jti,
      exp: parsed.exp,
      user: {
        id: parsed.sub,
        email: parsed.email,
        displayName: parsed.name,
        role: parsed.role,
        linkedEntityCode: parsed.code ?? '',
        provider: parsed.prv,
      },
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const verified = verifySessionToken(token);
  if (!verified) return;
  const store = getRevokedStore();
  store.set(verified.jti, verified.exp);
  // Cleanup expired revocations
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of store.entries()) {
    if (exp <= nowSec) store.delete(jti);
  }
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

export function getAuthenticatedUser(req: NextRequest): SessionUser | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifySessionToken(token)?.user ?? null;
}
