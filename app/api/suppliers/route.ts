import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getSupplierModel, type SupplierDoc } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createSupplierSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeSupplier(doc: SupplierDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    supplierCode: doc.supplierCode,
    name: doc.name,
    contactName: doc.contactName ?? '',
    phone: doc.phone ?? '',
    email: doc.email ?? '',
    taxCode: doc.taxCode ?? '',
    address: doc.address ?? '',
    debtBalance: doc.debtBalance ?? 0,
    note: doc.note ?? '',
    active: doc.active ?? true,
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const Supplier = getSupplierModel(conn);
    const docs = await Supplier.find().sort({ name: 1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeSupplier(d as unknown as SupplierDoc & { _id: { toString: () => string } })
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'suppliers.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load suppliers' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid supplier payload' },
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
    const Supplier = getSupplierModel(conn);
    const supplierCode = `NCC-${String(Math.floor(100 + Math.random() * 900))}`;
    const created = await Supplier.create({
      supplierCode,
      ...parsed.data,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeSupplier(
          created.toObject() as unknown as SupplierDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate supplier code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'suppliers.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create supplier' },
      { status: 500, headers: baseHeaders }
    );
  }
}
