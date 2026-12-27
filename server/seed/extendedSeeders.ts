import 'server-only';
import { randomBytes } from 'node:crypto';
import type { Connection } from 'mongoose';
import {
  SEED_TAG,
  type GeneratedDemoAccountInfo,
  type SeedCollectionDelta,
  type SeedExecutionMode,
  type SeedModuleId,
  type SeedScaleDefinition,
} from '@/lib/seedCatalog';
import { hashPassword } from '@/server/auth/password';
import type { AccountRole } from '@/server/policies/permissions';
import type { SeedIndustryPack } from './industryData';
import {
  CURATED_DEMO_IMAGES,
  SEED_ATTRIBUTES,
  SEED_OPTIONS,
  SHOWCASE_REDIRECTS,
  SHOWCASE_STATIC_PAGES,
  buildValidEan13,
} from './showcaseData';

export type RawDb = NonNullable<Connection['db']>;

export type ApplySeedFn = (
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
) => Promise<void>;

function makeDelta(collection: string): SeedCollectionDelta {
  return {
    collection,
    inserted: 0,
    updated: 0,
    skipped: 0,
    totalProcessed: 0,
  };
}

function buildSlugIndex(slugMap: Record<string, string>) {
  return Object.entries(slugMap)
    .filter(([locale, value]) => Boolean(locale) && Boolean(value))
    .map(([locale, value]) => ({ locale, value: String(value).trim().toLowerCase() }));
}

function ymd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysOffset(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function normalizeKeyword(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function tokenizeKeyword(input: string): string[] {
  return normalizeKeyword(input)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

const DEMO_IMAGE_BY_KEY = new Map(CURATED_DEMO_IMAGES.map((img) => [img.key, img]));

export function resolveDemoImageByKey(key?: string): string | null {
  if (!key) return null;
  return DEMO_IMAGE_BY_KEY.get(key.trim())?.url ?? null;
}

export function resolveDemoImagesByKeys(primaryKey?: string, extraKeys?: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawKey of [primaryKey, ...(extraKeys ?? [])]) {
    const url = resolveDemoImageByKey(rawKey);
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

function matchesTokenOrPhrase(normalizedText: string, tokens: Set<string>, candidate: string): boolean {
  const normCandidate = normalizeKeyword(candidate);
  if (!normCandidate) return false;
  if (normCandidate.includes('-')) {
    return normalizedText.includes(normCandidate);
  }
  return tokens.has(normCandidate);
}

export function pickDemoAvatar(index: number): string {
  const avatars = CURATED_DEMO_IMAGES.filter((img) => img.tags.includes('avatar'));
  if (avatars.length === 0) return CURATED_DEMO_IMAGES[0].url;
  return avatars[Math.abs(index) % avatars.length].url;
}

export function pickDemoImageForKeyword(
  keyword: string,
  fallbackIndex: number,
  folder?: 'products' | 'posts' | 'banners' | 'general'
): string {
  const lower = normalizeKeyword(keyword);
  const tokens = new Set(tokenizeKeyword(keyword));
  const pool = folder
    ? CURATED_DEMO_IMAGES.filter((img) => img.folder === folder)
    : CURATED_DEMO_IMAGES.filter((img) => !img.tags.includes('avatar'));
  const searchPool = pool.length > 0 ? pool : CURATED_DEMO_IMAGES;

  const exact = searchPool.find((img) => matchesTokenOrPhrase(lower, tokens, img.key));
  if (exact) return exact.url;

  const byTag = searchPool.find((img) =>
    img.tags.some((tag) => matchesTokenOrPhrase(lower, tokens, tag))
  );
  if (byTag) return byTag.url;

  return searchPool[Math.abs(fallbackIndex) % searchPool.length].url;
}

export function pickDemoImagesForKeyword(
  keyword: string,
  count: number,
  fallbackIndex: number,
  folder: 'products' | 'posts' = 'products'
): string[] {
  const targetCount = Math.max(1, Math.min(4, count));
  const lower = normalizeKeyword(keyword);
  const tokens = new Set(tokenizeKeyword(keyword));
  const pool = CURATED_DEMO_IMAGES.filter((img) => img.folder === folder);
  if (pool.length === 0) return [];

  const scored = pool.map((img, idx) => {
    let score = 0;
    if (matchesTokenOrPhrase(lower, tokens, img.key)) score += 4;
    for (const tag of img.tags) {
      if (matchesTokenOrPhrase(lower, tokens, tag)) score += 2;
    }
    return { img, score, idx };
  });
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      ((a.idx + fallbackIndex) % pool.length) - ((b.idx + fallbackIndex) % pool.length)
  );

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of scored) {
    if (item.score <= 0) break;
    if (!seen.has(item.img.url)) {
      seen.add(item.img.url);
      out.push(item.img.url);
    }
    if (out.length >= targetCount) return out;
  }

  // Strictly avoid padding with unrelated stock photos when no additional matches exist.
  if (out.length === 0) {
    return [pool[Math.abs(fallbackIndex) % pool.length].url];
  }
  return out;
}

function estimateShippingByCategory(categorySlugVi: string) {
  const norm = normalizeKeyword(categorySlugVi);
  if (norm.includes('ghe') || norm.includes('ban-lam-viec') || norm.includes('noi-that')) {
    return { weight: 14500, length: 78, width: 62, height: 34 };
  }
  if (norm.includes('man-hinh') || norm.includes('gia-dung')) {
    return { weight: 5200, length: 68, width: 46, height: 18 };
  }
  if (norm.includes('cam-trai') || norm.includes('balo') || norm.includes('o-to')) {
    return { weight: 2100, length: 48, width: 34, height: 20 };
  }
  if (norm.includes('thoi-trang') || norm.includes('ao-') || norm.includes('quan-') || norm.includes('vay-')) {
    return { weight: 450, length: 32, width: 24, height: 5 };
  }
  if (norm.includes('ca-phe') || norm.includes('tra') || norm.includes('thuc-pham')) {
    return { weight: 550, length: 22, width: 14, height: 9 };
  }
  if (norm.includes('cham-soc-da') || norm.includes('serum') || norm.includes('sac-dep')) {
    return { weight: 320, length: 18, width: 12, height: 8 };
  }
  return { weight: 850, length: 26, width: 19, height: 10 };
}

export function buildRichProductMeta(params: {
  sku: string;
  nameVi?: string;
  nameEn?: string;
  basePrice: number;
  baseCompareAt: number;
  baseCost: number;
  seedNumber: number;
  index: number;
  tags: string[];
  categorySlugVi: string;
  imageKey?: string;
  galleryKeys?: readonly string[];
  stock: number;
  shouldBeVariable: boolean;
}) {
  const {
    sku,
    nameVi,
    nameEn,
    basePrice,
    baseCompareAt,
    baseCost,
    seedNumber,
    index,
    tags,
    categorySlugVi,
    imageKey,
    galleryKeys,
    stock,
    shouldBeVariable,
  } = params;
  const explicitGallery = resolveDemoImagesByKeys(imageKey, galleryKeys);
  const gallery =
    explicitGallery.length > 0
      ? explicitGallery
      : pickDemoImagesForKeyword(
          `${tags.join(' ')} ${categorySlugVi} ${nameVi ?? ''} ${nameEn ?? ''}`,
          3,
          index,
          'products'
        );
  const thumbnail = gallery[0] ?? pickDemoImageForKeyword(categorySlugVi, index, 'products');
  const barcode = buildValidEan13(seedNumber, index + 1, 0);
  const hasImei = tags.includes('imei') || (categorySlugVi.includes('dien-tu') && index % 4 === 0);
  const shipping = estimateShippingByCategory(categorySlugVi);
  const seoLabelVi = (nameVi || sku).trim();
  const seoLabelEn = (nameEn || sku).trim();
  const seo = {
    metaTitle: {
      vi: `${seoLabelVi} — Chính hãng | TM Admin`,
      en: `${seoLabelEn} — Official | TM Admin`,
    },
    metaDescription: {
      vi: `Đặt mua ${seoLabelVi} chính hãng, hỗ trợ bảo hành minh bạch và giao hàng toàn quốc.`,
      en: `Shop ${seoLabelEn} with official warranty coverage and fast nationwide delivery.`,
    },
    keywords: Array.from(new Set([...tags, categorySlugVi, sku.toLowerCase()])).slice(0, 8),
  };

  const prices = [
    { k: 'retail', v: basePrice },
    { k: 'wholesale', v: Math.round((basePrice * 0.9) / 10000) * 10000 },
    { k: 'agency', v: Math.round((basePrice * 0.8) / 10000) * 10000 },
  ];

  const attributes = [
    {
      k: 'material',
      v: categorySlugVi.includes('thoi-trang')
        ? 'Cotton'
        : categorySlugVi.includes('nha-cua') || categorySlugVi.includes('ban-lam-viec')
          ? 'Gỗ tự nhiên'
          : categorySlugVi.includes('thuc-pham') || categorySlugVi.includes('ca-phe')
            ? 'Hữu cơ'
            : 'Nhôm CNC',
      g: 'general',
    },
    { k: 'warranty', v: hasImei ? '12 tháng (IMEI)' : '6 tháng', g: 'policy' },
    {
      k: 'origin',
      v: categorySlugVi.includes('ca-phe') || categorySlugVi.includes('tra') ? 'Việt Nam' : 'Chính hãng',
      g: 'general',
    },
  ];

  if (!shouldBeVariable) {
    return {
      barcode,
      hasImei,
      manageStock: true,
      productType: 'simple' as const,
      thumbnail,
      gallery,
      shipping,
      seo,
      prices,
      attributes,
      options: [] as Array<{ title: string; code: string; values: string[] }>,
      variants: [] as Array<{
        sku: string;
        barcode: string;
        label: string;
        attributes: Array<{ k: string; v: string }>;
        price: number;
        compareAtPrice: number;
        costPrice: number;
        stock: number;
        thumbnail: string;
      }>,
      computedStock: stock,
    };
  }

  const useSwitch = tags.includes('keyboard');
  const useSize = categorySlugVi.includes('thoi-trang') || categorySlugVi.includes('the-thao');

  const optionCode = useSwitch ? 'switch' : useSize ? 'size' : 'color';
  const optionTitle = useSwitch ? 'Switch bàn phím' : useSize ? 'Kích cỡ' : 'Màu sắc';
  const optionValues = useSwitch
    ? [
        { key: 'red', label: 'Red (Linear)' },
        { key: 'brown', label: 'Brown (Tactile)' },
      ]
    : useSize
      ? [
          { key: 'm', label: 'M' },
          { key: 'l', label: 'L' },
          { key: 'xl', label: 'XL' },
        ]
      : [
          { key: 'black', label: 'Đen' },
          { key: 'silver', label: 'Bạc' },
        ];

  const basePerVariant = stock === 0 ? 0 : Math.max(2, Math.floor(stock / optionValues.length));
  const variants = optionValues.map((opt, vi) => {
    const varStock =
      stock === 0
        ? 0
        : vi === optionValues.length - 1
          ? Math.max(0, stock - basePerVariant * (optionValues.length - 1))
          : basePerVariant;
    const varPrice = basePrice + (vi > 0 ? vi * 50000 : 0);
    return {
      sku: `${sku}-${opt.key.toUpperCase()}`,
      barcode: buildValidEan13(seedNumber, index + 1, vi + 1),
      label: opt.label,
      attributes: [{ k: optionCode, v: opt.key }],
      price: varPrice,
      compareAtPrice: baseCompareAt + (vi > 0 ? vi * 50000 : 0),
      costPrice: baseCost,
      stock: varStock,
      thumbnail: gallery.length > 0 ? gallery[vi % gallery.length] : thumbnail,
    };
  });

  const computedStock = variants.reduce((sum, v) => sum + v.stock, 0);

  return {
    barcode,
    hasImei,
    manageStock: true,
    productType: 'variable' as const,
    thumbnail,
    gallery,
    shipping,
    seo,
    prices,
    attributes,
    options: [
      {
        title: optionTitle,
        code: optionCode,
        values: optionValues.map((o) => o.key),
      },
    ],
    variants,
    computedStock,
  };
}

export async function seedCatalogTaxonomy(
  db: RawDb,
  mode: SeedExecutionMode,
  industry: string,
  applySeedRecord: ApplySeedFn
): Promise<SeedCollectionDelta[]> {
  const attrDelta = makeDelta('attributes');
  for (const attr of SEED_ATTRIBUTES) {
    await applySeedRecord(
      db,
      'attributes',
      { slug: attr.slug, type: attr.type },
      {
        ...attr,
        isDeleted: false,
        deletedAt: null,
        deletedBy: '',
      },
      mode,
      attrDelta,
      { moduleId: 'catalog_taxonomy', industry }
    );
  }

  const optDelta = makeDelta('options');
  const nowMs = Date.now();
  for (const opt of SEED_OPTIONS) {
    await applySeedRecord(
      db,
      'options',
      { code: opt.code },
      {
        ...opt,
        isDeleted: false,
        deletedAt: null,
        createdAt: nowMs,
        updatedAt: nowMs,
      },
      mode,
      optDelta,
      { moduleId: 'catalog_taxonomy', industry }
    );
  }

  return [attrDelta, optDelta];
}

export async function seedWarehouseStocks(
  db: RawDb,
  mode: SeedExecutionMode,
  industry: string,
  applySeedRecord: ApplySeedFn
): Promise<SeedCollectionDelta> {
  const wsDelta = makeDelta('warehouse_stocks');
  const [dbWarehouses, dbProducts] = await Promise.all([
    db.collection('warehouses').find({}).project({ _id: 1, code: 1, name: 1 }).toArray(),
    db
      .collection('products')
      .find({})
      .project({ _id: 1, sku: 1, stock: 1, lowStockThreshold: 1, 'variants.sku': 1, 'variants.stock': 1 })
      .limit(100)
      .toArray(),
  ]);

  if (dbWarehouses.length === 0 || dbProducts.length === 0) {
    return wsDelta;
  }

  const weights = [0.55, 0.3, 0.15];
  for (const prod of dbProducts) {
    const productId = prod._id ? String(prod._id) : String(prod.sku);
    const totalStock = Math.max(0, Number(prod.stock ?? 0));
    const lowStockThreshold = Math.max(2, Number(prod.lowStockThreshold ?? 10));
    const variants = Array.isArray(prod.variants)
      ? (prod.variants as Array<{ sku?: string; stock?: number }>)
      : [];

    const targets =
      variants.length > 0
        ? variants.map((v) => ({
            variantSku: String(v.sku ?? '').toUpperCase(),
            sku: String(v.sku ?? prod.sku ?? '').toUpperCase(),
            qty: Math.max(0, Number(v.stock ?? 0)),
          }))
        : [
            {
              variantSku: '',
              sku: String(prod.sku ?? '').toUpperCase(),
              qty: totalStock,
            },
          ];

    for (const target of targets) {
      let remaining = target.qty;
      for (let wi = 0; wi < dbWarehouses.length; wi++) {
        const wh = dbWarehouses[wi];
        const warehouseId = wh._id ? String(wh._id) : String(wh.code);
        const onHand =
          wi === dbWarehouses.length - 1
            ? remaining
            : Math.max(0, Math.round(target.qty * (weights[wi] ?? 0.2)));
        remaining = Math.max(0, remaining - onHand);
        const reserved = onHand > 5 ? Math.min(2, Math.floor(onHand * 0.1)) : 0;

        await applySeedRecord(
          db,
          'warehouse_stocks',
          { productId, variantSku: target.variantSku, warehouseId },
          {
            productId,
            variantSku: target.variantSku,
            sku: target.sku,
            warehouseId,
            warehouseName: String(wh.name ?? wh.code ?? ''),
            onHand,
            reserved,
            lowStockThreshold: Math.max(2, Math.ceil(lowStockThreshold / dbWarehouses.length)),
          },
          mode,
          wsDelta,
          { moduleId: 'inventory_purchasing', industry }
        );
      }
    }
  }

  return wsDelta;
}

export async function seedDeliveryDispatch(
  db: RawDb,
  mode: SeedExecutionMode,
  industry: string,
  year: number,
  scaleDef: SeedScaleDefinition,
  applySeedRecord: ApplySeedFn,
  flushCollections?: (...names: string[]) => Promise<void>
): Promise<SeedCollectionDelta[]> {
  const tripDelta = makeDelta('delivery_trips');
  const dispDelta = makeDelta('delivery_dispatches');

  const [dbStaff, dbOrders] = await Promise.all([
    db
      .collection('staff')
      .find({})
      .project({ _id: 1, fullName: 1, phone: 1, department: 1, position: 1 })
      .toArray(),
    db
      .collection('orders')
      .find({})
      .project({ _id: 1, orderCode: 1, customerName: 1, customerPhone: 1, items: 1 })
      .sort({ createdAt: -1 })
      .limit(40)
      .toArray(),
  ]);

  const drivers = dbStaff.filter(
    (s) =>
      String(s.department ?? '').toLowerCase().includes('giao') ||
      String(s.position ?? '').toLowerCase().includes('tài xế')
  );
  const driverPool = drivers.length > 0 ? drivers : dbStaff;
  const slots = ['morning', 'afternoon', 'evening', 'all_day'] as const;
  const areas = ['TP.HCM — Quận 1/3/10', 'TP. Thủ Đức', 'Hà Nội — Cầu Giấy', 'Đà Nẵng — Hải Châu'];
  const tripStatuses = ['completed', 'in_progress', 'dispatched', 'planned'] as const;

  const tripRefs: Array<{ id: string; code: string; scheduledDate: string; area: string; driverName: string; driverPhone: string; driverStaffId: string; vehicleLabel: string }> = [];

  for (let i = 0; i < scaleDef.counts.deliveryTrips; i++) {
    const tripCode = `TRIP-${year}-${String(i + 1).padStart(3, '0')}`;
    const drv = driverPool[i % Math.max(1, driverPool.length)];
    const installer = dbStaff[(i + 2) % Math.max(1, dbStaff.length)];
    const scheduledDate = ymd(daysOffset(i - 2));
    const area = areas[i % areas.length];
    const driverName = String(drv?.fullName ?? 'Bùi Quang Huy');
    const driverPhone = String(drv?.phone ?? '0977 888 999');
    const driverStaffId = drv?._id ? String(drv._id) : '';
    const vehicleLabel = i % 2 === 0 ? 'Xe tải 1.5T — 51C-882.19' : 'Xe van 750kg — 51D-331.45';

    await applySeedRecord(
      db,
      'delivery_trips',
      { tripCode },
      {
        tripCode,
        title: `Tuyến giao & lắp đặt ${area} #${i + 1}`,
        scheduledDate,
        timeSlot: slots[i % slots.length],
        area,
        driverStaffId,
        driverName,
        driverPhone,
        installerStaffIds: installer?._id ? [String(installer._id)] : [],
        installerNames: installer?.fullName ? [String(installer.fullName)] : ['Phan Tuấn Kiệt'],
        vehicleLabel,
        status: tripStatuses[i % tripStatuses.length],
        note: 'Chuyến giao hàng mẫu được điều phối từ Seed Studio.',
      },
      mode,
      tripDelta,
      { moduleId: 'delivery_dispatch', industry }
    );

    tripRefs.push({ id: '', code: tripCode, scheduledDate, area, driverName, driverPhone, driverStaffId, vehicleLabel });
  }

  if (mode !== 'dry_run') {
    await flushCollections?.('delivery_trips');
  }
  const dbTrips = await db
    .collection('delivery_trips')
    .find({})
    .project({ _id: 1, tripCode: 1 })
    .toArray();
  for (const ref of tripRefs) {
    const found = dbTrips.find((t) => t.tripCode === ref.code);
    if (found?._id) ref.id = String(found._id);
  }

  const dispatchStatuses = ['delivered', 'in_transit', 'scheduled', 'accepted'] as const;
  for (let i = 0; i < scaleDef.counts.deliveryDispatches; i++) {
    const dispatchCode = `DSP-${year}-${String(i + 1).padStart(4, '0')}`;
    const trip = tripRefs[i % Math.max(1, tripRefs.length)];
    const ord = dbOrders[i % Math.max(1, dbOrders.length)];
    const status = dispatchStatuses[i % dispatchStatuses.length];
    const orderItems = Array.isArray(ord?.items)
      ? (ord.items as Array<{ productId?: string; sku?: string; productName?: string; quantity?: number }>)
      : [];
    const items =
      orderItems.length > 0
        ? orderItems.map((it) => ({
            productId: String(it.productId ?? ''),
            sku: String(it.sku ?? 'SKU-DEMO').toUpperCase(),
            productName: String(it.productName ?? 'Sản phẩm mẫu'),
            spec: 'Tiêu chuẩn',
            uom: 'Bộ',
            quantity: Math.max(1, Number(it.quantity ?? 1)),
            deliveredQuantity: status === 'delivered' || status === 'accepted' ? Math.max(1, Number(it.quantity ?? 1)) : 0,
          }))
        : [
            {
              productId: '',
              sku: 'SKU-DEMO',
              productName: 'Gói thiết bị dự án mẫu',
              spec: 'Tiêu chuẩn',
              uom: 'Bộ',
              quantity: 2,
              deliveredQuantity: status === 'delivered' ? 2 : 0,
            },
          ];

    await applySeedRecord(
      db,
      'delivery_dispatches',
      { dispatchCode },
      {
        dispatchCode,
        orderId: ord?._id ? String(ord._id) : '',
        orderCode: String(ord?.orderCode ?? `ORD-${year}-0001`),
        packageCode: `PKG-${String((i % 4) + 1).padStart(2, '0')}`,
        investorName: String(ord?.customerName ?? 'Khách hàng dự án Demo'),
        tripId: trip?.id ?? '',
        tripCode: trip?.code ?? '',
        stopOrder: (i % 4) + 1,
        area: trip?.area ?? areas[0],
        destinationName: String(ord?.customerName ?? `Điểm giao #${i + 1}`),
        deliveryAddress: 'Khu văn phòng & dự án khách hàng (mẫu)',
        recipientName: String(ord?.customerName ?? 'Người nhận mẫu'),
        recipientPhone: String(ord?.customerPhone ?? '0900 000 111'),
        installationNote: 'Kiểm tra phụ kiện và chụp ảnh biên bản nghiệm thu.',
        items,
        scheduledDate: trip?.scheduledDate ?? ymd(new Date()),
        timeSlot: slots[i % slots.length],
        deliveredAt: status === 'delivered' || status === 'accepted' ? new Date() : null,
        driverStaffId: trip?.driverStaffId ?? '',
        driverName: trip?.driverName ?? 'Bùi Quang Huy',
        driverPhone: trip?.driverPhone ?? '0977 888 999',
        installerNames: ['Phan Tuấn Kiệt'],
        vehicleLabel: trip?.vehicleLabel ?? 'Xe tải 1.5T',
        status,
        proofImages:
          status === 'delivered' || status === 'accepted'
            ? [resolveDemoImageByKey('post-warehouse') ?? CURATED_DEMO_IMAGES[0].url]
            : [],
        note: 'Phiếu điều phối giao hàng nội bộ tạo từ Seed Studio.',
        activityLogs: [
          {
            timestamp: daysOffset(-1),
            status: 'scheduled',
            actor: 'Hệ thống',
            location: 'Kho Tổng TP.HCM',
            description: `Đã gán vào chuyến ${trip?.code ?? ''}`,
          },
          {
            timestamp: new Date(),
            status,
            actor: trip?.driverName ?? 'Tài xế',
            location: trip?.area ?? 'TP.HCM',
            description:
              status === 'delivered'
                ? 'Đã bàn giao hàng và hoàn tất nghiệm thu.'
                : 'Đang cập nhật tiến độ giao vận.',
          },
        ],
        isDeleted: false,
        deletedAt: null,
        deletedBy: '',
      },
      mode,
      dispDelta,
      { moduleId: 'delivery_dispatch', industry }
    );
  }

  return [tripDelta, dispDelta];
}

export async function seedShowcasePagesAndMenus(
  db: RawDb,
  mode: SeedExecutionMode,
  industry: string,
  brandName: string,
  pack: SeedIndustryPack,
  scaleDef: SeedScaleDefinition,
  actorName: string,
  applySeedRecord: ApplySeedFn,
  flushCollections?: (...names: string[]) => Promise<void>
): Promise<{ pageDelta: SeedCollectionDelta; menuDelta: SeedCollectionDelta }> {
  const pageDelta = makeDelta('static_pages');
  const allPages = SHOWCASE_STATIC_PAGES(brandName, pack.hotline, pack.address, pack.legalName);
  const pagesToSeed = allPages.slice(0, Math.min(allPages.length, scaleDef.counts.staticPages));

  for (const pg of pagesToSeed) {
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
        isDeleted: false,
        deletedAt: null,
        deletedBy: '',
      },
      mode,
      pageDelta,
      { moduleId: 'cms_content', industry }
    );
  }

  const menuDelta = makeDelta('menu_items');
  const productCats = pack.categories.filter((c) => c.type === 'product');
  const postCats = pack.categories.filter((c) => c.type === 'post');

  const menuBlueprint: Array<{
    menu: string;
    location: 'header' | 'footer' | 'quick';
    items: Array<{
      labelVi: string;
      labelEn: string;
      hrefVi: string;
      hrefEn: string;
      linkType: 'internal' | 'category' | 'external';
      children?: Array<{ labelVi: string; labelEn: string; hrefVi: string; hrefEn: string; linkType: 'internal' | 'category' }>;
    }>;
  }> = [
    {
      menu: 'header-menu',
      location: 'header',
      items: [
        { labelVi: 'Trang chủ', labelEn: 'Home', hrefVi: '/', hrefEn: '/en', linkType: 'internal' },
        {
          labelVi: 'Sản phẩm',
          labelEn: 'Products',
          hrefVi: '/san-pham',
          hrefEn: '/en/products',
          linkType: 'category',
          children: productCats.slice(0, 5).map((c) => ({
            labelVi: c.vi,
            labelEn: c.en,
            hrefVi: `/san-pham/${c.slugVi}`,
            hrefEn: `/en/products/${c.slugEn}`,
            linkType: 'category' as const,
          })),
        },
        {
          labelVi: 'Tin tức',
          labelEn: 'Blog',
          hrefVi: '/tin-tuc',
          hrefEn: '/en/blog',
          linkType: 'internal',
          children: postCats.slice(0, 4).map((c) => ({
            labelVi: c.vi,
            labelEn: c.en,
            hrefVi: `/tin-tuc/${c.slugVi}`,
            hrefEn: `/en/blog/${c.slugEn}`,
            linkType: 'category' as const,
          })),
        },
        { labelVi: 'Giới thiệu', labelEn: 'About Us', hrefVi: '/gioi-thieu', hrefEn: '/en/about-us', linkType: 'internal' },
        { labelVi: 'Liên hệ', labelEn: 'Contact', hrefVi: '/lien-he', hrefEn: '/en/contact', linkType: 'internal' },
      ],
    },
    {
      menu: 'footer-products',
      location: 'footer',
      items: productCats.slice(0, 5).map((c) => ({
        labelVi: c.vi,
        labelEn: c.en,
        hrefVi: `/san-pham/${c.slugVi}`,
        hrefEn: `/en/products/${c.slugEn}`,
        linkType: 'category' as const,
      })),
    },
    {
      menu: 'footer-news',
      location: 'footer',
      items: postCats.slice(0, 4).map((c) => ({
        labelVi: c.vi,
        labelEn: c.en,
        hrefVi: `/tin-tuc/${c.slugVi}`,
        hrefEn: `/en/blog/${c.slugEn}`,
        linkType: 'category' as const,
      })),
    },
    {
      menu: 'footer-resources',
      location: 'footer',
      items: allPages.slice(0, 5).map((pg) => ({
        labelVi: pg.title.vi,
        labelEn: pg.title.en,
        hrefVi: `/${pg.slug.vi}`,
        hrefEn: `/en/${pg.slug.en}`,
        linkType: 'internal' as const,
      })),
    },
    {
      menu: 'product-categories',
      location: 'quick',
      items: productCats.map((c) => ({
        labelVi: c.vi,
        labelEn: c.en,
        hrefVi: `/san-pham/${c.slugVi}`,
        hrefEn: `/en/products/${c.slugEn}`,
        linkType: 'category' as const,
      })),
    },
    {
      menu: 'post-categories',
      location: 'quick',
      items: postCats.map((c) => ({
        labelVi: c.vi,
        labelEn: c.en,
        hrefVi: `/tin-tuc/${c.slugVi}`,
        hrefEn: `/en/blog/${c.slugEn}`,
        linkType: 'category' as const,
      })),
    },
    {
      menu: 'customer-sidebar',
      location: 'quick',
      items: [
        { labelVi: 'Đơn hàng của tôi', labelEn: 'My Orders', hrefVi: '/portal/orders', hrefEn: '/en/portal/orders', linkType: 'internal' },
        { labelVi: 'Báo giá & Hóa đơn', labelEn: 'Quotes & Invoices', hrefVi: '/portal/quotes', hrefEn: '/en/portal/quotes', linkType: 'internal' },
        { labelVi: 'Điểm thành viên', labelEn: 'Loyalty Points', hrefVi: '/portal/loyalty', hrefEn: '/en/portal/loyalty', linkType: 'internal' },
      ],
    },
    {
      menu: 'supplier-sidebar',
      location: 'quick',
      items: [
        { labelVi: 'Đơn đặt nhập (PO)', labelEn: 'Purchase Orders', hrefVi: '/supplier/po', hrefEn: '/en/supplier/po', linkType: 'internal' },
        { labelVi: 'Đối chiếu công nợ', labelEn: 'Payables Statement', hrefVi: '/supplier/debt', hrefEn: '/en/supplier/debt', linkType: 'internal' },
      ],
    },
    {
      menu: 'featured-products',
      location: 'quick',
      items: pack.products.slice(0, 6).map((p) => ({
        labelVi: p.vi,
        labelEn: p.en,
        hrefVi: `/san-pham/${p.slugVi}`,
        hrefEn: `/en/products/${p.slugEn}`,
        linkType: 'internal' as const,
      })),
    },
  ];

  const activeGroups = menuBlueprint.slice(0, Math.min(menuBlueprint.length, scaleDef.counts.menuGroups));

  // Pass 1: Enqueue all parent menu items across active groups first so we avoid per-parent DB round-trips.
  const pendingChildren: Array<{
    menu: string;
    location: 'header' | 'footer' | 'quick';
    parentHrefVi: string;
    children: Array<{ labelVi: string; labelEn: string; hrefVi: string; hrefEn: string; linkType: 'internal' | 'category' }>;
  }> = [];

  for (const grp of activeGroups) {
    let sortOrder = 0;
    for (const item of grp.items) {
      sortOrder += 1;
      await applySeedRecord(
        db,
        'menu_items',
        { menu: grp.menu, location: grp.location, 'href.vi': item.hrefVi },
        {
          menu: grp.menu,
          location: grp.location,
          label: { vi: item.labelVi, en: item.labelEn },
          href: { vi: item.hrefVi, en: item.hrefEn },
          linkType: item.linkType,
          parentId: null,
          sortOrder,
          openInNewTab: false,
          active: true,
        },
        mode,
        menuDelta,
        { moduleId: 'cms_content', industry }
      );

      if (item.children && item.children.length > 0) {
        pendingChildren.push({
          menu: grp.menu,
          location: grp.location,
          parentHrefVi: item.hrefVi,
          children: item.children,
        });
      }
    }
  }

  // Pass 2: Flush parents once and resolve all parentIds in a single query before queueing children.
  if (pendingChildren.length > 0) {
    if (mode !== 'dry_run') {
      await flushCollections?.('menu_items');
      const parentMenus = Array.from(new Set(pendingChildren.map((p) => p.menu)));
      const parentDocs = await db
        .collection('menu_items')
        .find({ menu: { $in: parentMenus }, parentId: null })
        .project({ _id: 1, menu: 1, location: 1, 'href.vi': 1 })
        .toArray();
      const parentIdMap = new Map<string, string>();
      for (const doc of parentDocs) {
        const hrefObj = doc.href as Record<string, string> | undefined;
        const hrefVi = hrefObj?.vi ?? '';
        if (doc._id && hrefVi) {
          parentIdMap.set(`${String(doc.menu)}|${String(doc.location)}|${hrefVi}`, String(doc._id));
        }
      }

      for (const group of pendingChildren) {
        const parentId = parentIdMap.get(`${group.menu}|${group.location}|${group.parentHrefVi}`);
        if (!parentId) continue;
        let childSort = 0;
        for (const child of group.children) {
          childSort += 1;
          await applySeedRecord(
            db,
            'menu_items',
            { menu: group.menu, location: group.location, 'href.vi': child.hrefVi },
            {
              menu: group.menu,
              location: group.location,
              label: { vi: child.labelVi, en: child.labelEn },
              href: { vi: child.hrefVi, en: child.hrefEn },
              linkType: child.linkType,
              parentId,
              sortOrder: childSort,
              openInNewTab: false,
              active: true,
            },
            mode,
            menuDelta,
            { moduleId: 'cms_content', industry }
          );
        }
      }
    } else {
      for (const group of pendingChildren) {
        for (const child of group.children) {
          await applySeedRecord(
            db,
            'menu_items',
            { menu: group.menu, location: group.location, 'href.vi': child.hrefVi },
            {
              menu: group.menu,
              location: group.location,
              label: { vi: child.labelVi, en: child.labelEn },
              href: { vi: child.hrefVi, en: child.hrefEn },
              linkType: child.linkType,
              parentId: null,
              sortOrder: 1,
              openInNewTab: false,
              active: true,
            },
            mode,
            menuDelta,
            { moduleId: 'cms_content', industry }
          );
        }
      }
    }
  }

  return { pageDelta, menuDelta };
}

export async function seedMediaAndSeo(
  db: RawDb,
  mode: SeedExecutionMode,
  industry: string,
  scaleDef: SeedScaleDefinition,
  actorName: string,
  applySeedRecord: ApplySeedFn
): Promise<SeedCollectionDelta[]> {
  const mediaDelta = makeDelta('media_assets');
  const count =
    scaleDef.counts.mediaAssets >= 20
      ? Math.max(scaleDef.counts.mediaAssets, CURATED_DEMO_IMAGES.length)
      : scaleDef.counts.mediaAssets;

  for (let i = 0; i < count; i++) {
    const img = CURATED_DEMO_IMAGES[i % CURATED_DEMO_IMAGES.length];
    const part = Math.floor(i / CURATED_DEMO_IMAGES.length);
    const suffix = part > 0 ? ` #${part + 1}` : '';
    const storageKey = `seed-link-${img.key}-${i + 1}`;
    const isBanner = img.folder === 'banners';
    const isAvatar = img.tags.includes('avatar');
    const width = isBanner ? 1200 : isAvatar ? 256 : 800;
    const height = isBanner ? 675 : isAvatar ? 256 : 600;
    const sizeKb = isAvatar ? 14 + (i % 6) * 2 : isBanner ? 58 + (i % 5) * 11 : 64 + (i % 9) * 13;
    await applySeedRecord(
      db,
      'media_assets',
      { storageKey },
      {
        name: `${img.nameVi}${suffix}`,
        url: img.url,
        provider: 'link',
        storageKey,
        folder: img.folder,
        resourceType: 'image',
        mimeType: 'image/jpeg',
        sizeKb,
        sizeBytes: sizeKb * 1024,
        extension: 'jpg',
        format: 'jpg',
        width,
        height,
        checksum: '',
        originHost: 'images.unsplash.com',
        sourceNote: 'Ảnh tham chiếu CDN Unsplash (Fastly Asia PoPs, auto=format&q=75) từ Seed Studio.',
        isFavorite: i < 6,
        usageCount: (i % 6) + 1,
        lastUsedAt: new Date(),
        status: 'ready',
        version: 1,
        parentAssetId: null,
        isDeleted: false,
        deletedAt: null,
        deletedBy: '',
        providerMeta: {},
        alt: { vi: `${img.nameVi}${suffix}`, en: `${img.nameEn}${suffix}` },
        tags: [...img.tags, 'demo-seed'],
        uploadedBy: actorName || 'Seed Studio',
      },
      mode,
      mediaDelta,
      { moduleId: 'media_seo', industry }
    );
  }

  const redirectDelta = makeDelta('content_redirects');
  const redirectsToSeed = SHOWCASE_REDIRECTS.slice(
    0,
    Math.min(SHOWCASE_REDIRECTS.length, scaleDef.counts.redirects)
  );
  for (const rd of redirectsToSeed) {
    await applySeedRecord(
      db,
      'content_redirects',
      { fromPath: rd.fromPath },
      {
        ...rd,
        active: true,
        isDeleted: false,
        deletedAt: null,
        deletedBy: '',
      },
      mode,
      redirectDelta,
      { moduleId: 'media_seo', industry }
    );
  }

  return [mediaDelta, redirectDelta];
}

const DEMO_ACCOUNT_TEMPLATES: ReadonlyArray<{
  email: string;
  username: string;
  displayName: string;
  role: AccountRole;
  roleCodes: string[];
  linkedEntityCode: string;
}> = [
  { email: 'admin@demo.local', username: 'demo_admin', displayName: 'Quản trị Demo', role: 'admin', roleCodes: ['admin'], linkedEntityCode: '' },
  { email: 'manager@demo.local', username: 'demo_manager', displayName: 'Quản lý Vận hành Demo', role: 'staff', roleCodes: ['manager'], linkedEntityCode: 'STF-004' },
  { email: 'sales@demo.local', username: 'demo_sales', displayName: 'Bán hàng Demo', role: 'staff', roleCodes: ['staff'], linkedEntityCode: 'STF-005' },
  { email: 'warehouse@demo.local', username: 'demo_warehouse', displayName: 'Thủ kho Demo', role: 'staff', roleCodes: ['warehouse'], linkedEntityCode: 'STF-001' },
  { email: 'accountant@demo.local', username: 'demo_accountant', displayName: 'Kế toán Demo', role: 'staff', roleCodes: ['accountant'], linkedEntityCode: 'STF-006' },
  { email: 'customer@demo.local', username: 'demo_customer', displayName: 'Khách hàng Portal Demo', role: 'customer', roleCodes: ['customer'], linkedEntityCode: 'CUS-001' },
  { email: 'supplier@demo.local', username: 'demo_supplier', displayName: 'Nhà cung cấp Portal Demo', role: 'supplier', roleCodes: ['supplier'], linkedEntityCode: 'SUP-001' },
];

/**
 * Strictly opt-in demo login account creator.
 * Uses CSPRNG temporary passwords hashed with scrypt; plaintext returned ONCE only.
 * NEVER overwrites existing accounts and is NEVER deleted by purge_seeded.
 */
export async function seedOptInDemoAccounts(
  db: RawDb,
  mode: SeedExecutionMode,
  includeDemoAccounts: boolean
): Promise<{ delta: SeedCollectionDelta; generated: GeneratedDemoAccountInfo[] }> {
  const delta = makeDelta('accounts');
  const generated: GeneratedDemoAccountInfo[] = [];

  if (!includeDemoAccounts) {
    return { delta, generated };
  }

  const col = db.collection('accounts');
  const now = new Date();
  const emails = DEMO_ACCOUNT_TEMPLATES.map((tpl) => tpl.email);
  const existingDocs = await col
    .find({ email: { $in: emails } })
    .project({ _id: 1, email: 1 })
    .toArray();
  const existingEmails = new Set(existingDocs.map((d) => String(d.email)));

  const missingTemplates = DEMO_ACCOUNT_TEMPLATES.filter((tpl) => {
    delta.totalProcessed += 1;
    if (existingEmails.has(tpl.email)) {
      delta.skipped += 1;
      return false;
    }
    return true;
  });

  if (mode === 'dry_run') {
    delta.inserted += missingTemplates.length;
    return { delta, generated };
  }

  if (missingTemplates.length === 0) {
    return { delta, generated };
  }

  const prepared = await Promise.all(
    missingTemplates.map(async (tpl) => {
      const tempPassword = `Dm#${randomBytes(6).toString('base64url')}9`;
      const passwordHash = await hashPassword(tempPassword);
      return {
        doc: {
          email: tpl.email,
          username: tpl.username,
          displayName: tpl.displayName,
          passwordHash,
          role: tpl.role,
          roleCodes: tpl.roleCodes,
          linkedEntityCode: tpl.linkedEntityCode,
          active: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
          lockLevel: 0,
          lastFailedLoginAt: null,
          mfa: { enabled: false, recoveryCodeHashes: [] },
          _seedTag: SEED_TAG,
          _seedModule: 'demo_accounts',
          createdAt: now,
          updatedAt: now,
        },
        info: {
          email: tpl.email,
          role: tpl.roleCodes[0] ?? tpl.role,
          displayName: tpl.displayName,
          linkedEntityCode: tpl.linkedEntityCode,
          tempPassword,
        },
      };
    })
  );

  const docs = prepared.map((p) => p.doc);
  if (typeof col.insertMany === 'function') {
    await col.insertMany(docs, { ordered: false });
  } else {
    await Promise.all(docs.map((doc) => col.insertOne(doc)));
  }

  delta.inserted += prepared.length;
  generated.push(...prepared.map((p) => p.info));
  return { delta, generated };
}
