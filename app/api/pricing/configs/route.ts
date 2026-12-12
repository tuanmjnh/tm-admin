import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { pricingConfigSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function toMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  return 0;
}

function toLocalizedTitle(value: unknown): { vi: string; en: string } {
  const map = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    vi: typeof map.vi === 'string' ? map.vi : '',
    en: typeof map.en === 'string' ? map.en : '',
  };
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
}

function serializeConfig(doc: Record<string, unknown>) {
  const meta =
    doc.meta && typeof doc.meta === 'object' ? (doc.meta as Record<string, unknown>) : {};
  return {
    id: String(doc._id),
    code: typeof doc.code === 'string' ? doc.code : '',
    title: toLocalizedTitle(doc.title),
    group: doc.group === 'prices' ? 'prices' : 'default',
    sort: typeof doc.sort === 'number' ? doc.sort : 0,
    updatedAt: toMs(doc.updatedAt),
    meta: {
      columns: toStringArray(meta.columns),
      price_columns: toStringArray(meta.price_columns),
      status: toStringArray(meta.status),
    },
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, configs: [], priceTypes: [] },
      { headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  try {
    const collection = conn.collection('system_datas');
    const [configs, priceTypes] = await Promise.all([
      collection
        .find({ type: 'item_pricing', isDeleted: { $ne: true } })
        .sort({ sort: 1, createdAt: 1 })
        .toArray(),
      collection
        .find({ type: 'price_type', isDeleted: { $ne: true } })
        .sort({ sort: 1, createdAt: 1 })
        .toArray(),
    ]);

    return NextResponse.json(
      {
        connected: true,
        configs: configs.map((doc) => serializeConfig(doc as Record<string, unknown>)),
        priceTypes: priceTypes.map((doc) => ({
          id: String(doc._id),
          code: typeof doc.code === 'string' ? doc.code : '',
          title: toLocalizedTitle(doc.title),
          sort: typeof doc.sort === 'number' ? doc.sort : 0,
        })),
      },
      { headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pricing.configs_list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load pricing configurations' },
      { status: 500, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const parsed = pricingConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const data = parsed.data;
  const now = Date.now();

  try {
    const collection = conn.collection('system_datas');
    const lastConfig = await collection
      .find({ type: 'item_pricing', isDeleted: { $ne: true } })
      .sort({ sort: -1 })
      .limit(1)
      .next();

    const doc = {
      title: { vi: data.titleVi, en: data.titleEn || data.titleVi },
      code: crypto.randomUUID(),
      type: 'item_pricing',
      group: data.group,
      meta: {
        columns: data.columns,
        price_columns: data.group === 'prices' ? data.priceColumns : [],
        status: data.statuses,
      },
      image: null,
      sort: data.sort ?? (typeof lastConfig?.sort === 'number' ? lastConfig.sort + 1 : 0),
      isDeleted: false,
      deletedAt: null,
      history: [],
      createdAt: now,
      updatedAt: now,
    };

    const result = await collection.insertOne(doc);
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Tạo cấu hình bảng giá',
      summary: `${data.titleVi} · ${data.group === 'prices' ? 'prices' : 'default'}`,
      targetCode: doc.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      { connected: true, item: serializeConfig({ ...doc, _id: result.insertedId }) },
      { status: 201, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pricing.configs_create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create pricing configuration' },
      { status: 500, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }
}
