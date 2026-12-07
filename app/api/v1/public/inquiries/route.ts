import { NextRequest, NextResponse } from 'next/server';
import {
  PublicCreateInquiryRequestSchema,
  type PublicCreateInquiryResponse,
} from '@tuanmjnh/tm-admin-contracts/public/v1';
import { getMongoConnection } from '@/server/db/mongodb';
import { emitRealtimeEvent } from '@/server/events/realtimeBus';
import { getInquiryModel } from '@/server/models/Inquiry';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';
import { pushAdminNotification } from '@/server/services/notificationService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function generateTicketCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `YC-${yy}${mm}-${rand}`;
}

/**
 * Public submission endpoint for TM-Site contact, warranty, and B2B wholesale inquiry forms.
 * Respects SystemConfig.publishToWebsite and strips internal-only fields (status, assignee, internalNote).
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'public:inquiries', 8, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions. Please wait a few minutes.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = PublicCreateInquiryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503, headers: baseHeaders });
  }

  try {
    const SystemConfig = getSystemConfigModel(conn);
    const configDoc = await SystemConfig.findOne({ key: 'primary' }).lean();
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { enabled: false, error: 'Public API disabled' },
        { status: 403, headers: baseHeaders }
      );
    }

    const Inquiry = getInquiryModel(conn);
    const ticketCode = generateTicketCode();
    const created = await Inquiry.create({
      type: parsed.data.type,
      customerName: parsed.data.customerName,
      phone: parsed.data.phone,
      email: parsed.data.email,
      company: parsed.data.company,
      subject: parsed.data.subject,
      message: parsed.data.message,
      priority: parsed.data.type === 'wholesale' ? 'high' : 'normal',
      status: 'new',
      assignee: '',
      internalNote: '',
      source: 'website',
      ticketCode,
    });

    const createdAtIso = created.createdAt
      ? new Date(created.createdAt).toISOString()
      : new Date().toISOString();

    // Push unread admin notification + emit realtime SSE events for immediate team visibility
    await pushAdminNotification(conn, {
      title: `[${ticketCode}] ${parsed.data.subject}`,
      message: `${parsed.data.customerName}${parsed.data.company ? ` (${parsed.data.company})` : ''} — ${parsed.data.phone || parsed.data.email}`,
      category: parsed.data.type === 'wholesale' ? 'order' : 'system',
      severity: parsed.data.type === 'wholesale' ? 'warning' : 'info',
      actor: 'Website',
    });

    emitRealtimeEvent({
      type: 'inquiry.created',
      payload: {
        ticketCode: created.ticketCode,
        type: created.type,
        customerName: created.customerName,
        subject: created.subject,
        source: 'website',
        createdAt: createdAtIso,
      },
    });

    const payload: PublicCreateInquiryResponse = {
      ok: true,
      ticketCode: created.ticketCode,
      status: 'new',
      createdAt: createdAtIso,
    };

    return NextResponse.json(payload, { status: 201, headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'public.inquiries.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to submit inquiry' },
      { status: 500, headers: baseHeaders }
    );
  }
}
