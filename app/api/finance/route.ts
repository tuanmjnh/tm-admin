import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getFinanceTransactionModel,
  type FinanceTransactionDoc,
} from '@/server/models/FinanceTransaction';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
} from '@/server/api/listQuery';
import { generateNextSequentialCode } from '@/server/services/codeGenerator';
import { createFinanceTxSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeTx(doc: FinanceTransactionDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    txCode: doc.txCode,
    type: doc.type,
    category: doc.category,
    amount: doc.amount ?? 0,
    paymentMethod: doc.paymentMethod,
    referenceCode: doc.referenceCode ?? '',
    counterparty: doc.counterparty ?? '',
    status: doc.status,
    note: doc.note ?? '',
    txDate: formatDate(doc.txDate ?? doc.createdAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'finance', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { txDate: -1, createdAt: -1 },
    sortMap: {
      txDate: { txDate: -1, createdAt: -1 },
      createdAt: 'createdAt',
      amount: 'amount',
      txCode: 'txCode',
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
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const type = pickAllowedParam(searchParams, 'type', new Set(['income', 'expense']));
    const status = pickAllowedParam(searchParams, 'status', new Set(['completed', 'pending']));
    const paymentMethod = pickAllowedParam(
      searchParams,
      'paymentMethod',
      new Set(['cash', 'bank_transfer', 'card'])
    );
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    applySearchFilter(filter, query.q, [
      'txCode',
      'category',
      'referenceCode',
      'counterparty',
      'note',
    ]);

    const FinanceTx = getFinanceTransactionModel(conn);
    const [docs, total] = await Promise.all([
      FinanceTx.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      FinanceTx.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeTx(d as unknown as FinanceTransactionDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'finance.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load finance ledger' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'finance', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createFinanceTxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid transaction payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const FinanceTx = getFinanceTransactionModel(conn);
    const prefix = parsed.data.type === 'income' ? 'PT-' : 'PC-';
    const txCode = await generateNextSequentialCode(conn, {
      prefix,
      collectionName: 'finance_transactions',
      codeField: 'txCode',
    });

    const created = await FinanceTx.create({
      txCode,
      ...parsed.data,
      txDate: new Date(),
    });
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'finance',
      action: parsed.data.type === 'income' ? 'Tạo phiếu thu' : 'Tạo phiếu chi',
      summary: `${txCode} · ${parsed.data.category} (${parsed.data.amount.toLocaleString('vi-VN')} ₫)`,
      targetCode: txCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeTx(
          created.toObject() as unknown as FinanceTransactionDoc & {
            _id: { toString: () => string };
          }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'finance.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create transaction' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
