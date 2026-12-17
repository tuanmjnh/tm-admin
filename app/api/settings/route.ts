import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatCompany,
  loadCompatSystemConfig,
  saveCompatCompany,
  saveCompatSystemConfig,
} from '@/server/db/legacyCompat';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { collectCompanyMediaRefs, syncOwnerMediaUsages } from '@/server/media/usageService';
import { updateSettingsSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'workspace_settings', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, company: null, config: null },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const [{ company }, { config }] = await Promise.all([
      loadCompatCompany(conn),
      loadCompatSystemConfig(conn),
    ]);

    return NextResponse.json(
      {
        connected: true,
        company,
        config,
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'settings.get_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load settings' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function PUT(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'settings', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid settings payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    let savedCompany = null;
    let savedConfig = null;
    const updatedScopes: string[] = [];

    if (parsed.data.company) {
      savedCompany = await saveCompatCompany(conn, parsed.data.company);
      if (savedCompany) {
        updatedScopes.push('Hồ sơ công ty');
        await syncOwnerMediaUsages(conn, {
          ownerCollection: 'companies',
          ownerId: 'primary',
          ownerLabel: savedCompany.brandName || savedCompany.companyName?.vi || 'Company Profile',
          refs: collectCompanyMediaRefs(savedCompany),
        }).catch(() => {});
      }
    }

    if (parsed.data.config) {
      savedConfig = await saveCompatSystemConfig(conn, parsed.data.config);
      if (savedConfig) {
        updatedScopes.push('Cấu hình hệ thống');
      }
    }

    if (updatedScopes.length > 0) {
      await getAuditLogModel(conn)
        .create({
          module: 'settings',
          action: 'settings_updated',
          summary: `Cập nhật ${updatedScopes.join(' & ')}`,
          actor: auth.user?.displayName || 'Hệ thống',
          targetCode: 'primary',
          severity: 'info',
        })
        .catch(() => {});
    }

    return NextResponse.json(
      {
        connected: true,
        company: savedCompany,
        config: savedConfig,
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'settings.save_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to save settings' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
