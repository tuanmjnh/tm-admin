import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAdminUser } from '@/server/auth/guard';
import {
  evaluateSecurityActionApproval,
  executeSecurityActionRequest,
  toSecurityActionActor,
} from '@/server/auth/securityActions';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getSecurityActionRequestModel,
  type SecurityActionRequestDoc,
} from '@/server/models/SecurityActionRequest';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const decisionSchema = z.object({
  decision: z.enum(['approve', 'reject', 'cancel']),
  reviewNote: z.string().trim().max(500).optional().default(''),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:security-actions-decision', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many review requests. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid security action request identifier.', requestId },
      { status: 400, headers: baseHeaders }
    );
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

  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid decision payload.', requestId },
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
    const SecurityActionRequest = getSecurityActionRequestModel(conn);
    const existing = (await SecurityActionRequest.findById(id).lean()) as
      | (SecurityActionRequestDoc & { _id: { toString: () => string } })
      | null;

    if (!existing) {
      return NextResponse.json(
        { error: 'Security action draft not found.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    const evaluation = evaluateSecurityActionApproval(auth.user, existing, parsed.data.decision);
    if (!evaluation.allowed) {
      return NextResponse.json(
        { error: evaluation.error, code: evaluation.code, requestId },
        { status: evaluation.status, headers: baseHeaders }
      );
    }

    const nextStatus =
      parsed.data.decision === 'approve'
        ? 'executed'
        : parsed.data.decision === 'reject'
          ? 'rejected'
          : 'cancelled';

    const now = new Date();
    const claimed = (await SecurityActionRequest.findOneAndUpdate(
      { _id: existing._id, status: 'pending' },
      {
        $set: {
          status: nextStatus,
          reviewedBy: toSecurityActionActor(auth.user),
          reviewedAt: now,
          reviewNote: parsed.data.reviewNote,
          ...(nextStatus === 'executed' ? { executedAt: now } : {}),
        },
      },
      { new: true }
    ).lean()) as (SecurityActionRequestDoc & { _id: { toString: () => string } }) | null;

    if (!claimed) {
      return NextResponse.json(
        { error: 'This request has already been processed.', code: 'ALREADY_DECIDED', requestId },
        { status: 409, headers: baseHeaders }
      );
    }

    let revokedSessions = 0;
    if (parsed.data.decision === 'approve') {
      const execResult = await executeSecurityActionRequest(conn, claimed, auth.user, requestId);
      if (!execResult.ok) {
        // Revert draft to pending so it can be retried or rejected cleanly.
        await SecurityActionRequest.updateOne(
          { _id: existing._id },
          {
            $set: { status: 'pending', reviewNote: parsed.data.reviewNote },
            $unset: { reviewedBy: 1, reviewedAt: 1, executedAt: 1 },
          }
        );
        return NextResponse.json(
          { error: execResult.error, requestId },
          { status: execResult.status, headers: baseHeaders }
        );
      }
      revokedSessions = execResult.revokedSessions;
      // Clear staged password hash once applied so secrets don't linger in history.
      if (claimed.actionType === 'reset_password') {
        await SecurityActionRequest.updateOne(
          { _id: existing._id },
          { $unset: { 'payload.passwordHash': 1 } }
        ).catch(() => undefined);
      }
    } else {
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'accounts',
        action: `security_action_${nextStatus}`,
        targetCode: existing.targetEmail,
        summary: `${nextStatus === 'rejected' ? 'Rejected' : 'Cancelled'} ${existing.actionType} draft for ${existing.targetEmail}`,
        severity: 'warning',
        requestId,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        id: existing._id.toString(),
        status: nextStatus,
        revokedSessions,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'security_actions.decision_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to process security action decision.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
