import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getShippingCarrierModel,
  mergeCarrierCredentials,
  serializeShippingCarrier,
  type ShippingCarrierDoc,
} from '@/server/models/ShippingCarrier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createShippingCarrierSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    const docs = await Carrier.find().sort({ isDefault: -1, isActive: -1, createdAt: -1 }).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeShippingCarrier(
            d as unknown as ShippingCarrierDoc & { _id: { toString: () => string } }
          )
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.carriers.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load shipping carriers' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = createShippingCarrierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shipping carrier payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    if (parsed.data.isDefault) {
      await Carrier.updateMany({ isDefault: true }, { $set: { isDefault: false } });
    }

    const encryptedCreds = mergeCarrierCredentials(undefined, parsed.data.credentials);
    const hasSecretOrAccount = Boolean(
      encryptedCreds.username ||
        encryptedCreds.appId ||
        encryptedCreds.customerCode ||
        encryptedCreds.accessTokenEncrypted ||
        encryptedCreds.webhookSecretEncrypted ||
        encryptedCreds.appSecretEncrypted ||
        encryptedCreds.passwordEncrypted
    );

    const created = await Carrier.create({
      code: parsed.data.code,
      title: parsed.data.title,
      logo: parsed.data.logo,
      environment: parsed.data.environment,
      isConnected: parsed.data.isConnected || hasSecretOrAccount,
      isActive: parsed.data.isActive,
      isDefault: parsed.data.isDefault,
      rateCard: parsed.data.rateCard,
      settings: parsed.data.settings,
      credentials: encryptedCreds,
      webhookUrlPath: `/api/v1/webhooks/shipping/${parsed.data.code}`,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Thêm hãng vận chuyển',
      summary: `${created.code} · ${created.title}`,
      targetCode: created.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeShippingCarrier(
          created.toObject() as unknown as ShippingCarrierDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json({ error: 'Carrier code already exists' }, { status: 409, headers });
    }
    logServerEvent('error', 'shipping.carriers.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to create shipping carrier' }, { status: 500, headers });
  }
}
