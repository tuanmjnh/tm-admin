import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_SEED_OPTIONS,
  SEED_INDUSTRIES,
  SEED_MODULES,
  SEED_SCALES,
  WIPE_ALL_CONFIRM_PHRASES,
  type SeedModuleId,
} from '@/lib/seedCatalog';
import { requireRootUser } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { invalidateCatalogCache } from '@/server/cache/catalogCache';
import { getMongoConnection } from '@/server/db/mongodb';
import { invalidateModuleRegistryCache } from '@/server/modules/registry';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { invalidateRbacCache } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';
import {
  getSeedInventory,
  purgeSeededData,
  reseedSeededData,
  runCustomSeed,
  wipeAllBusinessData,
} from '@/server/seed/engine';
import { getTenantBranding } from '@/server/tenant/branding';

function invalidateServerCachesAfterSeed(): void {
  invalidateCatalogCache();
  invalidateModuleRegistryCache();
  invalidateRbacCache();
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const moduleIdEnum = z.enum([
  'core_system',
  'roles_rbac',
  'demo_accounts',
  'warehouses_suppliers',
  'catalog_taxonomy',
  'catalog',
  'customers_crm',
  'sales_orders',
  'inventory_purchasing',
  'shipping',
  'delivery_dispatch',
  'finance',
  'hr_payroll',
  'cms_content',
  'media_seo',
]);

const seedActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('run'),
    modules: z.array(moduleIdEnum).min(1).max(20),
    industry: z.enum([
      'multi_category_showcase',
      'office_tech',
      'fashion_retail',
      'fnb_cafe',
      'electronics_iot',
    ]),
    scale: z.enum(['minimal', 'standard', 'large', 'full_showcase']),
    mode: z.enum(['dry_run', 'upsert_missing', 'refresh_seeded']),
    brandName: z.string().trim().max(120).optional().default(''),
    dateRangeDays: z.number().int().min(1).max(90).default(14),
    seedNumber: z.number().int().min(1).max(999_999).default(2026),
    autoResolveDependencies: z.boolean().default(true),
    includeDemoAccounts: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('reseed'),
    dryRun: z.boolean().default(true),
    modules: z.array(moduleIdEnum).min(1).max(20),
    industry: z.enum([
      'multi_category_showcase',
      'office_tech',
      'fashion_retail',
      'fnb_cafe',
      'electronics_iot',
    ]),
    scale: z.enum(['minimal', 'standard', 'large', 'full_showcase']),
    brandName: z.string().trim().max(120).optional().default(''),
    dateRangeDays: z.number().int().min(1).max(90).default(14),
    seedNumber: z.number().int().min(1).max(999_999).default(2026),
    autoResolveDependencies: z.boolean().default(true),
    includeDemoAccounts: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('purge_seeded'),
    dryRun: z.boolean().default(true),
    modules: z.array(moduleIdEnum).max(20).optional(),
  }),
  z.object({
    action: z.literal('wipe_all'),
    dryRun: z.boolean().default(true),
    modules: z.array(moduleIdEnum).max(20).optional(),
    confirmText: z.string().trim().max(40).optional(),
  }),
]);

/**
 * GET /api/system/seed
 * Returns the customizable seed catalog (modules, industries, scales) + live MongoDB inventory
 * showing total vs tagged-seed document counts per module. Admin-authenticated only.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireRootUser(req, requestId);
  if (!auth.ok) {
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const branding = getTenantBranding();
    const inventory = await getSeedInventory(conn);
    const totalSeededDocuments = inventory.reduce((sum, i) => sum + i.seededCount, 0);
    const totalTrackedDocuments = inventory.reduce((sum, i) => sum + i.totalCount, 0);

    return NextResponse.json(
      {
        connected: true,
        checkedAt: new Date().toISOString(),
        tenant: {
          tenantCode: branding.tenantCode,
          name: branding.brand.name,
          shortName: branding.brand.shortName,
        },
        modules: SEED_MODULES,
        industries: SEED_INDUSTRIES,
        scales: SEED_SCALES,
        defaults: DEFAULT_SEED_OPTIONS,
        inventory,
        totals: {
          seededDocuments: totalSeededDocuments,
          trackedDocuments: totalTrackedDocuments,
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'system.seed.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load seed studio inventory' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * POST /api/system/seed
 * Executes a customizable seed run (dry_run | upsert_missing | refresh_seeded)
 * or safely purges ONLY `_seedTag: 'tm-admin-seed'` sample documents.
 * Strictly Admin-only (`settings:edit`) + rate-limited + audited.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:seed', 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many seed requests. Please wait a few minutes.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireRootUser(req, requestId);
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = seedActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid seed configuration', details: parsed.error.flatten().fieldErrors },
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
    if (parsed.data.action === 'purge_seeded') {
      const report = await purgeSeededData(
        conn,
        {
          dryRun: parsed.data.dryRun,
          modules: parsed.data.modules as SeedModuleId[] | undefined,
        },
        auth.user.displayName
      );
      if (!parsed.data.dryRun) {
        invalidateServerCachesAfterSeed();
        await recordAuditLog(conn, {
          user: auth.user,
          module: 'settings',
          action: 'Xóa dữ liệu mẫu',
          summary: `${parsed.data.modules?.join(',') || 'all'}`,
          targetCode: 'seed-purge',
          severity: 'critical',
          requestId,
        });
      }
      return NextResponse.json(report, { headers: baseHeaders });
    }

    if (parsed.data.action === 'wipe_all') {
      if (!parsed.data.dryRun) {
        const normalizedConfirm = (parsed.data.confirmText ?? '').trim().toUpperCase();
        const validPhrase = WIPE_ALL_CONFIRM_PHRASES.some((phrase) => normalizedConfirm === phrase);
        if (!validPhrase) {
          return NextResponse.json(
            {
              error: `Vui lòng nhập chính xác "${WIPE_ALL_CONFIRM_PHRASES[0]}" hoặc "${WIPE_ALL_CONFIRM_PHRASES[1]}" để xác nhận xóa sạch dữ liệu.`,
            },
            { status: 400, headers: baseHeaders }
          );
        }
      }
      const report = await wipeAllBusinessData(
        conn,
        {
          dryRun: parsed.data.dryRun,
          modules: parsed.data.modules as SeedModuleId[] | undefined,
        },
        auth.user.displayName
      );
      if (!parsed.data.dryRun) {
        invalidateServerCachesAfterSeed();
        await recordAuditLog(conn, {
          user: auth.user,
          module: 'settings',
          action: 'Xóa sạch dữ liệu nghiệp vụ',
          summary: `${parsed.data.modules?.join(',') || 'all'} [-${report.totalDeleted} total: ${report.totalTaggedDeleted ?? 0} tagged, ${report.totalUntaggedDeleted ?? 0} untagged]`,
          targetCode: 'seed-wipe-all',
          severity: 'critical',
          requestId,
        });
      }
      return NextResponse.json(report, { headers: baseHeaders });
    }

    const branding = getTenantBranding();
    const tenantDefaultBrandName =
      branding.brand.name?.trim() || branding.brand.shortName?.trim() || '';

    if (parsed.data.action === 'reseed') {
      const report = await reseedSeededData(
        conn,
        {
          modules: parsed.data.modules as SeedModuleId[],
          industry: parsed.data.industry,
          scale: parsed.data.scale,
          brandName: parsed.data.brandName || tenantDefaultBrandName,
          dateRangeDays: parsed.data.dateRangeDays,
          seedNumber: parsed.data.seedNumber,
          autoResolveDependencies: parsed.data.autoResolveDependencies,
          includeDemoAccounts: parsed.data.includeDemoAccounts,
        },
        auth.user.displayName,
        parsed.data.dryRun
      );

      if (!parsed.data.dryRun) {
        invalidateServerCachesAfterSeed();
        const demoCount = report.runReport.generatedDemoAccounts?.length ?? 0;
        await recordAuditLog(conn, {
          user: auth.user,
          module: 'settings',
          action: 'Reseed dữ liệu mẫu',
          summary: `${parsed.data.industry}/${parsed.data.scale} (${parsed.data.modules.join(',')}) [-${report.purgeReport.totalDeleted}, +${report.runReport.totals.inserted}]${
            demoCount > 0 ? ` [demoAccountsCreated=${demoCount}]` : ''
          }`,
          targetCode: 'seed-reseed',
          severity: 'warning',
          requestId,
        });
      }

      return NextResponse.json(report, { headers: baseHeaders });
    }

    const report = await runCustomSeed(
      conn,
      {
        modules: parsed.data.modules as SeedModuleId[],
        industry: parsed.data.industry,
        scale: parsed.data.scale,
        mode: parsed.data.mode,
        brandName: parsed.data.brandName || tenantDefaultBrandName,
        dateRangeDays: parsed.data.dateRangeDays,
        seedNumber: parsed.data.seedNumber,
        autoResolveDependencies: parsed.data.autoResolveDependencies,
        includeDemoAccounts: parsed.data.includeDemoAccounts,
      },
      auth.user.displayName
    );

    if (!report.dryRun) {
      invalidateServerCachesAfterSeed();
    }
    const demoCount = report.generatedDemoAccounts?.length ?? 0;
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'Khởi tạo dữ liệu mẫu',
      summary: `${parsed.data.industry}/${parsed.data.scale} (${parsed.data.modules.join(',')})${
        demoCount > 0 ? ` [demoAccountsCreated=${demoCount}]` : ''
      }`,
      targetCode: 'seed-run',
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(report, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'system.seed.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Seed execution failed' },
      { status: 500, headers: baseHeaders }
    );
  }
}
