import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminUser, requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { recordAuditLog } from '@/server/audit/recordAudit';
import {
  listTenantModuleSettings,
  resetTenantModulesToDefault,
  setTenantModuleEnabled,
} from '@/server/modules/registry';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const toggleModuleSchema = z.union([
  z.object({
    resetDefaults: z.literal(true),
  }),
  z.object({
    moduleKey: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(48)
      .regex(/^[a-z0-9_]+$/),
    enabled: z.boolean(),
  }),
]);

/**
 * GET /api/settings/modules
 * Returns the active tenant's module registry state for workspace navigation & Settings UI.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json(
      { error: 'Forbidden: workspace access required' },
      { status: 403, headers: baseHeaders }
    );
  }

  try {
    const conn = await getMongoConnection();
    const state = await listTenantModuleSettings(undefined, conn);
    return NextResponse.json(
      {
        connected: Boolean(conn),
        tenantCode: state.tenantCode,
        enabledMap: state.enabledMap,
        items: state.items,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'settings.modules.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load module registry settings' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * PATCH /api/settings/modules
 * Admin/root-only toggle or default reset for the active tenant's Module Registry.
 */
export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:modules-write', 40, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many module update requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = toggleModuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid module update payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const actor = auth.user.displayName || auth.user.email;
    if ('resetDefaults' in parsed.data) {
      const state = await resetTenantModulesToDefault({ updatedBy: actor }, conn);
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'settings',
        action: 'Khôi phục Module Registry',
        summary: `Tenant ${state.tenantCode}`,
        targetCode: state.tenantCode,
        severity: 'warning',
        requestId,
      });
      return NextResponse.json(
        {
          connected: true,
          ok: true,
          tenantCode: state.tenantCode,
          enabledMap: state.enabledMap,
          items: state.items,
        },
        { headers: baseHeaders }
      );
    }

    const result = await setTenantModuleEnabled(
      {
        moduleKey: parsed.data.moduleKey,
        enabled: parsed.data.enabled,
        updatedBy: actor,
      },
      conn
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: baseHeaders }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: parsed.data.enabled ? 'Bật module' : 'Tắt module',
      summary: `${parsed.data.moduleKey} (${result.tenantCode})`,
      targetCode: parsed.data.moduleKey,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        ok: true,
        tenantCode: result.tenantCode,
        enabledMap: result.enabledMap,
        items: result.items,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'settings.modules.patch_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update module setting' },
      { status: 500, headers: baseHeaders }
    );
  }
}
