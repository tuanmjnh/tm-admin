import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_SEED_OPTIONS,
  SEED_INDUSTRIES,
  SEED_MODULES,
  SEED_SCALES,
  type SeedModuleId,
} from '@/lib/seedCatalog';
import { requireRootUser } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { getSeedInventory, purgeSeededData, runCustomSeed } from '@/server/seed/engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const moduleIdEnum = z.enum([
  'core_system',
  'roles_rbac',
  'warehouses_suppliers',
  'catalog',
  'customers_crm',
  'sales_orders',
  'inventory_purchasing',
  'shipping',
  'finance',
  'hr_payroll',
  'cms_content',
]);

const seedActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('run'),
    modules: z.array(moduleIdEnum).min(1).max(20),
    industry: z.enum(['office_tech', 'fashion_retail', 'fnb_cafe', 'electronics_iot']),
    scale: z.enum(['minimal', 'standard', 'large']),
    mode: z.enum(['dry_run', 'upsert_missing', 'refresh_seeded']),
    brandName: z.string().trim().max(120).optional().default(''),
    dateRangeDays: z.number().int().min(1).max(90).default(14),
    seedNumber: z.number().int().min(1).max(999_999).default(2026),
    autoResolveDependencies: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('purge_seeded'),
    dryRun: z.boolean().default(true),
    modules: z.array(moduleIdEnum).max(20).optional(),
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
    const inventory = await getSeedInventory(conn);
    const totalSeededDocuments = inventory.reduce((sum, i) => sum + i.seededCount, 0);
    const totalTrackedDocuments = inventory.reduce((sum, i) => sum + i.totalCount, 0);

    return NextResponse.json(
      {
        connected: true,
        checkedAt: new Date().toISOString(),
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

    const report = await runCustomSeed(
      conn,
      {
        modules: parsed.data.modules as SeedModuleId[],
        industry: parsed.data.industry,
        scale: parsed.data.scale,
        mode: parsed.data.mode,
        brandName: parsed.data.brandName,
        dateRangeDays: parsed.data.dateRangeDays,
        seedNumber: parsed.data.seedNumber,
        autoResolveDependencies: parsed.data.autoResolveDependencies,
      },
      auth.user.displayName
    );

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'Khởi tạo dữ liệu mẫu',
      summary: `${parsed.data.industry}/${parsed.data.scale} (${parsed.data.modules.join(',')})`,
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
