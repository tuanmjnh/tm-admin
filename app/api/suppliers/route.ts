import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getSupplierModel, type SupplierDoc } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createSupplierSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractSupplierName(raw: Record<string, unknown>, fallbackId: string): string {
  if (typeof raw.name === 'string' && raw.name.trim()) return raw.name.trim();
  if (typeof raw.title === 'string' && raw.title.trim()) return raw.title.trim();
  if (raw.title && typeof raw.title === 'object') {
    const t = raw.title as Record<string, unknown>;
    const first = t.vi ?? t.en ?? Object.values(t)[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
  }
  return String(raw.code ?? raw.supplierCode ?? fallbackId);
}

function serializeSupplier(doc: SupplierDoc & { _id: { toString: () => string } }) {
  const raw = doc as unknown as Record<string, unknown>;
  const supplierCode = String(raw.supplierCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase());
  const statusStr = typeof raw.status === 'string' ? raw.status.toLowerCase() : '';
  const active =
    typeof raw.active === 'boolean'
      ? raw.active
      : statusStr
        ? statusStr === 'active' || statusStr === '1'
        : true;

  return {
    id: doc._id.toString(),
    supplierCode,
    name: extractSupplierName(raw, supplierCode),
    contactName: String(raw.contactName ?? ''),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    taxCode: String(raw.taxCode ?? ''),
    address: String(raw.address ?? ''),
    debtBalance: Number(raw.debtBalance ?? 0) || 0,
    note: String(raw.note ?? ''),
    active,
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
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo nhà cung cấp',
      summary: `${supplierCode} · ${parsed.data.name}`,
      targetCode: supplierCode,
      severity: 'info',
      requestId,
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
