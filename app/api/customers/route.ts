import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel, type CustomerDoc } from '@/server/models/Customer';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
} from '@/server/api/listQuery';
import {
  derivePrimaryAddressText,
  serializeCustomer,
  type LinkedUserSummary,
} from '@/server/services/customerSerialization';
import { createCustomerSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function nonEmptyString(val: unknown): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      totalSpent: 'totalSpent',
      totalOrders: 'totalOrders',
      loyaltyPoints: 'loyaltyPoints',
      name: 'name',
      customerCode: 'customerCode',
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
    const segment = pickAllowedParam(
      searchParams,
      'segment',
      new Set(['retail', 'vip', 'wholesale'])
    );
    const activeParam = searchParams.get('active');
    if (segment) filter.segment = segment;
    if (activeParam === 'true') filter.active = true;
    if (activeParam === 'false') filter.active = false;
    applySearchFilter(filter, query.q, [
      'customerCode',
      'name',
      'phone',
      'email',
      'address',
    ]);

    const Customer = getCustomerModel(conn);
    const [docs, total] = await Promise.all([
      Customer.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Customer.countDocuments(filter),
    ]);

    const userObjectIds = Array.from(
      new Set(
        docs
          .map((d) => {
            const raw = d as unknown as Record<string, unknown>;
            return raw.userId ? String(raw.userId) : '';
          })
          .filter((id) => Types.ObjectId.isValid(id))
      )
    ).map((id) => new Types.ObjectId(id));

    const userById = new Map<string, LinkedUserSummary>();
    if (userObjectIds.length > 0 && conn.db) {
      try {
        const users = await conn.db
          .collection('users')
          .find(
            { _id: { $in: userObjectIds } },
            { projection: { email: 1, username: 1, fullName: 1, name: 1, phone: 1, profile: 1 } }
          )
          .toArray();
        for (const u of users) {
          const profile =
            u.profile && typeof u.profile === 'object'
              ? (u.profile as Record<string, unknown>)
              : {};
          userById.set(String(u._id), {
            fullName:
              nonEmptyString(profile.fullName) ||
              nonEmptyString(u.fullName) ||
              nonEmptyString(u.name) ||
              nonEmptyString(u.username),
            email: nonEmptyString(u.email),
            phone: nonEmptyString(profile.phone) || nonEmptyString(u.phone),
          });
        }
      } catch {
        // Legacy users collection is optional
      }
    }

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeCustomer(
            d as unknown as CustomerDoc & { _id: { toString: () => string } },
            userById
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'customers.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load customers' },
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

  const parsed = createCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid customer payload' },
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
    const Customer = getCustomerModel(conn);
    const customerCode = `KH-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const resolvedAddress = derivePrimaryAddressText(
      parsed.data.addresses,
      parsed.data.address
    );
    const created = await Customer.create({
      customerCode,
      ...parsed.data,
      address: resolvedAddress,
    });
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo khách hàng',
      summary: `${customerCode} · ${parsed.data.name}`,
      targetCode: customerCode,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeCustomer(
          created.toObject() as unknown as CustomerDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate customer code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'customers.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create customer' },
      { status: 500, headers: baseHeaders }
    );
  }
}
