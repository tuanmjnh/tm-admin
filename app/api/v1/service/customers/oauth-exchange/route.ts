import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminOrServiceKey } from '@/server/auth/guard';
import { signSessionToken } from '@/server/auth/session';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getCustomerModel, type CustomerDoc } from '@/server/models/Customer';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const oauthExchangeSchema = z.object({
  provider: z.literal('google'),
  providerSubject: z.string().trim().min(4).max(200),
  email: z.string().trim().email().max(200),
  emailVerified: z.literal(true),
  displayName: z.string().trim().min(1).max(160),
  avatarUrl: z.string().trim().max(500).optional().default(''),
});

const OAUTH_ONLY_PASSWORD_HASH = '!oauth-google-only!';

function generateCustomerCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `KH-${num}`;
}

function buildSafeCustomerDto(customer: CustomerDoc) {
  return {
    customerCode: customer.customerCode,
    name: customer.name,
    email: customer.email,
    phone: customer.phone ?? '',
    avatar: customer.avatar ?? '',
    address: customer.address ?? '',
    city: customer.addresses?.[0]?.city ?? '',
    segment: customer.segment ?? 'retail',
    loyaltyPoints: customer.loyaltyPoints ?? 0,
    totalOrders: customer.totalOrders ?? 0,
    totalSpent: customer.totalSpent ?? 0,
  };
}

/**
 * Authenticated Service API v1: Google OAuth Customer Exchange.
 *
 * Security invariants:
 * - Guarded by `requireAdminOrServiceKey` (`X-Service-Key` or admin Bearer session).
 * - Strictly restricted to `role: 'customer'` — never links to or elevates `root`/`admin`/`staff`/`supplier`.
 * - Rejects `403 account_suspended` if Account.active === false or linked Customer.active === false or isDeleted === true.
 * - Mints a scoped `tm-admin` session token (`provider: 'google'`) for `/api/v1/portal/*`.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'service:customers:oauth-exchange', 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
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

  const parsed = oauthExchangeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.issues, requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const { provider, providerSubject, displayName, avatarUrl } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const Customer = getCustomerModel(conn);

    // 1. Lookup by (authProvider, providerSubject) first, then by email.
    let account = await Account.findOne({ authProvider: provider, providerSubject });
    if (!account) {
      account = await Account.findOne({ email });
    }

    // Never allow Google OAuth customer exchange to hijack privileged/non-customer accounts.
    if (account && account.role !== 'customer') {
      logServerEvent('warn', 'service.oauth_exchange.role_mismatch', requestId, {
        role: account.role,
      });
      return NextResponse.json(
        {
          error: 'This email is reserved for an internal account and cannot sign in via storefront Google OAuth.',
          code: 'role_forbidden',
          requestId,
        },
        { status: 403, headers: baseHeaders }
      );
    }

    if (account && !account.active) {
      return NextResponse.json(
        { error: 'Account is suspended.', code: 'account_suspended', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    let isNewAccount = false;
    if (!account) {
      isNewAccount = true;
      account = await Account.create({
        email,
        displayName,
        avatar: avatarUrl || '',
        passwordHash: OAUTH_ONLY_PASSWORD_HASH,
        authProvider: provider,
        providerSubject,
        role: 'customer',
        roleCodes: [],
        linkedEntityCode: '',
        active: true,
        lastLoginAt: new Date(),
      });
    } else {
      const updates: Partial<AccountDoc> = {
        lastLoginAt: new Date(),
      };
      if (!account.authProvider || account.authProvider === 'local') {
        updates.authProvider = provider;
      }
      if (!account.providerSubject) {
        updates.providerSubject = providerSubject;
      }
      if (!account.avatar && avatarUrl) {
        updates.avatar = avatarUrl;
      }
      if (!account.displayName && displayName) {
        updates.displayName = displayName;
      }
      Object.assign(account, updates);
      await account.save();
    }

    const accountId = String(account._id);

    // 2. Resolve or create linked Customer record.
    const customerQuery: Record<string, unknown>[] = [{ hubUserId: accountId }];
    if (account.linkedEntityCode) {
      customerQuery.push({ customerCode: account.linkedEntityCode.toUpperCase() });
    }
    if (email) {
      customerQuery.push({ email });
    }

    let customer = await Customer.findOne({ $or: customerQuery });

    if (customer && (customer.isDeleted || !customer.active)) {
      return NextResponse.json(
        { error: 'Customer account is suspended.', code: 'account_suspended', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    if (!customer) {
      // Retry up to 3 times on unlikely customerCode collision.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const customerCode = generateCustomerCode();
        try {
          customer = await Customer.create({
            customerCode,
            name: displayName,
            email,
            phone: account.phone ?? '',
            avatar: avatarUrl || account.avatar || '',
            segment: 'retail',
            segmentCode: '',
            hubUserId: accountId,
            loyaltyPoints: 0,
            address: '',
            addresses: [],
            totalOrders: 0,
            totalSpent: 0,
            note: 'Auto-provisioned via Google OAuth (tm-site)',
            active: true,
          });
          break;
        } catch (err) {
          const dup = (err as { code?: number })?.code === 11000;
          if (!dup || attempt === 2) throw err;
        }
      }
    } else {
      let dirty = false;
      if (!customer.hubUserId) {
        customer.hubUserId = accountId;
        dirty = true;
      }
      if (!customer.avatar && avatarUrl) {
        customer.avatar = avatarUrl;
        dirty = true;
      }
      if (!customer.email && email) {
        customer.email = email;
        dirty = true;
      }
      if (dirty) await customer.save();
    }

    if (!customer) {
      return NextResponse.json(
        { error: 'Failed to provision customer record', requestId },
        { status: 500, headers: baseHeaders }
      );
    }

    if (account.linkedEntityCode !== customer.customerCode) {
      account.linkedEntityCode = customer.customerCode;
      await account.save();
    }

    const session = signSessionToken({
      id: accountId,
      email: account.email,
      displayName: account.displayName || customer.name,
      avatar: account.avatar || customer.avatar || '',
      role: 'customer',
      roleCodes: account.roleCodes ?? [],
      linkedEntityCode: customer.customerCode,
      provider: 'google',
    });

    if (isNewAccount) {
      await recordAuditLog(conn, {
        actorFallback: 'tm-site-oauth',
        module: 'accounts',
        action: 'Tạo tài khoản khách hàng Google OAuth',
        summary: `${customer.customerCode} · ${customer.email}`,
        targetCode: customer.customerCode,
        severity: 'info',
        requestId,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        isNewAccount,
        sessionToken: session.token,
        expiresAt: session.expiresAt,
        customer: buildSafeCustomerDto(customer),
        requestId,
      },
      { status: 200, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'service.oauth_exchange.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'OAuth customer exchange failed', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}
