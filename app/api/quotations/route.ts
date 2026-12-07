import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getQuotationModel,
  serializeQuotation,
} from '@/server/models/Quotation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { createQuotation } from '@/server/services/quotationService';
import { createQuotationSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      total: 'total',
      quoteCode: 'quoteCode',
      status: 'status',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'])
    );
    const channel = pickAllowedParam(searchParams, 'channel', new Set(['admin', 'portal']));
    const customerId = pickTrimmedParam(searchParams, 'customerId', 64);
    if (status) filter.status = status;
    if (channel) filter.channel = channel;
    if (customerId) filter.customerId = customerId;
    applySearchFilter(filter, query.q, [
      'quoteCode',
      'customerName',
      'customerPhone',
      'customerEmail',
      'customerNote',
    ]);

    const Quotation = getQuotationModel(conn);
    const [docs, total] = await Promise.all([
      Quotation.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Quotation.countDocuments(filter),
    ]);

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((doc) =>
          serializeQuotation(
            doc as unknown as Record<string, unknown> & { _id: { toString: () => string } }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'quotations.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load quotations' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createQuotationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid quotation payload', details: parsed.error.flatten().fieldErrors },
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
    const item = await createQuotation(conn, {
      data: parsed.data,
      user: auth.user,
    });
    return NextResponse.json({ connected: true, item }, { status: 201, headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'quotations.create_failed',
      fallbackMessage: 'Unable to create quotation',
      headers: baseHeaders,
    });
  }
}
