import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import { getCustomerModel, type CustomerDoc } from '@/server/models/Customer';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(400).optional(),
  city: z.string().trim().max(120).optional(),
});

function formatProfile(customer: CustomerDoc) {
  const defaultAddr =
    customer.addresses?.find((a) => a.isDefault) ?? customer.addresses?.[0];
  return {
    customerCode: customer.customerCode,
    name: customer.name,
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    avatar: customer.avatar ?? '',
    address: customer.address ?? defaultAddr?.street ?? '',
    city: defaultAddr?.city ?? '',
    segment: customer.segment ?? 'retail',
    loyaltyPoints: customer.loyaltyPoints ?? 0,
    totalOrders: customer.totalOrders ?? 0,
    totalSpent: customer.totalSpent ?? 0,
  };
}

async function resolveSessionCustomer(
  conn: NonNullable<Awaited<ReturnType<typeof getMongoConnection>>>,
  userId: string,
  linkedEntityCode: string
) {
  const Customer = getCustomerModel(conn);
  const query: Record<string, unknown>[] = [];
  if (userId) query.push({ hubUserId: userId });
  if (linkedEntityCode) query.push({ customerCode: linkedEntityCode.toUpperCase() });
  if (query.length === 0) return null;
  return Customer.findOne({ $or: query, isDeleted: { $ne: true } });
}

/**
 * Authenticated Customer Portal self-service profile (`GET` & `PATCH`).
 * Ownership resolves strictly from the verified session (`hubUserId` or `linkedEntityCode`).
 * `PATCH` only allows editing safe contact/delivery fields (`name`, `phone`, `address`, `city`).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'customer' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Customer portal access required', requestId },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, `portal-profile:${auth.user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const customer = await resolveSessionCustomer(conn, auth.user.id, auth.user.linkedEntityCode);
    if (!customer) {
      return NextResponse.json(
        { error: 'Customer profile not found', requestId },
        { status: 404, headers: baseHeaders }
      );
    }
    if (!customer.active) {
      return NextResponse.json(
        { error: 'Customer account is suspended', code: 'account_suspended', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      { ok: true, profile: formatProfile(customer), requestId },
      { status: 200, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'portal.profile.get_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Failed to load profile', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'customer' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Customer portal access required', requestId },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, `portal-profile-write:${auth.user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.issues, requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const customer = await resolveSessionCustomer(conn, auth.user.id, auth.user.linkedEntityCode);
    if (!customer) {
      return NextResponse.json(
        { error: 'Customer profile not found', requestId },
        { status: 404, headers: baseHeaders }
      );
    }
    if (!customer.active) {
      return NextResponse.json(
        { error: 'Customer account is suspended', code: 'account_suspended', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    const { name, phone, address, city } = parsed.data;
    if (name !== undefined) customer.name = name;
    if (phone !== undefined) customer.phone = phone;
    if (address !== undefined) customer.address = address;

    if (address !== undefined || city !== undefined) {
      const addresses = Array.isArray(customer.addresses) ? [...customer.addresses] : [];
      const defaultIdx = addresses.findIndex((a) => a.isDefault);
      if (defaultIdx >= 0) {
        const current = addresses[defaultIdx];
        addresses[defaultIdx] = {
          ...current,
          ...(name !== undefined ? { recipientName: name } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(address !== undefined ? { street: address } : {}),
          ...(city !== undefined ? { city } : {}),
        };
      } else {
        addresses.push({
          id: 'default',
          label: 'Mặc định',
          recipientName: name ?? customer.name,
          phone: phone ?? customer.phone,
          street: address ?? customer.address,
          city: city ?? '',
          country: 'Vietnam',
          isDefault: true,
        });
      }
      customer.addresses = addresses;
    }

    await customer.save();

    if (name !== undefined || phone !== undefined) {
      const Account = getAccountModel(conn);
      await Account.updateOne(
        { _id: auth.user.id },
        {
          $set: {
            ...(name !== undefined ? { displayName: name } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        }
      );
    }

    return NextResponse.json(
      { ok: true, profile: formatProfile(customer), requestId },
      { status: 200, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'portal.profile.update_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Failed to update profile', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
