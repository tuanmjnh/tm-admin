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
import { createCustomerSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function normalizeSegment(rawSegment: unknown, customerSegment: unknown): 'retail' | 'vip' | 'wholesale' {
  const candidate = String(rawSegment ?? customerSegment ?? '').toLowerCase();
  if (candidate.includes('vip')) return 'vip';
  if (candidate.includes('wholesale') || candidate.includes('si') || candidate.includes('b2b')) return 'wholesale';
  return 'retail';
}

interface LinkedUserSummary {
  fullName: string;
  email: string;
  phone: string;
}

function nonEmptyString(val: unknown): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function serializeCustomer(
  doc: CustomerDoc & { _id: { toString: () => string } },
  userById?: Map<string, LinkedUserSummary>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const addresses = Array.isArray(raw.addresses)
    ? (raw.addresses as Array<Record<string, unknown>>)
    : [];
  const primaryAddr =
    addresses.find((a) => a && a.isDefault === true) ?? addresses[0];
  const metrics =
    raw.metrics && typeof raw.metrics === 'object'
      ? (raw.metrics as Record<string, unknown>)
      : {};
  const linkedUser = raw.userId ? userById?.get(String(raw.userId)) : undefined;
  const customerCode = String(
    raw.customerCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase()
  );

  const name =
    nonEmptyString(raw.name) ||
    nonEmptyString(raw.fullName) ||
    nonEmptyString(primaryAddr?.recipientName) ||
    nonEmptyString(primaryAddr?.fullName) ||
    nonEmptyString(primaryAddr?.name) ||
    linkedUser?.fullName ||
    customerCode;

  const phone =
    nonEmptyString(raw.phone) ||
    nonEmptyString(primaryAddr?.phone) ||
    linkedUser?.phone ||
    '';

  const email = nonEmptyString(raw.email) || linkedUser?.email || '';

  const address =
    nonEmptyString(raw.address) ||
    (primaryAddr
      ? [
          primaryAddr.street,
          primaryAddr.ward,
          primaryAddr.district,
          primaryAddr.city ?? primaryAddr.province,
        ]
          .map((part) => nonEmptyString(part))
          .filter(Boolean)
          .join(', ')
      : '');

  return {
    id: doc._id.toString(),
    customerCode,
    name,
    phone,
    email,
    segment: normalizeSegment(raw.segment, raw.customerSegment),
    segmentCode: nonEmptyString(raw.segmentCode).toUpperCase(),
    hubUserId: nonEmptyString(raw.hubUserId),
    loyaltyPoints: Math.max(0, Number(raw.loyaltyPoints ?? metrics.loyaltyPoints ?? 0) || 0),
    address,
    totalOrders: Number(raw.totalOrders ?? metrics.totalOrders ?? 0) || 0,
    totalSpent: Number(raw.totalSpent ?? metrics.totalSpent ?? 0) || 0,
    note: nonEmptyString(raw.note),
    active:
      typeof raw.active === 'boolean'
        ? raw.active
        : typeof raw.isActive === 'boolean'
          ? raw.isActive
          : true,
    createdAt: formatDate(doc.createdAt),
  };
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
    const created = await Customer.create({
      customerCode,
      ...parsed.data,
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
