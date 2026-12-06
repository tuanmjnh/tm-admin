import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatCompany,
  loadCompatLanguages,
  loadCompatSystemConfig,
} from '@/server/db/legacyCompat';
import { getAccountModel } from '@/server/models/Account';
import { getAttendanceModel } from '@/server/models/Attendance';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCategoryModel } from '@/server/models/Category';
import { getCompanyModel } from '@/server/models/Company';
import { getContentRedirectModel } from '@/server/models/ContentRedirect';
import { getCustomerModel } from '@/server/models/Customer';
import { getCustomerSegmentModel } from '@/server/models/CustomerSegment';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getInquiryModel } from '@/server/models/Inquiry';
import { getLanguageModel } from '@/server/models/Language';
import { getMediaAssetModel } from '@/server/models/MediaAsset';
import { getMenuItemModel } from '@/server/models/MenuItem';
import { getNotificationModel } from '@/server/models/Notification';
import { getOrderModel } from '@/server/models/Order';
import { getPayrollModel } from '@/server/models/Payroll';
import { getPostModel } from '@/server/models/Post';
import { getProductModel } from '@/server/models/Product';
import { getPromotionModel } from '@/server/models/Promotion';
import { getProviderConfigModel } from '@/server/models/ProviderConfig';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getQuotationModel } from '@/server/models/Quotation';
import { getRoleModel } from '@/server/models/Role';
import { getShipmentModel } from '@/server/models/Shipment';
import { getShippingCarrierModel } from '@/server/models/ShippingCarrier';
import { getStaffModel } from '@/server/models/Staff';
import { getStaticPageModel } from '@/server/models/StaticPage';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getSupplierModel } from '@/server/models/Supplier';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAdminUser } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const maintenanceActionSchema = z.object({
  action: z.enum([
    'dry_run_check',
    'recalc_stock_status',
    'ensure_base_docs',
    'reconcile_counters',
  ]),
  dryRun: z.boolean().optional().default(false),
});

const MAPPED_COLLECTION_NAMES = new Set([
  'products',
  'orders',
  'quotations',
  'shipping_carriers',
  'shipments',
  'customers',
  'customer_segments',
  'suppliers',
  'purchase_orders',
  'warehouses',
  'stock_movements',
  'finance_transactions',
  'promotions',
  'staff',
  'attendances',
  'payrolls',
  'roles',
  'accounts',
  'posts',
  'static_pages',
  'content_redirects',
  'categories',
  'menus',
  'menu_items',
  'media_assets',
  'inquiries',
  'notifications',
  'audit_logs',
  'companies',
  'system_configs',
  'languages',
  'revoked_sessions',
  'provider_configs',
  'module_settings',
  'schema_migrations',
]);

/**
 * GET /api/system/maintenance
 * Admin-authenticated database collection counts, full live collection inspector & integrity diagnostics.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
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
    const Product = getProductModel(conn);

    const [
      counts,
      zeroStockActiveCount,
      restockedOutCount,
      negativeStockCount,
      compatCompany,
      compatConfig,
      compatLanguages,
      rawDbCollections,
    ] = await Promise.all([
      Promise.all([
        Product.countDocuments({}),
        getOrderModel(conn).countDocuments({}),
        getQuotationModel(conn).countDocuments({}),
        getShippingCarrierModel(conn).countDocuments({}),
        getShipmentModel(conn).countDocuments({}),
        getCustomerModel(conn).countDocuments({}),
        getCustomerSegmentModel(conn).countDocuments({}),
        getSupplierModel(conn).countDocuments({}),
        getPurchaseOrderModel(conn).countDocuments({}),
        getWarehouseModel(conn).countDocuments({}),
        getStockMovementModel(conn).countDocuments({}),
        getFinanceTransactionModel(conn).countDocuments({}),
        getPromotionModel(conn).countDocuments({}),
        getStaffModel(conn).countDocuments({}),
        getAttendanceModel(conn).countDocuments({}),
        getPayrollModel(conn).countDocuments({}),
        getRoleModel(conn).countDocuments({}),
        getAccountModel(conn).countDocuments({}),
        getPostModel(conn).countDocuments({}),
        getStaticPageModel(conn).countDocuments({}),
        getCategoryModel(conn).countDocuments({}),
        getMenuItemModel(conn).countDocuments({}),
        getMediaAssetModel(conn).countDocuments({}),
        getInquiryModel(conn).countDocuments({}),
        getNotificationModel(conn).countDocuments({}),
        getProviderConfigModel(conn).countDocuments({}),
        getAuditLogModel(conn).countDocuments({}),
        getContentRedirectModel(conn).countDocuments({ isDeleted: { $ne: true } }),
      ]),
      Product.countDocuments({ stock: { $lte: 0 }, status: 'active' }),
      Product.countDocuments({ stock: { $gt: 0 }, status: 'out_of_stock' }),
      Product.countDocuments({ stock: { $lt: 0 } }),
      loadCompatCompany(conn),
      loadCompatSystemConfig(conn),
      loadCompatLanguages(conn, false),
      conn.db
        ? conn.db
            .listCollections({}, { nameOnly: true })
            .toArray()
            .then(async (cols) => {
              const sorted = cols
                .map((c) => c.name)
                .filter((name) => !name.startsWith('system.'))
                .sort((a, b) => a.localeCompare(b));
              const entries = await Promise.all(
                sorted.map(async (name) => ({
                  name,
                  count: await conn.db!.collection(name).estimatedDocumentCount(),
                  mapped: MAPPED_COLLECTION_NAMES.has(name),
                }))
              );
              return entries;
            })
        : Promise.resolve([]),
    ]);

    const collections = [
      { key: 'products', count: counts[0] },
      { key: 'orders', count: counts[1] },
      { key: 'quotations', count: counts[2] },
      { key: 'shipping_carriers', count: counts[3] },
      { key: 'shipments', count: counts[4] },
      { key: 'customers', count: counts[5] },
      { key: 'customer_segments', count: counts[6] },
      { key: 'suppliers', count: counts[7] },
      { key: 'purchase_orders', count: counts[8] },
      { key: 'warehouses', count: counts[9] },
      { key: 'stock_movements', count: counts[10] },
      { key: 'finance_transactions', count: counts[11] },
      { key: 'promotions', count: counts[12] },
      { key: 'staff', count: counts[13] },
      { key: 'attendances', count: counts[14] },
      { key: 'payrolls', count: counts[15] },
      { key: 'roles', count: counts[16] },
      { key: 'accounts', count: counts[17] },
      { key: 'posts', count: counts[18] },
      { key: 'static_pages', count: counts[19] },
      { key: 'categories', count: counts[20] },
      { key: 'menu_items', count: counts[21] },
      { key: 'media_assets', count: counts[22] },
      { key: 'inquiries', count: counts[23] },
      { key: 'notifications', count: counts[24] },
      { key: 'provider_configs', count: counts[25] },
      { key: 'audit_logs', count: counts[26] },
      { key: 'content_redirects', count: counts[27] },
    ];

    const totalDocuments = collections.reduce((acc, c) => acc + c.count, 0);
    const totalDatabaseDocuments = rawDbCollections.reduce((acc, c) => acc + c.count, 0);

    return NextResponse.json(
      {
        connected: true,
        checkedAt: new Date().toISOString(),
        totalCollections: collections.length,
        totalDocuments,
        totalDatabaseCollections: rawDbCollections.length,
        totalDatabaseDocuments,
        collections,
        allDatabaseCollections: rawDbCollections,
        diagnostics: {
          zeroStockActiveCount,
          restockedOutCount,
          negativeStockCount,
          hasPrimaryCompany: Boolean(compatCompany.company),
          hasPrimaryConfig: compatConfig.hasConfig,
          configSchemaMode: compatConfig.mode,
          hasDefaultLanguage: compatLanguages.some((l) => l.isDefault),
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
 * Never drops collections or overwrites legacy nuxt4-cms documents.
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

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) {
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

    if (parsed.data.action === 'dry_run_check') {
      const [toOutOfStock, toActive, compatCompany, compatConfig, compatLanguages] =
        await Promise.all([
          Product.countDocuments({ stock: { $lte: 0 }, status: 'active' }),
          Product.countDocuments({ stock: { $gt: 0 }, status: 'out_of_stock' }),
          loadCompatCompany(conn),
          loadCompatSystemConfig(conn),
          loadCompatLanguages(conn, false),
        ]);

      return NextResponse.json(
        {
          ok: true,
          action: 'dry_run_check',
          dryRun: true,
          wouldUpdate: {
            markOutOfStock: toOutOfStock,
            restoreActive: toActive,
            createPrimaryCompany: !compatCompany.company,
            createPrimaryConfig: !compatConfig.hasConfig,
            createDefaultLanguage: !compatLanguages.some((l) => l.isDefault),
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
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'settings',
        action: 'recalc_stock_status',
        targetCode: 'MAINT-STOCK',
        summary: `Reconciled product stock statuses (${outRes.modifiedCount} out_of_stock, ${activeRes.modifiedCount} active)`,
        severity: updatedTotal > 0 ? 'warning' : 'info',
        requestId,
      });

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

    if (parsed.data.action === 'reconcile_counters') {
      const dryRun = parsed.data.dryRun;
      const Account = getAccountModel(conn);
      const Role = getRoleModel(conn);
      const Customer = getCustomerModel(conn);
      const Order = getOrderModel(conn);

      const [accounts, roles, customers, orders] = await Promise.all([
        Account.find({ active: { $ne: false } }).select('role roleCodes').lean(),
        Role.find({}).select('_id code memberCount').lean(),
        Customer.find({}).select('_id customerCode phone email totalSpent').lean(),
        Order.find({ status: { $ne: 'cancelled' } })
          .select('customerPhone customerEmail total')
          .lean(),
      ]);

      const roleCounts = new Map<string, number>();
      for (const acc of accounts) {
        const codes = new Set<string>();
        if (typeof acc.role === 'string' && acc.role.trim()) {
          codes.add(acc.role.trim().toLowerCase());
        }
        if (Array.isArray(acc.roleCodes)) {
          for (const c of acc.roleCodes) {
            if (typeof c === 'string' && c.trim()) {
              codes.add(c.trim().toLowerCase());
            }
          }
        }
        for (const code of codes) {
          roleCounts.set(code, (roleCounts.get(code) ?? 0) + 1);
        }
      }

      let rolesDrifted = 0;
      let rolesUpdated = 0;
      for (const role of roles) {
        const code = String(role.code ?? '').trim().toLowerCase();
        const computed = roleCounts.get(code) ?? 0;
        const current = typeof role.memberCount === 'number' ? role.memberCount : 0;
        if (computed !== current) {
          rolesDrifted += 1;
          if (!dryRun) {
            await Role.updateOne({ _id: role._id }, { $set: { memberCount: computed } });
            rolesUpdated += 1;
          }
        }
      }

      const normalizePhone = (raw?: string) => String(raw ?? '').replace(/[^0-9]/g, '');
      const spentByPhone = new Map<string, number>();
      const spentByEmail = new Map<string, number>();
      for (const ord of orders) {
        const total = typeof ord.total === 'number' && Number.isFinite(ord.total) ? Math.max(0, Math.round(ord.total)) : 0;
        const phone = normalizePhone(ord.customerPhone);
        const email = String(ord.customerEmail ?? '').trim().toLowerCase();
        if (phone) spentByPhone.set(phone, (spentByPhone.get(phone) ?? 0) + total);
        if (email) spentByEmail.set(email, (spentByEmail.get(email) ?? 0) + total);
      }

      let customersDrifted = 0;
      let customersUpdated = 0;
      for (const cust of customers) {
        const phone = normalizePhone(cust.phone);
        const email = String(cust.email ?? '').trim().toLowerCase();
        const computed =
          (phone && spentByPhone.has(phone) ? spentByPhone.get(phone)! : null) ??
          (email && spentByEmail.has(email) ? spentByEmail.get(email)! : 0);
        const current = typeof cust.totalSpent === 'number' ? Math.round(cust.totalSpent) : 0;
        if (computed !== current) {
          customersDrifted += 1;
          if (!dryRun) {
            await Customer.updateOne({ _id: cust._id }, { $set: { totalSpent: computed } });
            customersUpdated += 1;
          }
        }
      }

      if (!dryRun) {
        await recordAuditLog(conn, {
          user: auth.user,
          module: 'settings',
          action: 'reconcile_counters',
          targetCode: 'MAINT-COUNTERS',
          summary: `Reconciled denormalized counters (rolesUpdated=${rolesUpdated}/${rolesDrifted}, customersUpdated=${customersUpdated}/${customersDrifted})`,
          severity: rolesUpdated > 0 || customersUpdated > 0 ? 'warning' : 'info',
          requestId,
        });
      }

      return NextResponse.json(
        {
          ok: true,
          action: 'reconcile_counters',
          dryRun,
          reconciled: {
            rolesDrifted,
            rolesUpdated,
            customersDrifted,
            customersUpdated,
          },
          executedAt: new Date().toISOString(),
        },
        { headers: baseHeaders }
      );
    }

    // ensure_base_docs (legacy-safe: never inserts fake key:'primary' docs if legacy docs exist!)
    let createdCompany = false;
    let createdConfig = false;
    let createdLanguages = 0;

    const [compatCompany, compatConfig] = await Promise.all([
      loadCompatCompany(conn),
      loadCompatSystemConfig(conn),
    ]);

    if (!compatCompany.company) {
      await Company.create({ key: 'primary', brandName: 'TM-Admin Commerce' });
      createdCompany = true;
    }
    if (!compatConfig.hasConfig) {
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

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'ensure_base_docs',
      targetCode: 'MAINT-BASE',
      summary: `Ensured base documents (company=${createdCompany}, config=${createdConfig}, languages=${createdLanguages})`,
      severity: 'info',
      requestId,
    });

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
