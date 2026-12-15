import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getInquiryModel, serializeInquiry, type InquiryDoc } from '@/server/models/Inquiry';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const replySchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(5000),
  channel: z.enum(['email', 'note']).default('email'),
  nextStatus: z.enum(['in_progress', 'resolved']).optional(),
});

async function trySendResendEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<'sent' | 'logged' | 'failed'> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return 'logged';
  const from = process.env.RESEND_FROM_EMAIL?.trim() || 'onboarding@resend.dev';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
    });
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:inquiry-reply', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many reply requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireWorkspacePermission(req, 'customers', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id || !isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid inquiry ID' }, { status: 400, headers: baseHeaders });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = replySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid reply payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Inquiry = getInquiryModel(conn);
    const existing = await Inquiry.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Inquiry not found' }, { status: 404, headers: baseHeaders });
    }

    let deliveryStatus: 'sent' | 'logged' | 'failed' = 'logged';
    if (parsed.data.channel === 'email' && existing.email?.trim()) {
      deliveryStatus = await trySendResendEmail({
        to: existing.email.trim(),
        subject: parsed.data.subject,
        text: parsed.data.body,
      });
    }

    const replyEntry = {
      id: crypto.randomBytes(8).toString('hex'),
      subject: parsed.data.subject,
      body: parsed.data.body,
      sentBy: auth.user.displayName || auth.user.email,
      sentAt: new Date(),
      channel: parsed.data.channel,
      deliveryStatus,
    };

    const updateOps: Record<string, unknown> = {
      $push: { replies: replyEntry },
    };
    if (parsed.data.nextStatus) {
      updateOps.$set = { status: parsed.data.nextStatus };
    }

    const updated = await Inquiry.findByIdAndUpdate(id, updateOps, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ error: 'Inquiry not found' }, { status: 404, headers: baseHeaders });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'inquiries',
      action: parsed.data.channel === 'email' ? 'Phản hồi email yêu cầu' : 'Ghi chú xử lý yêu cầu',
      summary: `${existing.ticketCode} · ${parsed.data.subject}`,
      targetCode: existing.ticketCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        deliveryStatus,
        item: serializeInquiry(
          updated as unknown as InquiryDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'inquiries.reply_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to send inquiry reply' },
      { status: 500, headers: baseHeaders }
    );
  }
}
