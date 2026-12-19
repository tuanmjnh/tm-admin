import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import {
  isSafeAvatarUrl,
  isValidProfilePhone,
  MAX_AVATAR_URL_LENGTH,
  MAX_PROFILE_BIO_LENGTH,
  MAX_PROFILE_DISPLAY_NAME_LENGTH,
  MAX_PROFILE_PHONE_LENGTH,
} from '@/lib/profileValidation';
import { recordAuditLog } from '@/server/audit/recordAudit';
import {
  invalidateWorkspaceAuthCache,
  isCrossOriginCookieMutation,
  requireAuthenticatedUser,
} from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(MAX_PROFILE_DISPLAY_NAME_LENGTH).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,40}$/)
      .optional()
      .or(z.literal('')),
    avatar: z
      .string()
      .trim()
      .max(MAX_AVATAR_URL_LENGTH)
      .refine((v) => isSafeAvatarUrl(v), 'Invalid avatar URL')
      .optional(),
    phone: z
      .string()
      .trim()
      .max(MAX_PROFILE_PHONE_LENGTH)
      .refine((v) => isValidProfilePhone(v), 'Invalid phone number')
      .optional(),
    bio: z.string().trim().max(MAX_PROFILE_BIO_LENGTH).optional(),
  })
  .strict();

function serializeProfile(doc: AccountDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    email: doc.email,
    username: doc.username ?? '',
    displayName: doc.displayName,
    avatar: doc.avatar ?? '',
    phone: doc.phone ?? '',
    bio: doc.bio ?? '',
    role: doc.role,
    roleCodes: Array.isArray(doc.roleCodes) ? doc.roleCodes : [],
    linkedEntityCode: doc.linkedEntityCode ?? '',
    provider: 'local' as const,
    mfaEnabled: Boolean(doc.mfa?.enabled),
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimitAsync(req, 'auth:profile-read', 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  if (!Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json({ error: 'Invalid account identifier', requestId }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const doc = (await Account.findById(auth.user.id)
      .select('email username displayName avatar phone bio role roleCodes linkedEntityCode lastLoginAt createdAt mfa.enabled active')
      .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!doc || !doc.active) {
      return NextResponse.json(
        { error: 'Account not found or inactive', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      { ok: true, profile: serializeProfile(doc), requestId },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.profile.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load profile', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  if (isCrossOriginCookieMutation(req)) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected', requestId },
      { status: 403, headers: baseHeaders }
    );
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimitAsync(req, 'auth:profile-write', 25, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many profile updates. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  if (!Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json({ error: 'Invalid account identifier', requestId }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Invalid profile details. Please check your display name, username, phone, bio, or avatar URL.',
        requestId,
      },
      { status: 400, headers: baseHeaders }
    );
  }

  const updateSet: Record<string, unknown> = {};
  const updateUnset: Record<string, unknown> = {};

  if (parsed.data.displayName !== undefined) {
    updateSet.displayName = parsed.data.displayName;
  }
  if (parsed.data.username !== undefined) {
    if (parsed.data.username === '') {
      updateUnset.username = 1;
    } else {
      updateSet.username = parsed.data.username.toLowerCase();
    }
  }
  if (parsed.data.avatar !== undefined) {
    updateSet.avatar = parsed.data.avatar;
  }
  if (parsed.data.phone !== undefined) {
    updateSet.phone = parsed.data.phone;
  }
  if (parsed.data.bio !== undefined) {
    updateSet.bio = parsed.data.bio;
  }

  if (Object.keys(updateSet).length === 0 && Object.keys(updateUnset).length === 0) {
    return NextResponse.json(
      { error: 'No profile fields provided to update', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const updateQuery: Record<string, unknown> = {};
    if (Object.keys(updateSet).length > 0) updateQuery.$set = updateSet;
    if (Object.keys(updateUnset).length > 0) updateQuery.$unset = updateUnset;

    const updated = (await Account.findOneAndUpdate(
      { _id: auth.user.id, active: true },
      updateQuery,
      { new: true }
    )
      .select('email username displayName avatar phone bio role roleCodes linkedEntityCode lastLoginAt createdAt mfa.enabled')
      .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!updated) {
      return NextResponse.json(
        { error: 'Account not found or inactive', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    invalidateWorkspaceAuthCache();

    const changedKeys = [...Object.keys(updateSet), ...Object.keys(updateUnset)].join(', ');
    await recordAuditLog(conn, {
      user: {
        id: updated._id.toString(),
        displayName: updated.displayName,
        email: updated.email,
      },
      module: 'accounts',
      action: 'update_profile',
      targetCode: updated.linkedEntityCode || updated.email,
      summary: `Updated self-service profile (${changedKeys}) for ${updated.email}`,
      severity: 'info',
      requestId,
    });

    const profile = serializeProfile(updated);
    return NextResponse.json(
      { ok: true, profile, user: profile, requestId },
      { headers: baseHeaders }
    );
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return NextResponse.json(
        { error: 'Username is already in use by another account.', requestId },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'auth.profile.patch_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update profile', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
