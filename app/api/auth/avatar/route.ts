import { NextRequest, NextResponse } from 'next/server';
import { MAX_AVATAR_UPLOAD_BYTES } from '@/lib/profileValidation';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { isCrossOriginCookieMutation, requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { detectVerifiedMime, saveLocalUpload } from '@/server/media/storage';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Self-service avatar image upload for authenticated users without full `content:create`
 * media library permissions (e.g., customer, supplier, or restricted staff accounts).
 * Validates magic bytes strictly (rejects SVG/HTML/JS) and caps size at 2 MB.
 */
export async function POST(req: NextRequest) {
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

  const rl = await checkRateLimitAsync(req, 'auth:avatar-upload', 12, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many avatar uploads. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    return NextResponse.json(
      { error: 'Expected multipart/form-data upload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const formData = await req.formData();
    const rawFile = formData.get('file') ?? formData.get('files');
    if (!(rawFile instanceof File) || rawFile.size <= 0) {
      return NextResponse.json(
        { error: 'Please select an image file to upload.', requestId },
        { status: 400, headers: baseHeaders }
      );
    }

    if (rawFile.size > MAX_AVATAR_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Avatar image must be 2 MB or smaller.', requestId },
        { status: 400, headers: baseHeaders }
      );
    }

    const buffer = Buffer.from(await rawFile.arrayBuffer());
    const verified = detectVerifiedMime(buffer, rawFile.type, rawFile.name);
    if (!verified || verified.resourceType !== 'image') {
      return NextResponse.json(
        {
          error: 'Only JPG, PNG, WebP, GIF, or AVIF images are allowed for avatars.',
          requestId,
        },
        { status: 400, headers: baseHeaders }
      );
    }

    const stored = await saveLocalUpload({
      buffer,
      originalName: `avatar-${auth.user.id.slice(-6)}-${rawFile.name || 'image'}`,
      declaredMime: verified.mimeType,
      folder: 'general',
    });

    const conn = await getMongoConnection();
    if (conn) {
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'accounts',
        action: 'upload_avatar',
        targetCode: auth.user.linkedEntityCode || auth.user.email,
        summary: `Uploaded self-service avatar (${verified.mimeType}, ${stored.sizeKb} KB)`,
        severity: 'info',
        requestId,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        url: stored.url,
        width: stored.width,
        height: stored.height,
        sizeKb: stored.sizeKb,
        requestId,
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.avatar.upload_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to upload avatar image right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
