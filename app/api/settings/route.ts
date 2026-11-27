import { NextRequest, NextResponse } from 'next/server';
import { mergeSystemConfig } from '@/lib/systemConfig';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCompanyModel, type CompanyDoc } from '@/server/models/Company';
import { mapToRecord } from '@/server/models/Post';
import { getSystemConfigModel, type SystemConfigDoc } from '@/server/models/SystemConfig';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateSettingsSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeCompany(doc: CompanyDoc) {
  return {
    companyName: mapToRecord(doc.companyName),
    brandName: doc.brandName,
    taxCode: doc.taxCode,
    email: doc.email,
    phone: doc.phone,
    address: doc.address,
    about: mapToRecord(doc.about),
  };
}

function serializeConfig(doc: SystemConfigDoc) {
  return mergeSystemConfig({
    defaultEditor: doc.defaultEditor,
    allowEditorSwitch: doc.allowEditorSwitch,
    publishToWebsite: doc.publishToWebsite,
    seoTitleTemplate: doc.seoTitleTemplate,
    siteShortName: doc.siteShortName,
    timezone: doc.dateTime?.timezone ?? doc.timezone,
    localization: doc.localization,
    dateTime: doc.dateTime,
    finance: doc.finance,
  });
}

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
    const Company = getCompanyModel(conn);
    const SystemConfig = getSystemConfigModel(conn);

    const [companyDoc, configDoc] = await Promise.all([
      Company.findOne({ key: 'primary' }).lean(),
      SystemConfig.findOne({ key: 'primary' }).lean(),
    ]);

    return NextResponse.json(
      {
        connected: true,
        company: companyDoc ? serializeCompany(companyDoc as unknown as CompanyDoc) : null,
        config: configDoc ? serializeConfig(configDoc as unknown as SystemConfigDoc) : null,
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
    const Company = getCompanyModel(conn);
    const SystemConfig = getSystemConfigModel(conn);

    let savedCompany = null;
    let savedConfig = null;
    const updatedScopes: string[] = [];

    if (parsed.data.company) {
      const doc = await Company.findOneAndUpdate(
        { key: 'primary' },
        { $set: { key: 'primary', ...parsed.data.company } },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      if (doc) {
        savedCompany = serializeCompany(doc as unknown as CompanyDoc);
        updatedScopes.push('Hồ sơ công ty');
      }
    }

    if (parsed.data.config) {
      const doc = await SystemConfig.findOneAndUpdate(
        { key: 'primary' },
        { $set: { key: 'primary', ...parsed.data.config } },
        { upsert: true, new: true, runValidators: true }
      ).lean();
      if (doc) {
        savedConfig = serializeConfig(doc as unknown as SystemConfigDoc);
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
