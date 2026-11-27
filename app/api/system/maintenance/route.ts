import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel } from '@/server/models/Account';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCategoryModel } from '@/server/models/Category';
import { getCompanyModel } from '@/server/models/Company';
import { getCustomerModel } from '@/server/models/Customer';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getInquiryModel } from '@/server/models/Inquiry';
import { getLanguageModel } from '@/server/models/Language';
import { getMediaAssetModel } from '@/server/models/MediaAsset';
import { getMenuItemModel } from '@/server/models/MenuItem';
import { getNotificationModel } from '@/server/models/Notification';
import { getOrderModel } from '@/server/models/Order';
import { getPostModel } from '@/server/models/Post';
import { getProductModel } from '@/server/models/Product';
import { getPromotionModel } from '@/server/models/Promotion';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getRoleModel } from '@/server/models/Role';
import { getStaffModel } from '@/server/models/Staff';
import { getStaticPageModel } from '@/server/models/StaticPage';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getSupplierModel } from '@/server/models/Supplier';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requirePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const maintenanceActionSchema = z.object({
  action: z.enum(['dry_run_check', 'recalc_stock_status', 'ensure_base_docs']),
});

/**
 * GET /api/system/maintenance
 * Admin-authenticated database collection counts & integrity diagnostics (non-destructive).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = requirePermission(req, 'settings', 'view');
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
    const Product = getProductModel(conn);
    const Company = getCompanyModel(conn);
    const SystemConfig = getSystemConfigModel(conn);
    const Language = getLanguageModel(conn);

    const [
      counts,
      zeroStockActiveCount,
      restockedOutCount,
      negativeStockCount,
      hasCompany,
      hasConfig,
      hasDefaultLang,
    ] = await Promise.all([
      Promise.all([
        Product.countDocuments({}),
        getOrderModel(conn).countDocuments({}),
        getCustomerModel(conn).countDocuments({}),
        getSupplierModel(conn).countDocuments({}),
        getPurchaseOrderModel(conn).countDocuments({}),
        getWarehouseModel(conn).countDocuments({}),
        getStockMovementModel(conn).countDocuments({}),
        getFinanceTransactionModel(conn).countDocuments({}),
        getPromotionModel(conn).countDocuments({}),
        getStaffModel(conn).countDocuments({}),
        getRoleModel(conn).countDocuments({}),
        getAccountModel(conn).countDocuments({}),
        getPostModel(conn).countDocuments({}),
        getStaticPageModel(conn).countDocuments({}),
        getCategoryModel(conn).countDocuments({}),
        getMenuItemModel(conn).countDocuments({}),
        getMediaAssetModel(conn).countDocuments({}),
        getInquiryModel(conn).countDocuments({}),
        getNotificationModel(conn).countDocuments({}),
        getAuditLogModel(conn).countDocuments({}),
      ]),
      Product.countDocuments({ stock: { $lte: 0 }, status: 'active' }),
      Product.countDocuments({ stock: { $gt: 0 }, status: 'out_of_stock' }),
      Product.countDocuments({ stock: { $lt: 0 } }),
      Company.exists({ key: 'primary' }),
      SystemConfig.exists({ key: 'primary' }),
      Language.exists({ isDefault: true }),
    ]);

    const collections = [
      { key: 'products', count: counts[0] },
      { key: 'orders', count: counts[1] },
      { key: 'customers', count: counts[2] },
      { key: 'suppliers', count: counts[3] },
      { key: 'purchase_orders', count: counts[4] },
      { key: 'warehouses', count: counts[5] },
      { key: 'stock_movements', count: counts[6] },
      { key: 'finance_transactions', count: counts[7] },
      { key: 'promotions', count: counts[8] },
      { key: 'staff', count: counts[9] },
      { key: 'roles', count: counts[10] },
      { key: 'accounts', count: counts[11] },
      { key: 'posts', count: counts[12] },
      { key: 'static_pages', count: counts[13] },
      { key: 'categories', count: counts[14] },
      { key: 'menus', count: counts[15] },
      { key: 'media_assets', count: counts[16] },
      { key: 'inquiries', count: counts[17] },
      { key: 'notifications', count: counts[18] },
      { key: 'audit_logs', count: counts[19] },
    ];

    const totalDocuments = collections.reduce((acc, c) => acc + c.count, 0);

    return NextResponse.json(
      {
        connected: true,
        checkedAt: new Date().toISOString(),
        totalCollections: collections.length,
        totalDocuments,
        collections,
        diagnostics: {
          zeroStockActiveCount,
          restockedOutCount,
          negativeStockCount,
          hasPrimaryCompany: Boolean(hasCompany),
          hasPrimaryConfig: Boolean(hasConfig),
          hasDefaultLanguage: Boolean(hasDefaultLang),
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'system.maintenance.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to run diagnostics' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * POST /api/system/maintenance
 * Admin-authenticated idempotent maintenance & dry-run reconciliation operations.
 * Never drops collections or resets production data.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:maintenance', 12, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many maintenance requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = requirePermission(req, 'settings', 'edit');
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

  const parsed = maintenanceActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid maintenance action' },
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
    const Product = getProductModel(conn);
    const Company = getCompanyModel(conn);
    const SystemConfig = getSystemConfigModel(conn);
    const Language = getLanguageModel(conn);
    const AuditLog = getAuditLogModel(conn);

    if (parsed.data.action === 'dry_run_check') {
      const [toOutOfStock, toActive, missingCompany, missingConfig, missingLang] = await Promise.all([
        Product.countDocuments({ stock: { $lte: 0 }, status: 'active' }),
        Product.countDocuments({ stock: { $gt: 0 }, status: 'out_of_stock' }),
        Company.exists({ key: 'primary' }).then((v) => !v),
        SystemConfig.exists({ key: 'primary' }).then((v) => !v),
        Language.exists({ isDefault: true }).then((v) => !v),
      ]);

      return NextResponse.json(
        {
          ok: true,
          action: 'dry_run_check',
          dryRun: true,
          wouldUpdate: {
            markOutOfStock: toOutOfStock,
            restoreActive: toActive,
            createPrimaryCompany: missingCompany,
            createPrimaryConfig: missingConfig,
            createDefaultLanguage: missingLang,
          },
          executedAt: new Date().toISOString(),
        },
        { headers: baseHeaders }
      );
    }

    if (parsed.data.action === 'recalc_stock_status') {
      const [outRes, activeRes] = await Promise.all([
        Product.updateMany(
          { stock: { $lte: 0 }, status: 'active' },
          { $set: { status: 'out_of_stock' } }
        ),
        Product.updateMany(
          { stock: { $gt: 0 }, status: 'out_of_stock' },
          { $set: { status: 'active' } }
        ),
      ]);

      const updatedTotal = outRes.modifiedCount + activeRes.modifiedCount;
      try {
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'settings',
          action: 'recalc_stock_status',
          targetCode: 'MAINT-STOCK',
          summary: `Reconciled product stock statuses (${outRes.modifiedCount} out_of_stock, ${activeRes.modifiedCount} active)`,
          severity: updatedTotal > 0 ? 'warning' : 'info',
        });
      } catch {
        // Non-blocking audit log
      }

      return NextResponse.json(
        {
          ok: true,
          action: 'recalc_stock_status',
          updated: {
            markedOutOfStock: outRes.modifiedCount,
            restoredActive: activeRes.modifiedCount,
            total: updatedTotal,
          },
          executedAt: new Date().toISOString(),
        },
        { headers: baseHeaders }
      );
    }

    // ensure_base_docs (strictly idempotent upserts; never overwrites existing records)
    let createdCompany = false;
    let createdConfig = false;
    let createdLanguages = 0;

    if (!(await Company.exists({ key: 'primary' }))) {
      await Company.create({ key: 'primary', brandName: 'TM-Admin Commerce' });
      createdCompany = true;
    }
    if (!(await SystemConfig.exists({ key: 'primary' }))) {
      await SystemConfig.create({ key: 'primary' });
      createdConfig = true;
    }
    if (!(await Language.exists({ code: 'vi' }))) {
      await Language.create({
        code: 'vi',
        name: 'Tiếng Việt',
        nativeName: 'Tiếng Việt',
        isDefault: true,
        enabled: true,
      });
      createdLanguages += 1;
    }
    if (!(await Language.exists({ code: 'en' }))) {
      await Language.create({
        code: 'en',
        name: 'English',
        nativeName: 'English',
        isDefault: false,
        enabled: true,
      });
      createdLanguages += 1;
    }

    try {
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: 'ensure_base_docs',
        targetCode: 'MAINT-BASE',
        summary: `Ensured base documents (company=${createdCompany}, config=${createdConfig}, languages=${createdLanguages})`,
        severity: 'info',
      });
    } catch {
      // Non-blocking audit log
    }

    return NextResponse.json(
      {
        ok: true,
        action: 'ensure_base_docs',
        created: {
          company: createdCompany,
          config: createdConfig,
          languages: createdLanguages,
        },
        executedAt: new Date().toISOString(),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'system.maintenance.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Maintenance operation failed' },
      { status: 500, headers: baseHeaders }
    );
  }
}
