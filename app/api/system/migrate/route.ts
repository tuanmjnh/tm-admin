import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  ALL_MIGRATION_DOMAINS,
  runSenTuanMigration,
  type MigrationDomainKey,
} from '@/server/db/senTuanMigration';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { requirePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const domainSchema = z.enum([
  'products',
  'suppliers',
  'purchase_orders',
  'shipping_carriers',
  'finance_payments',
  'languages',
  'content_redirects',
]);

const migrateRequestSchema = z.object({
  mode: z.enum(['dry_run', 'apply']).default('dry_run'),
  domains: z.array(domainSchema).max(ALL_MIGRATION_DOMAINS.length).optional(),
});

/**
 * GET /api/system/migrate
 * Admin-authenticated dry-run delta report comparing legacy `sen-tuan` collections vs TM-Admin models.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requirePermission(req, 'settings', 'view');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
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
    const report = await runSenTuanMigration(conn, { mode: 'dry_run' });
    return NextResponse.json({ connected: true, report }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'system.migrate.audit_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to audit legacy collections' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * POST /api/system/migrate
 * Executes dry-run audit (admin/root) or idempotent non-destructive legacy sync (`apply`, root-only).
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:migrate', 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many migration requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requirePermission(req, 'settings', 'edit');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = migrateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid migration payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  if (parsed.data.mode === 'apply' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Root administrator permission is required to apply legacy migration writes' },
      { status: 403, headers: baseHeaders }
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
    const domains = parsed.data.domains as MigrationDomainKey[] | undefined;
    const report = await runSenTuanMigration(conn, {
      mode: parsed.data.mode,
      domains,
    });

    if (parsed.data.mode === 'apply') {
      try {
        const AuditLog = getAuditLogModel(conn);
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'settings',
          action: 'legacy_migration_apply',
          targetCode: 'MIG-SENTUAN',
          summary: `Applied legacy migration (inserted=${report.totals.inserted}, enriched=${report.totals.enriched}, domains=${report.selectedDomains.join(',')})`,
          severity: 'warning',
        });
      } catch {
        // Non-blocking audit log
      }
    }

    return NextResponse.json({ connected: true, ok: true, report }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'system.migrate.run_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Legacy migration operation failed' },
      { status: 500, headers: baseHeaders }
    );
  }
}
