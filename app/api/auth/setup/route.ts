import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import { getAuditLogModel } from '@/server/models/AuditLog';
import {
  attachSessionCookie,
  getFallbackAccounts,
  hashPassword,
  isAdminPasscodeConfigured,
  signSessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { invalidateWorkspaceAuthCache } from '@/server/auth/guard';
import { getTmHubStatus } from '@/server/auth/tmHub';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const setupSchema = z.object({
  email: z.string().trim().email().max(160),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/)
    .optional()
    .or(z.literal('')),
  displayName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
});

/**
 * One-time first-run administrator setup endpoint.
 * Automatically locks itself once an admin account exists or ADMIN_PASSCODE / TM-Hub is configured.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:setup', 5, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many setup attempts. Please wait and try again.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  if (
    process.env.ALLOW_ADMIN_BOOTSTRAP !== 'true' ||
    isAdminPasscodeConfigured() ||
    getTmHubStatus().configured
  ) {
    return NextResponse.json(
      { error: 'Initial admin setup is disabled. Please sign in with an existing administrator account.' },
      { status: 403, headers: baseHeaders }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide a valid email, name, and password (at least 8 characters).' },
      { status: 400, headers: baseHeaders }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const passwordHash = hashPassword(parsed.data.password);

  const conn = await getMongoConnection();
  if (conn) {
    try {
      const Account = getAccountModel(conn);
      const existingAdmin = await Account.exists({ role: 'admin', active: true });
      if (existingAdmin) {
        return NextResponse.json(
          { error: 'An administrator account has already been claimed.' },
          { status: 403, headers: baseHeaders }
        );
      }

      const created = await Account.create({
        email: normalizedEmail,
        displayName: parsed.data.displayName,
        passwordHash,
        role: 'admin',
        linkedEntityCode: 'ADMIN-01',
        active: true,
        lastLoginAt: new Date(),
      });
      invalidateWorkspaceAuthCache();

      try {
        const AuditLog = getAuditLogModel(conn);
        await AuditLog.create({
          actor: created.displayName,
          module: 'settings',
          action: 'claim_initial_admin',
          targetCode: 'ADMIN-01',
          summary: `Claimed initial administrator account (${created.email})`,
          severity: 'critical',
        });
      } catch {
        // Non-blocking audit log write
      }

      const user: SessionUser = {
        id: created._id.toString(),
        email: created.email,
        displayName: created.displayName,
        role: 'admin',
        linkedEntityCode: created.linkedEntityCode,
        provider: 'local',
      };
      const session = signSessionToken(user);

      return attachSessionCookie(
        NextResponse.json(
          { ok: true, user, homeRoute: '/', token: session.token, expiresAt: session.expiresAt },
          { status: 201, headers: baseHeaders }
        ),
        session.token,
        req
      );
    } catch (err) {
      if ((err as { code?: number })?.code === 11000) {
        return NextResponse.json(
          { error: 'An account with this email already exists.' },
          { status: 409, headers: baseHeaders }
        );
      }
      logServerEvent('error', 'auth.setup.failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: 'Unable to complete admin setup' },
        { status: 500, headers: baseHeaders }
      );
    }
  }

  // Fallback in-memory account claim when MongoDB is not configured
  const fallbackStore = getFallbackAccounts();
  for (const acc of fallbackStore.values()) {
    if (acc.role === 'admin') {
      return NextResponse.json(
        { error: 'An administrator account has already been claimed.' },
        { status: 403, headers: baseHeaders }
      );
    }
  }

  const id = `local-admin-${Date.now()}`;
  fallbackStore.set(normalizedEmail, {
    id,
    email: normalizedEmail,
    displayName: parsed.data.displayName,
    passwordHash,
    role: 'admin',
    linkedEntityCode: 'ADMIN-01',
  });
  invalidateWorkspaceAuthCache();

  const user: SessionUser = {
    id,
    email: normalizedEmail,
    displayName: parsed.data.displayName,
    role: 'admin',
    linkedEntityCode: 'ADMIN-01',
    provider: 'local',
  };
  const session = signSessionToken(user);

  return attachSessionCookie(
    NextResponse.json(
      { ok: true, user, homeRoute: '/', token: session.token, expiresAt: session.expiresAt },
      { status: 201, headers: baseHeaders }
    ),
    session.token,
    req
  );
}
