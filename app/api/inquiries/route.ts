import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getInquiryModel,
  serializeInquiry,
  type InquiryDoc,
} from '@/server/models/Inquiry';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { emitRealtimeEvent } from '@/server/events/realtimeBus';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { pushAdminNotification } from '@/server/services/notificationService';
import { createInquirySchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function generateTicketCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `YC-${yy}${mm}-${rand}`;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { headers: baseHeaders });
  }

  try {
    const Inquiry = getInquiryModel(conn);
    const docs = await Inquiry.find().sort({ createdAt: -1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeInquiry(d as unknown as InquiryDoc & { _id: { toString: () => string } })
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'inquiries.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load inquiries' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createInquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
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
    const created = await Inquiry.create({
      ...parsed.data,
      ticketCode: generateTicketCode(),
    });
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Tạo yêu cầu tư vấn',
      summary: `${created.ticketCode} · ${created.customerName}`,
      targetCode: created.ticketCode,
      severity: 'info',
      requestId,
    });
    const item = serializeInquiry(
      created as unknown as InquiryDoc & { _id: { toString: () => string } }
    );
    await pushAdminNotification(conn, {
      title: `[${created.ticketCode}] ${created.subject}`,
      message: `${created.customerName}${created.phone ? ` — ${created.phone}` : ''}`,
      category: created.type === 'wholesale' ? 'order' : 'system',
      severity: created.type === 'wholesale' ? 'warning' : 'info',
      actor: auth.user.displayName || 'Admin',
    });
    emitRealtimeEvent({
      type: 'inquiry.created',
      payload: {
        ticketCode: created.ticketCode,
        type: created.type,
        customerName: created.customerName,
        subject: created.subject,
        source: created.source || 'admin',
        createdAt: item.createdAt,
      },
    });
    return NextResponse.json(
      {
        connected: true,
        item,
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'inquiries.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create inquiry' },
      { status: 500, headers: baseHeaders }
    );
  }
}
