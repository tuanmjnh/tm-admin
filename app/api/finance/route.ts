import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getFinanceTransactionModel,
  type FinanceTransactionDoc,
} from '@/server/models/FinanceTransaction';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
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

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const FinanceTx = getFinanceTransactionModel(conn);
    const docs = await FinanceTx.find().sort({ txDate: -1, createdAt: -1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeTx(d as unknown as FinanceTransactionDoc & { _id: { toString: () => string } })
        ),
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
    const prefix = parsed.data.type === 'income' ? 'PT' : 'PC';
    const txCode = `${prefix}-${new Date().getFullYear().toString().slice(-2)}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const created = await FinanceTx.create({
      txCode,
      ...parsed.data,
      txDate: new Date(),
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
