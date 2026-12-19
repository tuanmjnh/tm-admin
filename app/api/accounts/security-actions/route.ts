import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAdminUser } from '@/server/auth/guard';
import { hashPassword } from '@/server/auth/password';
import {
  buildSecurityActionPreviewDiff,
  toSecurityActionActor,
} from '@/server/auth/securityActions';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  getSecurityActionRequestModel,
  type SecurityActionPayload,
  type SecurityActionRequestDoc,
} from '@/server/models/SecurityActionRequest';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createActionSchema = z.object({
  actionType: z.enum(['unlock_account', 'reset_mfa', 'reset_password', 'change_role']),
  targetAccountId: z.string().trim().min(1),
  reason: z.string().trim().min(5).max(500),
  role: z.enum(['root', 'admin', 'staff', 'customer', 'supplier']).optional(),
  roleCodes: z
    .array(z.string().trim().toLowerCase().min(1).max(40))
    .max(10)
    .optional(),
  newPassword: z.string().min(8).max(128).optional(),
  revokeSessions: z.boolean().optional().default(true),
});

function toSecurityActionDto(
  doc: SecurityActionRequestDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    actionType: doc.actionType,
    targetAccountId: doc.targetAccountId,
    targetEmail: doc.targetEmail,
    targetDisplayName: doc.targetDisplayName,
    targetRole: doc.targetRole,
    status: doc.status,
    reason: doc.reason,
    previewDiff: Array.isArray(doc.previewDiff) ? doc.previewDiff : [],
    payloadSummary: {
      role: doc.payload?.role ?? null,
      roleCodes: Array.isArray(doc.payload?.roleCodes) ? doc.payload.roleCodes : [],
      hasPasswordHash: Boolean(doc.payload?.passwordHash),
      revokeSessions: doc.payload?.revokeSessions !== false,
    },
    requestedBy: doc.requestedBy,
    reviewedBy: doc.reviewedBy ?? null,
    reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt).toISOString() : null,
    reviewNote: doc.reviewNote ?? '',
    executedAt: doc.executedAt ? new Date(doc.executedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], pendingCount: 0 },
      { headers: baseHeaders }
    );
  }

  try {
    const statusParam = req.nextUrl.searchParams.get('status')?.trim();
    const filter: Record<string, unknown> = {};
    if (
      statusParam === 'pending' ||
      statusParam === 'executed' ||
      statusParam === 'rejected' ||
      statusParam === 'cancelled'
    ) {
      filter.status = statusParam;
    }

    const SecurityActionRequest = getSecurityActionRequestModel(conn);
    const [docs, pendingCount] = await Promise.all([
      SecurityActionRequest.find(filter)
        .select('-payload.passwordHash')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean() as unknown as Promise<
        Array<SecurityActionRequestDoc & { _id: { toString: () => string } }>
      >,
      SecurityActionRequest.countDocuments({ status: 'pending' }),
    ]);

    return NextResponse.json(
      {
        connected: true,
        items: docs.map(toSecurityActionDto),
        pendingCount,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'security_actions.list_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load security action requests.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:security-actions-write', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many security action requests. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = createActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid security action draft fields.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  if (!Types.ObjectId.isValid(parsed.data.targetAccountId)) {
    return NextResponse.json(
      { error: 'Invalid target account identifier.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  if (parsed.data.actionType === 'change_role' && !parsed.data.role) {
    return NextResponse.json(
      { error: 'Target role is required for role change requests.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  if (parsed.data.actionType === 'reset_password' && !parsed.data.newPassword) {
    return NextResponse.json(
      { error: 'A new password (at least 8 characters) is required.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const target = (await Account.findById(parsed.data.targetAccountId)
      .select('-passwordHash -mfa.secretEnc -mfa.pendingSecretEnc')
      .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!target) {
      return NextResponse.json(
        { error: 'Target account not found.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    const touchesRoot =
      target.role === 'root' ||
      (parsed.data.actionType === 'change_role' && parsed.data.role === 'root');
    if (touchesRoot && auth.user.role !== 'root') {
      return NextResponse.json(
        { error: 'Forbidden: only root accounts can stage actions affecting a root account.', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    const payload: SecurityActionPayload = {
      revokeSessions: parsed.data.revokeSessions,
    };

    if (parsed.data.actionType === 'change_role') {
      payload.role = parsed.data.role;
      payload.roleCodes = Array.from(new Set(parsed.data.roleCodes ?? target.roleCodes ?? []));
    } else if (parsed.data.actionType === 'reset_password' && parsed.data.newPassword) {
      payload.passwordHash = await hashPassword(parsed.data.newPassword);
    }

    const previewDiff = buildSecurityActionPreviewDiff(parsed.data.actionType, target, payload);
    const SecurityActionRequest = getSecurityActionRequestModel(conn);

    const created = await SecurityActionRequest.create({
      actionType: parsed.data.actionType,
      targetAccountId: target._id.toString(),
      targetEmail: target.email,
      targetDisplayName: target.displayName,
      targetRole: target.role,
      status: 'pending',
      reason: parsed.data.reason,
      previewDiff,
      payload,
      requestedBy: toSecurityActionActor(auth.user),
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: `stage_security_action_${parsed.data.actionType}`,
      targetCode: target.linkedEntityCode || target.email,
      summary: `Staged ${parsed.data.actionType} approval draft for ${target.email}`,
      severity: 'warning',
      requestId,
    });

    const dto = toSecurityActionDto(
      created.toObject() as unknown as SecurityActionRequestDoc & {
        _id: { toString: () => string };
      }
    );

    return NextResponse.json(
      { ok: true, item: dto, requestId },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'security_actions.create_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to stage security action draft.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
