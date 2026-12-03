import 'server-only';
import type { Connection } from 'mongoose';
import {
  ALL_SEED_MODULE_IDS,
  SEED_MODULES,
  SEED_TAG,
  getSeedScaleDefinition,
  resolveSeedModuleOrder,
  type SeedCollectionDelta,
  type SeedExecutionMode,
  type SeedInventoryItem,
  type SeedModuleId,
  type SeedModuleRunResult,
  type SeedPurgeReport,
  type SeedRunOptions,
  type SeedRunReport,
} from '@/lib/seedCatalog';
import {
  INDUSTRY_PACKS,
  VIETNAMESE_CUSTOMERS_POOL,
  createSeededRng,
  pickOne,
  randInt,
} from './industryData';

/**
 * Hard security boundary: these collections are NEVER deleted by purge_seeded,
 * regardless of input parameters or document tags.
 */
const NEVER_PURGE_COLLECTIONS = new Set([
  'accounts',
  'companies',
  'system_configs',
  'languages',
  'roles',
  'provider_configs',
  'revoked_sessions',
  'audit_logs',
]);

type RawDb = NonNullable<Connection['db']>;

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function ymd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildSlugIndex(slugMap: Record<string, string>) {
  return Object.entries(slugMap)
    .filter(([locale, value]) => Boolean(locale) && Boolean(value))
    .map(([locale, value]) => ({ locale, value: String(value).trim().toLowerCase() }));
}

function createDelta(collection: string): SeedCollectionDelta {
  return {
    collection,
    inserted: 0,
    updated: 0,
    skipped: 0,
    totalProcessed: 0,
  };
}

async function applySeedRecord(
  db: RawDb,
  collectionName: string,
  filter: Record<string, unknown>,
  doc: Record<string, unknown>,
  mode: SeedExecutionMode,
  delta: SeedCollectionDelta,
  opts: {
    moduleId: SeedModuleId;
    industry: string;
    protectedCore?: boolean;
  }
): Promise<void> {
  delta.totalProcessed += 1;
  const col = db.collection(collectionName);
  const now = new Date();

  const stampedDoc: Record<string, unknown> = opts.protectedCore
    ? { ...doc }
    : {
        ...doc,
        _seedTag: SEED_TAG,
        _seedModule: opts.moduleId,
        _seedIndustry: opts.industry,
      };

  const existing = await col.findOne(filter, { projection: { _id: 1, _seedTag: 1 } });

  if (mode === 'dry_run') {
    if (!existing) {
      delta.inserted += 1;
    } else if (!opts.protectedCore && existing._seedTag === SEED_TAG) {
      delta.skipped += 1;
    } else {
      delta.skipped += 1;
    }
    return;
  }

  if (!existing) {
    await col.insertOne({
      ...stampedDoc,
      createdAt: stampedDoc.createdAt ?? now,
      updatedAt: stampedDoc.updatedAt ?? now,
    });
    delta.inserted += 1;
    return;
  }

  if (mode === 'refresh_seeded' && !opts.protectedCore && existing._seedTag === SEED_TAG) {
    const { createdAt: _ignoreCreatedAt, ...updatable } = stampedDoc;
    void _ignoreCreatedAt;
    await col.updateOne(
      { _id: existing._id, _seedTag: SEED_TAG },
      { $set: { ...updatable, updatedAt: now } }
    );
    delta.updated += 1;
    return;
  }

  delta.skipped += 1;
}

export async function getSeedInventory(conn: Connection): Promise<SeedInventoryItem[]> {
  const db = conn.db;
  if (!db) return [];

  const items = await Promise.all(
    SEED_MODULES.map(async (mod) => {
      const collections = await Promise.all(
        mod.collections.map(async (name) => {
          const col = db.collection(name);
          const [totalCount, seededCount] = await Promise.all([
            col.countDocuments({}),
            mod.protectedFromPurge
              ? Promise.resolve(0)
              : col.countDocuments({ _seedTag: SEED_TAG }),
          ]);
          return { name, totalCount, seededCount };
        })
      );

      return {
        moduleId: mod.id,
        collections,
        totalCount: collections.reduce((s, c) => s + c.totalCount, 0),
        seededCount: collections.reduce((s, c) => s + c.seededCount, 0),
      };
    })
  );

  return items;
}

export async function runCustomSeed(
  conn: Connection,
  rawOptions: SeedRunOptions,
  actorName: string
): Promise<SeedRunReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const startedAt = Date.now();
  const mode: SeedExecutionMode = rawOptions.mode;
  const dryRun = mode === 'dry_run';
  const industry = rawOptions.industry;
  const scale = rawOptions.scale;
  const dateRangeDays = Math.min(90, Math.max(1, Math.floor(rawOptions.dateRangeDays || 14)));
  const seedNumber = Math.min(999_999, Math.max(1, Math.floor(rawOptions.seedNumber || 2026)));
  const selectedModules: SeedModuleId[] =
    rawOptions.modules.length > 0 ? rawOptions.modules : [...ALL_SEED_MODULE_IDS];
  const resolvedModules = resolveSeedModuleOrder(
    selectedModules,
    rawOptions.autoResolveDependencies
  );

  const pack = INDUSTRY_PACKS[industry] ?? INDUSTRY_PACKS.office_tech;
  const scaleDef = getSeedScaleDefinition(scale);
  const brandName = rawOptions.brandName?.trim() || pack.brandName;
  const rng = createSeededRng(seedNumber);
  const now = new Date();
  const year = now.getFullYear();

  const results: SeedModuleRunResult[] = [];

  for (const moduleId of resolvedModules) {
    const modStart = Date.now();
    const deltas: SeedCollectionDelta[] = [];

    if (moduleId === 'core_system') {
      const langDelta = createDelta('languages');
      for (const lang of [
        { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', isDefault: true, enabled: true },
        { code: 'en', name: 'English', nativeName: 'English', isDefault: false, enabled: true },
      ]) {
        await applySeedRecord(db, 'languages', { code: lang.code }, lang, mode, langDelta, {
          moduleId,
          industry,
          protectedCore: true,
        });
      }
      deltas.push(langDelta);

      const compDelta = createDelta('companies');
      const hasAnyCompany = (await db.collection('companies').countDocuments({})) > 0;
      if (hasAnyCompany) {
        compDelta.totalProcessed = 1;
        compDelta.skipped = 1;
      } else {
        await applySeedRecord(
          db,
          'companies',
          { key: 'primary' },
          {
            key: 'primary',
            brandName,
            legalName: pack.legalName,
            taxCode: '0316888999',
            hotline: pack.hotline,
            email: pack.email,
            website: pack.website,
            address: pack.address,
            logoUrl: '/tenants/default/logo.svg',
          },
          mode,
          compDelta,
          { moduleId, industry, protectedCore: true }
        );
      }
      deltas.push(compDelta);

      const cfgDelta = createDelta('system_configs');
      const hasAnyConfig = (await db.collection('system_configs').countDocuments({})) > 0;
      if (hasAnyConfig) {
        cfgDelta.totalProcessed = 1;
        cfgDelta.skipped = 1;
      } else {
        await applySeedRecord(
          db,
          'system_configs',
          { key: 'primary' },
          {
            key: 'primary',
            defaultEditor: 'tiptap',
            defaultLocale: 'vi',
            defaultAdminLocale: 'vi',
            urlStrategy: 'prefix_except_default',
            timezone: 'Asia/Ho_Chi_Minh',
            dateFormat: 'DD/MM/YYYY',
            timeFormat: '24h',
            firstDayOfWeek: 'monday',
            numberLocale: 'vi-VN',
            measurementUnit: 'metric',
            currencyCode: 'VND',
            currencySymbol: '₫',
            currencyPosition: 'suffix',
            decimalPlaces: 0,
            roundingMode: 'round',
            currencies: [
              { code: 'VND', name: 'Việt Nam Đồng', symbol: '₫', exchangeRate: 1, decimalPlaces: 0, isBase: true, enabled: true },
              { code: 'USD', name: 'US Dollar', symbol: '$', exchangeRate: 25400, decimalPlaces: 2, isBase: false, enabled: true },
            ],
            taxRatePercent: 8,
            taxIncludedInPrice: true,
          },
          mode,
          cfgDelta,
          { moduleId, industry, protectedCore: true }
        );
      }
      deltas.push(cfgDelta);
    }

    if (moduleId === 'roles_rbac') {
      const roleDelta = createDelta('roles');
      const fullActions = ['view', 'create', 'edit', 'delete', 'export'];
      const adminActions = ['view', 'create', 'edit', 'export'];
      const allModules = [
        'orders', 'shipping', 'pos', 'products', 'inventory', 'customers',
        'promotions', 'purchasing', 'finance', 'staff', 'content', 'audit',
        'workspace_settings', 'settings',
      ];
      const rootMatrix = Object.fromEntries(allModules.map((m) => [m, [...fullActions]]));
      const adminMatrix = Object.fromEntries(allModules.map((m) => [m, [...adminActions]]));
      const roles = [
        {
          code: 'root',
          name: 'Siêu quản trị (Root)',
          description: 'Quyền tối cao duy nhất được xóa vĩnh viễn dữ liệu và truy cập Seed Studio.',
          isSystem: true,
          memberCount: 1,
          permissions: rootMatrix,
        },
        {
          code: 'admin',
          name: 'Quản trị hệ thống',
          description: 'Điều hành toàn bộ phân hệ, phân quyền và cấu hình (không gồm xóa vĩnh viễn & Seed Studio).',
          isSystem: true,
          memberCount: 1,
          permissions: adminMatrix,
        },
        {
          code: 'manager',
          name: 'Quản lý vận hành',
          description: 'Quản lý đơn hàng, kho, báo giá, khách hàng, khuyến mãi và báo cáo doanh thu.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            orders: ['view', 'create', 'edit', 'export'],
            shipping: ['view', 'create', 'edit', 'export'],
            pos: ['view', 'create'],
            products: ['view', 'create', 'edit', 'export'],
            inventory: ['view', 'create', 'edit', 'export'],
            customers: ['view', 'create', 'edit', 'export'],
            promotions: ['view', 'create', 'edit'],
            purchasing: ['view', 'create', 'edit'],
            finance: ['view', 'export'],
            staff: ['view'],
            content: ['view', 'create', 'edit'],
            audit: ['view'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'staff',
          name: 'Nhân viên bán hàng',
          description: 'Xử lý bán hàng POS, đơn hàng, báo giá, chăm sóc khách hàng và nội dung.',
          isSystem: true,
          memberCount: 2,
          permissions: {
            orders: ['view', 'create', 'edit'],
            shipping: ['view', 'create'],
            pos: ['view', 'create'],
            products: ['view'],
            inventory: ['view'],
            customers: ['view', 'create', 'edit'],
            promotions: ['view'],
            content: ['view', 'create', 'edit'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'warehouse',
          name: 'Thủ kho & Nhập hàng',
          description: 'Kiểm soát tồn kho, điều chuyển kho, nhập hàng và đóng gói vận đơn.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            products: ['view', 'edit'],
            inventory: ['view', 'create', 'edit', 'export'],
            purchasing: ['view', 'create', 'edit'],
            shipping: ['view', 'create', 'edit'],
            orders: ['view', 'edit'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'accountant',
          name: 'Kế toán & Tài chính',
          description: 'Quản lý thu chi, công nợ, chấm công và bảng lương.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            finance: ['view', 'create', 'edit', 'export'],
            orders: ['view', 'export'],
            purchasing: ['view', 'export'],
            staff: ['view', 'edit', 'export'],
            customers: ['view'],
            workspace_settings: ['view'],
          },
        },
      ];

      for (const role of roles) {
        await applySeedRecord(db, 'roles', { code: role.code }, role, mode, roleDelta, {
          moduleId,
          industry,
          protectedCore: true,
        });
      }
      if (mode !== 'dry_run') {
        await db.collection('roles').updateOne(
          { code: 'admin' },
          { $set: { permissions: adminMatrix, updatedAt: now } }
        );
      }
      deltas.push(roleDelta);
    }

    if (moduleId === 'warehouses_suppliers') {
      const whDelta = createDelta('warehouses');
      const warehouses = [
        {
          code: 'WH-HCM',
          name: `Kho Tổng TP.HCM — ${brandName}`,
          branchType: 'main',
          address: pack.address,
          manager: 'Trần Quốc Bảo',
          phone: '0909 111 222',
          active: true,
          isDefault: true,
        },
        {
          code: 'WH-HN',
          name: 'Kho Chi nhánh Hà Nội',
          branchType: 'branch',
          address: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội',
          manager: 'Nguyễn Thu Hà',
          phone: '0912 333 444',
          active: true,
          isDefault: false,
        },
        {
          code: 'WH-DN',
          name: 'Cửa hàng Bán lẻ Đà Nẵng',
          branchType: 'retail',
          address: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
          manager: 'Lê Minh Khang',
          phone: '0935 555 666',
          active: true,
          isDefault: false,
        },
      ];
      for (const wh of warehouses) {
        await applySeedRecord(db, 'warehouses', { code: wh.code }, wh, mode, whDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(whDelta);

      const supDelta = createDelta('suppliers');
      for (const sup of pack.suppliers) {
        await applySeedRecord(
          db,
          'suppliers',
          { supplierCode: sup.code },
          {
            supplierCode: sup.code,
            name: sup.name,
            contactName: sup.contactName,
            phone: sup.phone,
            email: sup.email,
            taxCode: sup.taxCode,
            address: sup.address,
            debtBalance: sup.debtBalance,
            note: sup.note,
            active: true,
          },
          mode,
          supDelta,
          { moduleId, industry }
        );
      }
      deltas.push(supDelta);
    }

    if (moduleId === 'catalog') {
      const catDelta = createDelta('categories');
      let productSort = 0;
      let postSort = 0;
      for (const c of pack.categories) {
        const sortOrder = c.type === 'product' ? ++productSort : ++postSort;
        const slug = { vi: c.slugVi, en: c.slugEn };
        await applySeedRecord(
          db,
          'categories',
          { type: c.type, 'slug.vi': c.slugVi },
          {
            type: c.type,
            name: { vi: c.vi, en: c.en },
            slug,
            slugIndex: buildSlugIndex(slug),
            parentId: null,
            sortOrder,
            active: true,
          },
          mode,
          catDelta,
          { moduleId, industry }
        );
      }
      deltas.push(catDelta);

      const dbCategories = await db.collection('categories').find({ type: 'product' }).toArray();
      const catIdBySlug = new Map<string, string>();
      for (const doc of dbCategories) {
        const viSlug = (doc.slug as Record<string, string> | undefined)?.vi;
        if (viSlug) catIdBySlug.set(viSlug, doc._id.toString());
      }

      const prodDelta = createDelta('products');
      const editionSuffixes = ['', ' Plus', ' Pro'];
      const editionSlugs = ['', '-plus', '-pro'];
      const targetProducts = scaleDef.counts.products;

      for (let i = 0; i < targetProducts; i++) {
        const tpl = pack.products[i % pack.products.length];
        const tier = Math.floor(i / pack.products.length);
        const suffix = editionSuffixes[tier % editionSuffixes.length] || (tier > 0 ? ` V${tier + 1}` : '');
        const slugSuffix = editionSlugs[tier % editionSlugs.length] || (tier > 0 ? `-v${tier + 1}` : '');
        const priceMultiplier = tier === 0 ? 1 : tier === 1 ? 1.15 : 1.3;
        const price = Math.round((tpl.price * priceMultiplier) / 10000) * 10000;
        const compareAtPrice = Math.round((tpl.compareAtPrice * priceMultiplier) / 10000) * 10000;
        const costPrice = Math.round((tpl.costPrice * priceMultiplier) / 10000) * 10000;

        // Guarantee realistic low-stock and out-of-stock samples for dashboard alerts
        let stock = randInt(rng, 18, 95);
        let lowStockThreshold = 10;
        let status: 'active' | 'out_of_stock' = 'active';
        if (i === 2) {
          stock = 6;
          lowStockThreshold = 10;
        } else if (i === targetProducts - 1 && targetProducts >= 4) {
          stock = 0;
          lowStockThreshold = 5;
          status = 'out_of_stock';
        }

        const sku = `${tpl.skuPrefix}-${String(i + 1).padStart(3, '0')}`;
        const slug = {
          vi: `${tpl.slugVi}${slugSuffix}`,
          en: `${tpl.slugEn}${slugSuffix}`,
        };

        await applySeedRecord(
          db,
          'products',
          { sku },
          {
            sku,
            barcode: `8936${String(seedNumber % 1000).padStart(3, '0')}${String(i + 1).padStart(6, '0')}`,
            uom: tpl.uom,
            productType: 'simple',
            name: {
              vi: `${tpl.vi}${suffix}`,
              en: `${tpl.en}${suffix}`,
            },
            slug,
            slugIndex: buildSlugIndex(slug),
            description: {
              vi: tpl.descVi,
              en: tpl.descEn,
            },
            categoryId: catIdBySlug.get(tpl.categorySlugVi) ?? '',
            categoryName: tpl.categoryNameVi,
            price,
            compareAtPrice,
            costPrice,
            stock,
            lowStockThreshold,
            tags: [...tpl.tags, ...(i === 2 ? ['low-stock'] : [])],
            status,
            editorPreference: 'tiptap',
            gallery: [],
            attributes: [],
            options: [],
            variants: [],
          },
          mode,
          prodDelta,
          { moduleId, industry }
        );
      }
      deltas.push(prodDelta);
    }

    if (moduleId === 'customers_crm') {
      const segDelta = createDelta('customer_segments');
      const segments = [
        {
          code: 'RETAIL',
          title: 'Khách lẻ tiêu chuẩn',
          description: 'Khách hàng mua lẻ tại cửa hàng hoặc website.',
          defaultDiscountPercent: 0,
          freeShipping: false,
          autoJoinCriteria: { minSpent: 0, minOrders: 0 },
          sort: 1,
          active: true,
        },
        {
          code: 'VIP',
          title: 'Thành viên VIP',
          description: 'Ưu đãi 5% tự động và miễn phí giao hàng toàn quốc.',
          defaultDiscountPercent: 5,
          freeShipping: true,
          autoJoinCriteria: { minSpent: 15000000, minOrders: 3 },
          sort: 2,
          active: true,
        },
        {
          code: 'WHOLESALE',
          title: 'Đại lý / Doanh nghiệp B2B',
          description: 'Chiết khấu 10% cho đơn hàng doanh nghiệp số lượng lớn.',
          defaultDiscountPercent: 10,
          freeShipping: true,
          autoJoinCriteria: { minSpent: 50000000, minOrders: 2 },
          sort: 3,
          active: true,
        },
      ];
      for (const seg of segments) {
        await applySeedRecord(db, 'customer_segments', { code: seg.code }, seg, mode, segDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(segDelta);

      const cusDelta = createDelta('customers');
      const targetCustomers = Math.min(VIETNAMESE_CUSTOMERS_POOL.length, scaleDef.counts.customers);
      for (let i = 0; i < targetCustomers; i++) {
        const c = VIETNAMESE_CUSTOMERS_POOL[i];
        const customerCode = `CUS-${String(i + 1).padStart(3, '0')}`;
        const segmentCode = c.segment.toUpperCase();
        const totalOrders = c.segment === 'wholesale' ? randInt(rng, 3, 8) : c.segment === 'vip' ? randInt(rng, 2, 5) : randInt(rng, 1, 3);
        const totalSpent = totalOrders * randInt(rng, 15, 110) * 100000;
        await applySeedRecord(
          db,
          'customers',
          { customerCode },
          {
            customerCode,
            name: c.name,
            phone: c.phone,
            email: c.email,
            segment: c.segment,
            segmentCode,
            loyaltyPoints: Math.floor(totalSpent / 50000),
            address: c.address,
            totalOrders,
            totalSpent,
            note: c.segment === 'wholesale' ? 'Xuất hóa đơn VAT điện tử.' : '',
            active: true,
          },
          mode,
          cusDelta,
          { moduleId, industry }
        );
      }
      deltas.push(cusDelta);

      const inqDelta = createDelta('inquiries');
      const inqStatuses = ['new', 'in_progress', 'resolved'] as const;
      for (let i = 0; i < scaleDef.counts.inquiries; i++) {
        const c = VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length];
        const ticketCode = `INQ-${year}-${String(i + 1).padStart(4, '0')}`;
        const isWholesale = i % 2 === 0;
        await applySeedRecord(
          db,
          'inquiries',
          { ticketCode },
          {
            ticketCode,
            type: isWholesale ? 'wholesale' : 'support',
            customerName: c.name,
            phone: c.phone,
            email: c.email,
            company: isWholesale ? c.name : '',
            subject: isWholesale
              ? pack.inquirySubject
              : `Hỗ trợ kiểm tra tình trạng đơn hàng tại ${brandName} #${i + 1}`,
            message: isWholesale
              ? pack.inquiryMessage
              : 'Nhờ bộ phận CSKH kiểm tra tiến độ giao hàng và hỗ trợ xuất hóa đơn điện tử.',
            priority: isWholesale ? 'high' : 'normal',
            status: inqStatuses[i % inqStatuses.length],
            assignee: isWholesale ? 'Nguyễn Ngọc Linh' : 'Phạm Hoàng Minh',
            internalNote: i === 1 ? 'Đã liên hệ khách hàng xác nhận khung giờ giao.' : '',
            source: isWholesale ? 'website' : 'portal',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 1)),
          },
          mode,
          inqDelta,
          { moduleId, industry }
        );
      }
      deltas.push(inqDelta);
    }

    if (moduleId === 'sales_orders') {
      const promoDelta = createDelta('promotions');
      const promotions = [
        {
          code: 'WELCOME10',
          name: 'Giảm 10% cho đơn hàng đầu tiên',
          discountType: 'percent',
          discountValue: 10,
          maxDiscount: 500000,
          minOrderValue: 1000000,
          channel: 'website',
          maxUses: 200,
          usedCount: randInt(rng, 10, 40),
          startsAt: ymd(daysAgo(15)),
          endsAt: ymd(daysAgo(-45)),
          status: 'active',
          note: `Ưu đãi chào mừng khách mới tại ${brandName}.`,
        },
        {
          code: 'VIP200K',
          name: 'Voucher tri ân thành viên VIP 200.000đ',
          discountType: 'fixed',
          discountValue: 200000,
          maxDiscount: 200000,
          minOrderValue: 2500000,
          channel: 'all',
          maxUses: 100,
          usedCount: randInt(rng, 5, 25),
          startsAt: ymd(daysAgo(10)),
          endsAt: ymd(daysAgo(-60)),
          status: 'active',
          note: 'Áp dụng tại cả POS và Website.',
        },
        {
          code: 'FREESHIP',
          name: 'Miễn phí vận chuyển toàn quốc',
          discountType: 'free_shipping',
          discountValue: 0,
          maxDiscount: 50000,
          minOrderValue: 1500000,
          channel: 'all',
          maxUses: 0,
          usedCount: randInt(rng, 18, 60),
          startsAt: ymd(daysAgo(30)),
          endsAt: ymd(daysAgo(-90)),
          status: 'active',
          note: 'Hỗ trợ tối đa 50.000đ phí vận chuyển.',
        },
      ];
      for (const promo of promotions) {
        await applySeedRecord(db, 'promotions', { code: promo.code }, promo, mode, promoDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(promoDelta);

      // Pull available products & customers (falls back gracefully on dry_run before insert)
      const dbProducts = await db.collection('products').find({}).limit(30).toArray();
      const dbCustomers = await db.collection('customers').find({}).limit(30).toArray();

      const fallbackProducts = pack.products.map((p, idx) => ({
        _id: '',
        sku: `${p.skuPrefix}-${String(idx + 1).padStart(3, '0')}`,
        name: { vi: p.vi },
        uom: p.uom,
        price: p.price,
        costPrice: p.costPrice,
      }));
      const productPool = dbProducts.length > 0 ? dbProducts : fallbackProducts;
      const customerPool =
        dbCustomers.length > 0
          ? dbCustomers
          : VIETNAMESE_CUSTOMERS_POOL.map((c, idx) => ({
              _id: '',
              customerCode: `CUS-${String(idx + 1).padStart(3, '0')}`,
              name: c.name,
              phone: c.phone,
              email: c.email,
              segment: c.segment,
              address: c.address,
            }));

      const ordDelta = createDelta('orders');
      const channels = ['website', 'pos', 'wholesale', 'admin'] as const;
      const statuses = ['completed', 'completed', 'completed', 'shipping', 'processing', 'pending'] as const;

      for (let i = 0; i < scaleDef.counts.orders; i++) {
        const cust = customerPool[i % customerPool.length];
        const lineCount = randInt(rng, 1, 2);
        const items: Array<{
          productId: string;
          sku: string;
          productName: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }> = [];
        let subtotal = 0;

        for (let li = 0; li < lineCount; li++) {
          const prod = productPool[(i + li * 2) % productPool.length];
          const qty = cust.segment === 'wholesale' ? randInt(rng, 2, 5) : randInt(rng, 1, 2);
          const unitPrice = Number(prod.price) || 500000;
          const lineTotal = unitPrice * qty;
          subtotal += lineTotal;
          const prodName =
            typeof prod.name === 'object' && prod.name !== null
              ? String((prod.name as Record<string, string>).vi || prod.sku)
              : String(prod.name || prod.sku);
          items.push({
            productId: prod._id ? String(prod._id) : '',
            sku: String(prod.sku),
            productName: prodName,
            quantity: qty,
            unitPrice,
            lineTotal,
          });
        }

        const discount = cust.segment === 'wholesale' ? Math.round(subtotal * 0.05) : cust.segment === 'vip' ? Math.min(200000, Math.round(subtotal * 0.05)) : 0;
        const total = Math.max(0, subtotal - discount);
        const status = statuses[i % statuses.length];
        const paymentStatus = status === 'completed' || status === 'shipping' ? 'paid' : status === 'processing' ? 'partial' : 'unpaid';
        const paidAmount = paymentStatus === 'paid' ? total : paymentStatus === 'partial' ? Math.round(total * 0.5) : 0;
        const offsetDays = Math.floor((i * dateRangeDays) / Math.max(1, scaleDef.counts.orders));
        const createdAt = daysAgo(offsetDays);
        const orderCode = `ORD-${year}-${String(i + 1).padStart(4, '0')}`;

        await applySeedRecord(
          db,
          'orders',
          { orderCode },
          {
            orderCode,
            customerName: String(cust.name),
            customerPhone: String(cust.phone || ''),
            customerEmail: String(cust.email || ''),
            channel: cust.segment === 'wholesale' ? 'wholesale' : channels[i % channels.length],
            items,
            subtotal,
            discount,
            total,
            paidAmount,
            paymentStatus,
            status,
            note: status === 'completed' ? 'Đã bàn giao và đối soát thanh toán.' : 'Đơn hàng mẫu tạo từ Seed Studio.',
            createdAt,
            updatedAt: createdAt,
          },
          mode,
          ordDelta,
          { moduleId, industry }
        );
      }
      deltas.push(ordDelta);

      const quotDelta = createDelta('quotations');
      const quotStatuses = ['sent', 'draft', 'accepted'] as const;
      for (let i = 0; i < scaleDef.counts.quotations; i++) {
        const cust = customerPool[i % customerPool.length];
        const prod = productPool[i % productPool.length];
        const qty = randInt(rng, 3, 10);
        const unitPrice = Math.round((Number(prod.price) || 1000000) * 0.95);
        const costPrice = Number(prod.costPrice) || Math.round(unitPrice * 0.65);
        const subtotal = unitPrice * qty;
        const discount = Math.round(subtotal * 0.05);
        const total = subtotal - discount;
        const estimatedCost = costPrice * qty;
        const prodName =
          typeof prod.name === 'object' && prod.name !== null
            ? String((prod.name as Record<string, string>).vi || prod.sku)
            : String(prod.name || prod.sku);
        const code = `BG-${year}-${String(i + 1).padStart(4, '0')}`;

        await applySeedRecord(
          db,
          'quotations',
          { code },
          {
            code,
            title: `Báo giá ${qty} ${prod.uom || 'bộ'} ${prodName}`,
            customerId: cust._id ? String(cust._id) : '',
            customerName: String(cust.name),
            customerPhone: String(cust.phone || ''),
            customerEmail: String(cust.email || ''),
            channel: 'admin',
            status: quotStatuses[i % quotStatuses.length],
            items: [
              {
                productId: prod._id ? String(prod._id) : '',
                sku: String(prod.sku),
                productName: prodName,
                uom: String(prod.uom || 'Chiếc'),
                quantity: qty,
                unitPrice,
                costPrice,
                lineTotal: subtotal,
              },
            ],
            subtotal,
            discount,
            shippingFee: 0,
            total,
            estimatedCost,
            estimatedProfit: total - estimatedCost,
            validUntil: daysAgo(-14),
            note: 'Báo giá đã bao gồm VAT 8% theo cấu hình hệ thống.',
            version: 1,
            createdBy: 'Nguyễn Ngọc Linh',
            createdAt: daysAgo(Math.min(dateRangeDays, i * 2 + 1)),
          },
          mode,
          quotDelta,
          { moduleId, industry }
        );
      }
      deltas.push(quotDelta);
    }

    if (moduleId === 'inventory_purchasing') {
      const dbWarehouses = await db.collection('warehouses').find({}).toArray();
      const dbSuppliers = await db.collection('suppliers').find({}).toArray();
      const dbProducts = await db.collection('products').find({}).limit(20).toArray();

      const whMain = dbWarehouses.find((w) => w.code === 'WH-HCM') ?? dbWarehouses[0];
      const whHn = dbWarehouses.find((w) => w.code === 'WH-HN') ?? dbWarehouses[1] ?? whMain;

      const poDelta = createDelta('purchase_orders');
      const movDelta = createDelta('stock_movements');

      for (let i = 0; i < scaleDef.counts.purchaseOrders; i++) {
        const sup = dbSuppliers[i % Math.max(1, dbSuppliers.length)];
        const prod = dbProducts[i % Math.max(1, dbProducts.length)];
        const tplProd = pack.products[i % pack.products.length];
        const qty = randInt(rng, 10, 30);
        const unitCost = Number(prod?.costPrice) || tplProd.costPrice;
        const total = qty * unitCost;
        const isReceived = i % 2 === 0;
        const poCode = `PO-${year}-${String(i + 1).padStart(4, '0')}`;
        const prodName =
          prod && typeof prod.name === 'object' && prod.name !== null
            ? String((prod.name as Record<string, string>).vi)
            : tplProd.vi;
        const sku = String(prod?.sku || `${tplProd.skuPrefix}-${String(i + 1).padStart(3, '0')}`);

        await applySeedRecord(
          db,
          'purchase_orders',
          { poCode },
          {
            poCode,
            supplierId: sup?._id ? String(sup._id) : '',
            supplierName: String(sup?.name || pack.suppliers[0].name),
            warehouseId: whMain?._id ? String(whMain._id) : '',
            warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
            items: [
              {
                productId: prod?._id ? String(prod._id) : '',
                sku,
                productName: prodName,
                quantity: qty,
                receivedQuantity: isReceived ? qty : 0,
                unitCost,
                lineTotal: total,
              },
            ],
            total,
            status: isReceived ? 'received' : 'ordered',
            receivedAt: isReceived ? daysAgo(Math.min(dateRangeDays, i + 2)) : null,
            note: isReceived ? 'Đã kiểm đếm đủ và nhập kho tổng.' : 'Đang chờ nhà cung cấp giao hàng.',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 4)),
          },
          mode,
          poDelta,
          { moduleId, industry }
        );

        // Matching stock movement for each PO + transfer sample
        const movementCode = `STK-${year}-${String(i + 1).padStart(4, '0')}`;
        const mvType = i % 3 === 0 ? 'import' : i % 3 === 1 ? 'export' : 'transfer';
        await applySeedRecord(
          db,
          'stock_movements',
          { movementCode },
          {
            movementCode,
            type: mvType,
            productId: prod?._id ? String(prod._id) : '',
            productSku: sku,
            productName: prodName,
            warehouseId: whMain?._id ? String(whMain._id) : '',
            warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
            toWarehouseId: mvType === 'transfer' && whHn?._id ? String(whHn._id) : '',
            toWarehouseName: mvType === 'transfer' ? String(whHn?.name || 'Kho Chi nhánh Hà Nội') : '',
            quantityDelta: mvType === 'import' ? qty : -Math.min(qty, 8),
            balanceAfter: Math.max(0, Number(prod?.stock ?? 30)),
            referenceCode: mvType === 'import' ? poCode : `ORD-${year}-0001`,
            note:
              mvType === 'import'
                ? `Nhập kho theo phiếu ${poCode}`
                : mvType === 'transfer'
                  ? 'Điều chuyển tồn kho bổ sung chi nhánh'
                  : 'Xuất bán theo đơn hàng mẫu',
            actor: 'Trần Quốc Bảo',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 1)),
          },
          mode,
          movDelta,
          { moduleId, industry }
        );
      }
      deltas.push(poDelta, movDelta);
    }

    if (moduleId === 'shipping') {
      const carDelta = createDelta('shipping_carriers');
      const carriers = [
        {
          code: 'ghn',
          title: 'Giao Hàng Nhanh (GHN)',
          logo: '',
          environment: 'sandbox',
          isConnected: false,
          isActive: true,
          isDefault: true,
          rateCard: { baseFee: 28000, perKgFee: 6000, codFeePercent: 0.5, freeShipThreshold: 3000000, estimatedDaysMin: 1, estimatedDaysMax: 3 },
          settings: { defaultServiceCode: 'STANDARD', payer: 'shop', autoCompleteOrderOnDelivered: true, defaultNote: 'Cho khách kiểm tra hàng trước khi thanh toán' },
        },
        {
          code: 'ghtk',
          title: 'Giao Hàng Tiết Kiệm (GHTK)',
          logo: '',
          environment: 'sandbox',
          isConnected: false,
          isActive: true,
          isDefault: false,
          rateCard: { baseFee: 24000, perKgFee: 5000, codFeePercent: 0.5, freeShipThreshold: 2500000, estimatedDaysMin: 2, estimatedDaysMax: 4 },
          settings: { defaultServiceCode: 'ROAD', payer: 'customer', autoCompleteOrderOnDelivered: true, defaultNote: 'Giao giờ hành chính' },
        },
        {
          code: 'viettelpost',
          title: 'Viettel Post',
          logo: '',
          environment: 'sandbox',
          isConnected: false,
          isActive: true,
          isDefault: false,
          rateCard: { baseFee: 30000, perKgFee: 7000, codFeePercent: 0.8, freeShipThreshold: 5000000, estimatedDaysMin: 2, estimatedDaysMax: 5 },
          settings: { defaultServiceCode: 'VCN', payer: 'shop', autoCompleteOrderOnDelivered: false, defaultNote: 'Hàng dễ vỡ, nhẹ tay' },
        },
      ];
      for (const car of carriers) {
        await applySeedRecord(db, 'shipping_carriers', { code: car.code }, car, mode, carDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(carDelta);

      const shipDelta = createDelta('shipments');
      const dbOrders = await db.collection('orders').find({}).sort({ createdAt: -1 }).limit(10).toArray();
      const targetShipments = Math.max(2, Math.min(8, Math.ceil(scaleDef.counts.orders / 2)));

      for (let i = 0; i < targetShipments; i++) {
        const ord = dbOrders[i % Math.max(1, dbOrders.length)];
        const car = carriers[i % carriers.length];
        const status = i % 3 === 0 ? 'delivered' : i % 3 === 1 ? 'delivering' : 'picked';
        const code = `VD-${year}-${String(i + 1).padStart(4, '0')}`;
        const orderCode = String(ord?.orderCode || `ORD-${year}-${String(i + 1).padStart(4, '0')}`);

        await applySeedRecord(
          db,
          'shipments',
          { code },
          {
            code,
            orderId: ord?._id ? String(ord._id) : '',
            orderCode,
            carrierCode: car.code,
            carrierName: car.title,
            trackingNumber: `${car.code.toUpperCase()}-${year}-${88100 + i}`,
            status,
            customerName: String(ord?.customerName || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].name),
            customerPhone: String(ord?.customerPhone || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].phone),
            shippingAddress: VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].address,
            weight: randInt(rng, 500, 8000),
            codAmount: ord?.paymentStatus === 'paid' ? 0 : Number(ord?.total || 1200000),
            shippingFee: car.rateCard.baseFee,
            payer: 'shop',
            note: status === 'delivered' ? 'Đã giao thành công.' : 'Đang luân chuyển theo tuyến.',
            trackingLogs: [
              {
                timestamp: daysAgo(Math.min(dateRangeDays, i + 2)),
                status: 'picked',
                rawStatus: 'picked',
                location: 'Kho Tổng TP.HCM',
                description: 'Đơn vị vận chuyển đã lấy hàng tại kho',
                source: 'manual',
              },
              ...(status !== 'picked'
                ? [
                    {
                      timestamp: daysAgo(Math.min(dateRangeDays, i + 1)),
                      status,
                      rawStatus: status,
                      location: 'Bưu cục phát tuyến',
                      description:
                        status === 'delivered'
                          ? 'Người nhận đã ký nhận hàng thành công'
                          : 'Bưu tá đang trên đường giao hàng',
                      source: 'manual',
                    },
                  ]
                : []),
            ],
            createdAt: daysAgo(Math.min(dateRangeDays, i + 2)),
          },
          mode,
          shipDelta,
          { moduleId, industry }
        );
      }
      deltas.push(shipDelta);
    }

    if (moduleId === 'finance') {
      const finDelta = createDelta('finance_transactions');
      const dbOrders = await db
        .collection('orders')
        .find({ paymentStatus: { $in: ['paid', 'partial'] } })
        .sort({ createdAt: -1 })
        .limit(Math.max(4, scaleDef.counts.orders))
        .toArray();
      const payMethods = ['bank_transfer', 'card', 'cash'] as const;

      const incomeCount = Math.max(3, Math.min(12, dbOrders.length || Math.ceil(scaleDef.counts.orders * 0.6)));
      for (let i = 0; i < incomeCount; i++) {
        const ord = dbOrders[i];
        const txCode = `PT-${year}-${String(i + 1).padStart(4, '0')}`;
        const amount = Number(ord?.paidAmount || ord?.total || randInt(rng, 15, 95) * 100000);
        const txDate = ord?.createdAt ? new Date(ord.createdAt as Date) : daysAgo(i % dateRangeDays);
        await applySeedRecord(
          db,
          'finance_transactions',
          { txCode },
          {
            txCode,
            type: 'income',
            category: ord?.channel === 'pos' ? 'Doanh thu bán lẻ POS' : 'Doanh thu bán hàng',
            amount,
            paymentMethod: pickOne(rng, payMethods),
            referenceCode: String(ord?.orderCode || `ORD-${year}-${String(i + 1).padStart(4, '0')}`),
            counterparty: String(ord?.customerName || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].name),
            status: 'completed',
            note: `Thu tiền đơn hàng ${ord?.orderCode || `#${i + 1}`}`,
            txDate,
            createdAt: txDate,
          },
          mode,
          finDelta,
          { moduleId, industry }
        );
      }

      const expenseTemplates = [
        { category: 'Thanh toán nhà cung cấp', counterparty: pack.suppliers[0].name, amount: 14500000, ref: `PO-${year}-0001`, note: 'Thanh toán đợt 1 lô hàng nhập kho' },
        { category: 'Chi phí vận chuyển & đóng gói', counterparty: 'Giao Hàng Nhanh (GHN)', amount: 1850000, ref: `SHIP-${year}-W1`, note: 'Đối soát cước vận chuyển tuần' },
        { category: 'Chi phí vận hành & hạ tầng', counterparty: 'Nhà cung cấp Cloud & Hạ tầng', amount: 2400000, ref: `OPS-${year}-M1`, note: 'Chi phí máy chủ, tên miền và bản quyền' },
      ];
      const expenseCount = scale === 'minimal' ? 2 : 3;
      for (let i = 0; i < expenseCount; i++) {
        const exp = expenseTemplates[i];
        const txCode = `PC-${year}-${String(i + 1).padStart(4, '0')}`;
        const txDate = daysAgo(Math.min(dateRangeDays, (i + 1) * 2));
        await applySeedRecord(
          db,
          'finance_transactions',
          { txCode },
          {
            txCode,
            type: 'expense',
            category: exp.category,
            amount: exp.amount,
            paymentMethod: i === 1 ? 'cash' : 'bank_transfer',
            referenceCode: exp.ref,
            counterparty: exp.counterparty,
            status: 'completed',
            note: exp.note,
            txDate,
            createdAt: txDate,
          },
          mode,
          finDelta,
          { moduleId, industry }
        );
      }
      deltas.push(finDelta);
    }

    if (moduleId === 'hr_payroll') {
      const staffDelta = createDelta('staff');
      const staffSeed = [
        { staffCode: 'NV-001', fullName: 'Trần Quốc Bảo', department: 'Vận hành & Kho', position: 'Trưởng kho tổng', phone: '0909 111 222', email: 'bao.tran@tm-admin.local', baseSalary: 16500000, allowance: 1800000, workDays: 26, joinedAt: '2024-03-01' },
        { staffCode: 'NV-002', fullName: 'Nguyễn Ngọc Linh', department: 'Kinh doanh', position: 'Chuyên viên tư vấn B2B', phone: '0914 222 333', email: 'linh.nguyen@tm-admin.local', baseSalary: 14000000, allowance: 1500000, workDays: 25, joinedAt: '2024-07-15' },
        { staffCode: 'NV-003', fullName: 'Phạm Hoàng Minh', department: 'Bán lẻ POS', position: 'Thu ngân & Bán hàng', phone: '0932 444 555', email: 'minh.pham@tm-admin.local', baseSalary: 10500000, allowance: 1000000, workDays: 26, joinedAt: '2025-01-10' },
        { staffCode: 'NV-004', fullName: 'Đặng Thị Phương Thảo', department: 'Tài chính - Kế toán', position: 'Kế toán tổng hợp', phone: '0978 666 777', email: 'thao.dang@tm-admin.local', baseSalary: 17000000, allowance: 1500000, workDays: 26, joinedAt: '2023-11-01' },
      ];
      for (const st of staffSeed) {
        await applySeedRecord(
          db,
          'staff',
          { staffCode: st.staffCode },
          {
            ...st,
            workStatus: 'official',
            allowances: [{ title: 'Phụ cấp ăn trưa & trách nhiệm', amount: st.allowance }],
            status: 'active',
            note: '',
          },
          mode,
          staffDelta,
          { moduleId, industry }
        );
      }
      deltas.push(staffDelta);

      const dbStaff = await db.collection('staff').find({}).toArray();
      const whMain = await db.collection('warehouses').findOne({ isDefault: true });
      const todayStr = ymd(now);
      const currentMonth = now.getMonth() + 1;

      const attDelta = createDelta('attendances');
      const payDelta = createDelta('payrolls');

      for (const st of staffSeed.slice(0, scale === 'minimal' ? 2 : 4)) {
        const dbDoc = dbStaff.find((d) => d.staffCode === st.staffCode);
        const staffId = dbDoc?._id ? String(dbDoc._id) : st.staffCode;

        await applySeedRecord(
          db,
          'attendances',
          { staffCode: st.staffCode, date: todayStr },
          {
            staffId,
            staffCode: st.staffCode,
            staffName: st.fullName,
            department: st.department,
            warehouseId: whMain?._id ? String(whMain._id) : '',
            warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
            date: todayStr,
            shift: 'full',
            checkIn: '08:28',
            checkOut: '17:32',
            status: 'present',
            workUnits: 1,
            note: '',
          },
          mode,
          attDelta,
          { moduleId, industry }
        );

        const bonus = st.staffCode === 'NV-002' ? 1200000 : 500000;
        const netSalary = Math.round((st.baseSalary * st.workDays) / 26) + st.allowance + bonus;
        const payCode = `PAY-${year}${String(currentMonth).padStart(2, '0')}-${st.staffCode.replace('-', '')}`;

        await applySeedRecord(
          db,
          'payrolls',
          { code: payCode },
          {
            code: payCode,
            staffId,
            staffCode: st.staffCode,
            staffName: st.fullName,
            department: st.department,
            position: st.position,
            month: currentMonth,
            year,
            baseSalary: st.baseSalary,
            standardWorkDays: 26,
            actualWorkDays: st.workDays,
            allowancesTotal: st.allowance,
            bonus,
            deduction: 0,
            netSalary,
            status: 'draft',
            paidAt: null,
            financeTxId: '',
            financeTxCode: '',
            note: 'Bảng lương tạm tính tháng hiện tại.',
          },
          mode,
          payDelta,
          { moduleId, industry }
        );
      }
      deltas.push(attDelta, payDelta);
    }

    if (moduleId === 'cms_content') {
      const postDelta = createDelta('posts');
      for (let i = 0; i < scaleDef.counts.posts; i++) {
        const tpl = pack.posts[i % pack.posts.length];
        const part = Math.floor(i / pack.posts.length);
        const suffix = part > 0 ? ` (Phần ${part + 1})` : '';
        const slugSuffix = part > 0 ? `-phan-${part + 1}` : '';
        const slug = { vi: `${tpl.slugVi}${slugSuffix}`, en: `${tpl.slugEn}${slugSuffix}` };
        await applySeedRecord(
          db,
          'posts',
          { 'slug.vi': slug.vi },
          {
            title: { vi: `${tpl.titleVi}${suffix}`, en: `${tpl.titleEn}${part > 0 ? ` (Part ${part + 1})` : ''}` },
            slug,
            slugIndex: buildSlugIndex(slug),
            excerpt: { vi: tpl.excerptVi, en: tpl.excerptEn },
            body: { vi: tpl.bodyVi, en: tpl.bodyEn },
            category: tpl.category,
            format: 'standard',
            tags: tpl.tags,
            status: 'published',
            editorPreference: 'tiptap',
            views: randInt(rng, 120, 680),
            author: actorName || 'Quản trị hệ thống',
            gallery: [],
            media: [],
            thumbnail: '',
            linkUrl: '',
            createdAt: daysAgo(Math.min(dateRangeDays, i * 2)),
          },
          mode,
          postDelta,
          { moduleId, industry }
        );
      }
      deltas.push(postDelta);

      const pageDelta = createDelta('static_pages');
      const staticPages = [
        {
          title: { vi: `Giới thiệu về ${brandName}`, en: `About ${brandName}` },
          slug: { vi: 'gioi-thieu', en: 'about-us' },
          body: {
            vi: `<p>${brandName} (${pack.legalName}) vận hành chuỗi phân phối và thương mại đa kênh chuyên nghiệp.</p>`,
            en: `<p>${brandName} delivers omnichannel commerce and enterprise-grade fulfillment.</p>`,
          },
          seoTitle: { vi: `Giới thiệu — ${brandName}`, en: `About Us — ${brandName}` },
          seoDescription: { vi: `Thông tin doanh nghiệp và hệ thống phân phối ${brandName}.`, en: `Company profile and showrooms for ${brandName}.` },
          template: 'standard',
        },
        {
          title: { vi: 'Chính sách bảo hành & Đổi trả', en: 'Warranty & Returns Policy' },
          slug: { vi: 'chinh-sach-bao-hanh', en: 'warranty-and-returns' },
          body: {
            vi: '<p>Hỗ trợ đổi mới trong 15 ngày nếu phát sinh lỗi từ nhà sản xuất và bảo hành chính hãng minh bạch.</p>',
            en: '<p>15-day replacement for manufacturing defects with transparent official warranty service.</p>',
          },
          seoTitle: { vi: `Chính sách bảo hành — ${brandName}`, en: `Warranty Policy — ${brandName}` },
          seoDescription: { vi: 'Quy định bảo hành và đổi trả sản phẩm.', en: 'Warranty coverage and return process.' },
          template: 'policy',
        },
        {
          title: { vi: 'Liên hệ & Hệ thống cửa hàng', en: 'Contact & Showrooms' },
          slug: { vi: 'lien-he', en: 'contact' },
          body: {
            vi: `<p>Hotline: ${pack.hotline} — Địa chỉ: ${pack.address}.</p>`,
            en: `<p>Hotline: ${pack.hotline} — Address: ${pack.address}.</p>`,
          },
          seoTitle: { vi: `Liên hệ — ${brandName}`, en: `Contact — ${brandName}` },
          seoDescription: { vi: 'Địa chỉ showroom và kênh hỗ trợ khách hàng.', en: 'Showroom addresses and support channels.' },
          template: 'contact',
        },
      ];
      for (const pg of staticPages) {
        await applySeedRecord(
          db,
          'static_pages',
          { 'slug.vi': pg.slug.vi },
          {
            ...pg,
            slugIndex: buildSlugIndex(pg.slug),
            status: 'published',
            editorPreference: 'tiptap',
            showInSitemap: true,
            author: actorName || 'Quản trị hệ thống',
          },
          mode,
          pageDelta,
          { moduleId, industry }
        );
      }
      deltas.push(pageDelta);

      const menuDelta = createDelta('menu_items');
      const menus = [
        { location: 'header', label: { vi: 'Trang chủ', en: 'Home' }, href: { vi: '/', en: '/en' }, linkType: 'internal', sortOrder: 1 },
        { location: 'header', label: { vi: 'Sản phẩm', en: 'Products' }, href: { vi: '/san-pham', en: '/en/products' }, linkType: 'category', sortOrder: 2 },
        { location: 'header', label: { vi: 'Tin tức', en: 'Blog' }, href: { vi: '/tin-tuc', en: '/en/blog' }, linkType: 'internal', sortOrder: 3 },
        { location: 'header', label: { vi: 'Liên hệ', en: 'Contact' }, href: { vi: '/lien-he', en: '/en/contact' }, linkType: 'internal', sortOrder: 4 },
        { location: 'footer', label: { vi: 'Giới thiệu', en: 'About Us' }, href: { vi: '/gioi-thieu', en: '/en/about-us' }, linkType: 'internal', sortOrder: 1 },
        { location: 'footer', label: { vi: 'Chính sách bảo hành', en: 'Warranty Policy' }, href: { vi: '/chinh-sach-bao-hanh', en: '/en/warranty-and-returns' }, linkType: 'internal', sortOrder: 2 },
      ];
      for (const m of menus) {
        await applySeedRecord(
          db,
          'menu_items',
          { location: m.location, 'href.vi': m.href.vi },
          { ...m, openInNewTab: false, active: true, parentId: null },
          mode,
          menuDelta,
          { moduleId, industry }
        );
      }
      deltas.push(menuDelta);

      const notifDelta = createDelta('notifications');
      const notifications = [
        {
          title: `Cảnh báo tồn kho thấp tại ${brandName}`,
          message: `Sản phẩm ${pack.products[2]?.vi || 'chủ lực'} chỉ còn 6 đơn vị (ngưỡng cảnh báo: 10).`,
          category: 'inventory',
          severity: 'warning',
          read: false,
          actor: 'Hệ thống',
        },
        {
          title: `Hết hàng: ${pack.products[pack.products.length - 1]?.vi || 'SKU cuối danh mục'}`,
          message: 'Một sản phẩm trong danh mục mẫu đang có tồn kho bằng 0 và đã chuyển sang trạng thái hết hàng.',
          category: 'inventory',
          severity: 'warning',
          read: false,
          actor: 'Hệ thống',
        },
        {
          title: `Bộ dữ liệu ngành ${industry} đã sẵn sàng`,
          message: `Seed Studio đã chuẩn bị dữ liệu mẫu (${scale}) cho ${brandName}.`,
          category: 'system',
          severity: 'success',
          read: false,
          actor: actorName || 'Seed Studio',
        },
      ];
      for (const n of notifications) {
        await applySeedRecord(db, 'notifications', { title: n.title }, n, mode, notifDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(notifDelta);
    }

    results.push({
      moduleId,
      collections: deltas,
      inserted: deltas.reduce((s, d) => s + d.inserted, 0),
      updated: deltas.reduce((s, d) => s + d.updated, 0),
      skipped: deltas.reduce((s, d) => s + d.skipped, 0),
      durationMs: Date.now() - modStart,
    });
  }

  const totals = {
    inserted: results.reduce((s, r) => s + r.inserted, 0),
    updated: results.reduce((s, r) => s + r.updated, 0),
    skipped: results.reduce((s, r) => s + r.skipped, 0),
  };

  if (!dryRun && (totals.inserted > 0 || totals.updated > 0)) {
    try {
      await db.collection('audit_logs').insertOne({
        actor: actorName || 'Admin',
        module: 'settings',
        action: 'seed_studio_run',
        targetCode: `SEED-${industry.toUpperCase()}-${scale.toUpperCase()}`,
        summary: `Seed Studio (${mode}): +${totals.inserted} inserted, ~${totals.updated} updated, =${totals.skipped} skipped (${resolvedModules.length} modules)`,
        severity: 'info',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    ok: true,
    dryRun,
    mode,
    industry,
    scale,
    seedNumber,
    dateRangeDays,
    resolvedModules,
    results,
    totals,
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
}

export async function purgeSeededData(
  conn: Connection,
  opts: { dryRun: boolean; modules?: SeedModuleId[] },
  actorName: string
): Promise<SeedPurgeReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const allowedModules = SEED_MODULES.filter((m) => {
    if (m.protectedFromPurge) return false;
    if (opts.modules && opts.modules.length > 0) {
      return opts.modules.includes(m.id);
    }
    return true;
  });

  const targetCollections = new Set<string>();
  for (const mod of allowedModules) {
    for (const colName of mod.collections) {
      if (!NEVER_PURGE_COLLECTIONS.has(colName)) {
        targetCollections.add(colName);
      }
    }
  }

  const deletedByCollection: Array<{ collection: string; deleted: number }> = [];
  let totalDeleted = 0;

  for (const colName of targetCollections) {
    const col = db.collection(colName);
    const filter = { _seedTag: SEED_TAG };
    if (opts.dryRun) {
      const count = await col.countDocuments(filter);
      if (count > 0) {
        deletedByCollection.push({ collection: colName, deleted: count });
        totalDeleted += count;
      }
    } else {
      const res = await col.deleteMany(filter);
      if (res.deletedCount > 0) {
        deletedByCollection.push({ collection: colName, deleted: res.deletedCount });
        totalDeleted += res.deletedCount;
      }
    }
  }

  if (!opts.dryRun && totalDeleted > 0) {
    try {
      await db.collection('audit_logs').insertOne({
        actor: actorName || 'Admin',
        module: 'settings',
        action: 'seed_studio_purge',
        targetCode: 'SEED-PURGE',
        summary: `Purged ${totalDeleted} tagged sample records across ${deletedByCollection.length} collections (core & real data untouched)`,
        severity: 'warning',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    ok: true,
    dryRun: opts.dryRun,
    deletedByCollection,
    totalDeleted,
    executedAt: new Date().toISOString(),
  };
}
