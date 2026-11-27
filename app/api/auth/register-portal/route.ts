import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import { getCustomerModel } from '@/server/models/Customer';
import { getSupplierModel } from '@/server/models/Supplier';
import {
  getFallbackAccounts,
  hashPassword,
  signSessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { getHomeRouteForRole } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Portal self-registration strictly limited to customer or supplier roles.
 * Admin and staff roles can NEVER be self-assigned through this endpoint,
 * and any linkedEntityCode must match an existing CRM/Supplier record owned by the registering email.
 */
const registerPortalSchema = z.object({
  email: z.string().trim().email().max(160),
  displayName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  role: z.enum(['customer', 'supplier']),
  linkedEntityCode: z.string().trim().max(40).optional().default(''),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:register-portal', 6, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many registration attempts. Please try again later.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = registerPortalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide a valid email, full name, role, and password (min 8 characters).' },
      { status: 400, headers: baseHeaders }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const passwordHash = hashPassword(parsed.data.password);
  const role = parsed.data.role;
  const requestedCode = parsed.data.linkedEntityCode.toUpperCase();

  const conn = await getMongoConnection();
  if (conn) {
    try {
      const Account = getAccountModel(conn);
      const exists = await Account.exists({ email });
      if (exists) {
        return NextResponse.json(
          { error: 'An account with this email already exists.' },
          { status: 409, headers: baseHeaders }
        );
      }

      // Server-side ownership verification for linkedEntityCode prevents cross-account entity claiming
      const emailRegex = { $regex: `^${escapeRegex(email)}$`, $options: 'i' };
      let verifiedLinkedCode = '';

      if (role === 'customer') {
        const Customer = getCustomerModel(conn);
        if (requestedCode) {
          const matchedCustomer = await Customer.findOne({
            customerCode: requestedCode,
            email: emailRegex,
          }).lean();
          if (!matchedCustomer) {
            return NextResponse.json(
              { error: 'Customer code could not be verified for this email address.' },
              { status: 403, headers: baseHeaders }
            );
          }
          verifiedLinkedCode = matchedCustomer.customerCode;
        } else {
          const matchedByEmail = await Customer.findOne({ email: emailRegex }).lean();
          if (matchedByEmail?.customerCode) {
            verifiedLinkedCode = matchedByEmail.customerCode;
          }
        }
      } else {
        const Supplier = getSupplierModel(conn);
        if (requestedCode) {
          const matchedSupplier = await Supplier.findOne({
            supplierCode: requestedCode,
            email: emailRegex,
          }).lean();
          if (!matchedSupplier) {
            return NextResponse.json(
              { error: 'Supplier code could not be verified for this email address.' },
              { status: 403, headers: baseHeaders }
            );
          }
          verifiedLinkedCode = matchedSupplier.supplierCode;
        } else {
          const matchedByEmail = await Supplier.findOne({ email: emailRegex }).lean();
          if (matchedByEmail?.supplierCode) {
            verifiedLinkedCode = matchedByEmail.supplierCode;
          }
        }
      }

      const created = await Account.create({
        email,
        displayName: parsed.data.displayName,
        passwordHash,
        role,
        linkedEntityCode: verifiedLinkedCode,
        active: true,
        lastLoginAt: new Date(),
      });

      const user: SessionUser = {
        id: created._id.toString(),
        email: created.email,
        displayName: created.displayName,
        role,
        linkedEntityCode: created.linkedEntityCode,
        provider: 'local',
      };
      const session = signSessionToken(user);
      return NextResponse.json(
        {
          ok: true,
          user,
          homeRoute: getHomeRouteForRole(role),
          token: session.token,
          expiresAt: session.expiresAt,
        },
        { status: 201, headers: baseHeaders }
      );
    } catch (err) {
      if ((err as { code?: number })?.code === 11000) {
        return NextResponse.json(
          { error: 'An account with this email already exists.' },
          { status: 409, headers: baseHeaders }
        );
      }
      logServerEvent('error', 'auth.register_portal.failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: 'Unable to create portal account' },
        { status: 500, headers: baseHeaders }
      );
    }
  }

  if (requestedCode) {
    return NextResponse.json(
      { error: 'Entity code verification requires an active database connection.' },
      { status: 403, headers: baseHeaders }
    );
  }

  const fallback = getFallbackAccounts();
  if (fallback.has(email)) {
    return NextResponse.json(
      { error: 'An account with this email already exists.' },
      { status: 409, headers: baseHeaders }
    );
  }

  const id = `portal-${role}-${Date.now()}`;
  fallback.set(email, {
    id,
    email,
    displayName: parsed.data.displayName,
    passwordHash,
    role,
    linkedEntityCode: '',
  });

  const user: SessionUser = {
    id,
    email,
    displayName: parsed.data.displayName,
    role,
    linkedEntityCode: '',
    provider: 'local',
  };
  const session = signSessionToken(user);

  return NextResponse.json(
    {
      ok: true,
      user,
      homeRoute: getHomeRouteForRole(role),
      token: session.token,
      expiresAt: session.expiresAt,
    },
    { status: 201, headers: baseHeaders }
  );
}
