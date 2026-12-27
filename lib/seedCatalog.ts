export const SEED_TAG = 'tm-admin-seed' as const;

export type SeedModuleId =
  | 'core_system'
  | 'roles_rbac'
  | 'warehouses_suppliers'
  | 'catalog_taxonomy'
  | 'catalog'
  | 'customers_crm'
  | 'sales_orders'
  | 'inventory_purchasing'
  | 'shipping'
  | 'delivery_dispatch'
  | 'finance'
  | 'hr_payroll'
  | 'cms_content'
  | 'media_seo'
  | 'demo_accounts';

export type SeedIndustryId =
  | 'office_tech'
  | 'fashion_retail'
  | 'fnb_cafe'
  | 'electronics_iot'
  | 'multi_category_showcase';

export type SeedScaleId = 'minimal' | 'standard' | 'large' | 'full_showcase';

export type SeedExecutionMode = 'dry_run' | 'upsert_missing' | 'refresh_seeded';

export type SeedModuleCategory = 'core' | 'commerce' | 'operations' | 'cms';

export interface SeedModuleDefinition {
  id: SeedModuleId;
  category: SeedModuleCategory;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  collections: string[];
  dependsOn: SeedModuleId[];
  /** Core / account modules are never deleted by purge_seeded */
  protectedFromPurge?: boolean;
  /** Opt-in modules are excluded from default selection unless explicitly toggled */
  optInOnly?: boolean;
}

export interface SeedIndustryDefinition {
  id: SeedIndustryId;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  defaultBrandName: string;
}

export interface SeedScaleDefinition {
  id: SeedScaleId;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  counts: {
    products: number;
    customers: number;
    orders: number;
    quotations: number;
    purchaseOrders: number;
    posts: number;
    inquiries: number;
    staff: number;
    attendanceDays: number;
    deliveryTrips: number;
    deliveryDispatches: number;
    mediaAssets: number;
    redirects: number;
    staticPages: number;
    menuGroups: number;
  };
}

export interface SeedRunOptions {
  modules: SeedModuleId[];
  industry: SeedIndustryId;
  scale: SeedScaleId;
  mode: SeedExecutionMode;
  brandName?: string;
  dateRangeDays: number;
  seedNumber: number;
  autoResolveDependencies: boolean;
  /** Opt-in flag to create anonymized @demo.local login accounts (never enabled by default) */
  includeDemoAccounts?: boolean;
  /** Internal flag set by reseed when core_system is explicitly targeted so companies updates in both preview and apply */
  refreshCoreCompany?: boolean;
}

export interface GeneratedDemoAccountInfo {
  email: string;
  role: string;
  displayName: string;
  linkedEntityCode: string;
  tempPassword: string;
}

export interface SeedCollectionDelta {
  collection: string;
  inserted: number;
  updated: number;
  skipped: number;
  totalProcessed: number;
}

export interface SeedModuleRunResult {
  moduleId: SeedModuleId;
  collections: SeedCollectionDelta[];
  inserted: number;
  updated: number;
  skipped: number;
  durationMs: number;
}

export interface SeedRunReport {
  ok: boolean;
  dryRun: boolean;
  mode: SeedExecutionMode;
  industry: SeedIndustryId;
  scale: SeedScaleId;
  seedNumber: number;
  dateRangeDays: number;
  resolvedModules: SeedModuleId[];
  results: SeedModuleRunResult[];
  totals: {
    inserted: number;
    updated: number;
    skipped: number;
  };
  /** Returned ONCE when demo accounts are newly created; never stored plaintext in DB/logs */
  generatedDemoAccounts?: GeneratedDemoAccountInfo[];
  executedAt: string;
  durationMs: number;
}

export const PROTECTED_CORE_COLLECTIONS = [
  'accounts',
  'companies',
  'system_configs',
  'languages',
  'roles',
  'provider_configs',
  'revoked_sessions',
  'audit_logs',
] as const;

export const WIPE_ALL_CONFIRM_PHRASES = ['XOA TAT CA', 'DELETE ALL'] as const;

export interface SeedPurgeReport {
  ok: boolean;
  dryRun: boolean;
  mode?: 'tagged' | 'all';
  deletedByCollection: Array<{
    collection: string;
    deleted: number;
    taggedCount?: number;
    untaggedCount?: number;
  }>;
  totalDeleted: number;
  totalTaggedDeleted?: number;
  totalUntaggedDeleted?: number;
  protectedCollections?: string[];
  executedAt: string;
}

export interface SeedReseedReport {
  ok: boolean;
  dryRun: boolean;
  targetModules: SeedModuleId[];
  purgeReport: SeedPurgeReport;
  runReport: SeedRunReport;
  untaggedByCollection?: Array<{
    collection: string;
    count: number;
  }>;
  totalUntaggedSkipped?: number;
  executedAt: string;
  durationMs: number;
}

export interface SeedInventoryItem {
  moduleId: SeedModuleId;
  collections: Array<{
    name: string;
    totalCount: number;
    seededCount: number;
  }>;
  totalCount: number;
  seededCount: number;
}

export const SEED_MODULES: readonly SeedModuleDefinition[] = [
  {
    id: 'core_system',
    category: 'core',
    labelVi: 'Cấu hình lõi, Đa chi nhánh & Ngôn ngữ',
    labelEn: 'Core Config, Locations & Languages',
    descriptionVi: 'Ngôn ngữ vi/en, hồ sơ doanh nghiệp kèm đa chi nhánh (HCM/HN/ĐN) và cấu hình tiền tệ/thuế.',
    descriptionEn: 'vi/en locales, company profile with multi-branch addresses, and currency/tax settings.',
    collections: ['languages', 'companies', 'system_configs'],
    dependsOn: [],
    protectedFromPurge: true,
  },
  {
    id: 'roles_rbac',
    category: 'core',
    labelVi: 'Nhóm quyền RBAC chuẩn (13 vai trò)',
    labelEn: 'Standard RBAC Roles (13 Roles)',
    descriptionVi: 'Đầy đủ 13 vai trò nghiệp vụ: Root, Admin, Quản lý, Biên tập, Duyệt bài, SP, Bán hàng, Kho, Kế toán, Nhân sự, KH, NCC.',
    descriptionEn: '13 baseline roles spanning admin, ops, content workflow, catalog, sales, warehouse, finance, HR, and portals.',
    collections: ['roles'],
    dependsOn: [],
    protectedFromPurge: true,
  },
  {
    id: 'demo_accounts',
    category: 'core',
    labelVi: 'Tài khoản đăng nhập Demo (Opt-in)',
    labelEn: 'Demo Login Accounts (Opt-in)',
    descriptionVi: 'Chỉ tạo khi bật công tắc xác nhận: email @demo.local, mật khẩu CSPRNG hiển thị 1 lần và không bị xóa bởi Purge.',
    descriptionEn: 'Created only when explicitly opted in: anonymized @demo.local emails with one-time generated passwords.',
    collections: ['accounts'],
    dependsOn: ['roles_rbac'],
    protectedFromPurge: true,
    optInOnly: true,
  },
  {
    id: 'warehouses_suppliers',
    category: 'operations',
    labelVi: 'Kho hàng & Nhà cung cấp',
    labelEn: 'Warehouses & Suppliers',
    descriptionVi: 'Hệ thống kho đa chi nhánh (TP.HCM, Hà Nội, Đà Nẵng) và danh sách nhà cung cấp.',
    descriptionEn: 'Multi-branch warehouses (HCMC, Hanoi, Da Nang) and supplier directory.',
    collections: ['warehouses', 'suppliers'],
    dependsOn: [],
  },
  {
    id: 'catalog_taxonomy',
    category: 'commerce',
    labelVi: 'Thuộc tính & Tùy chọn biến thể',
    labelEn: 'Attributes & Variant Options',
    descriptionVi: 'Thuộc tính (Chất liệu, Thời lượng đọc, Độ khó, Sắc thái) và tùy chọn (Màu hex, Size, Switch, Bậc giá).',
    descriptionEn: 'Reusable attributes (Material, Reading Time, Difficulty, Mood) and options (Color swatches, Size, Switch, Pricing).',
    collections: ['attributes', 'options'],
    dependsOn: [],
  },
  {
    id: 'catalog',
    category: 'commerce',
    labelVi: 'Danh mục & Sản phẩm (Biến thể + EAN-13)',
    labelEn: 'Categories & Products (Variants + EAN-13)',
    descriptionVi: 'Danh mục song ngữ vi/en, sản phẩm simple & variable có biến thể, giá sỉ/đại lý, mã vạch EAN-13 hợp lệ và cờ IMEI.',
    descriptionEn: 'Bilingual categories, simple & variable SKUs with variants, tiered prices, valid EAN-13 barcodes, and IMEI flags.',
    collections: ['categories', 'products'],
    dependsOn: ['catalog_taxonomy'],
  },
  {
    id: 'customers_crm',
    category: 'commerce',
    labelVi: 'Phân khúc, Khách hàng & Liên hệ',
    labelEn: 'Segments, Customers & Inquiries',
    descriptionVi: '3 phân khúc (Lẻ, VIP, B2B), hồ sơ khách hàng và phiếu yêu cầu tư vấn/hỗ trợ.',
    descriptionEn: '3 pricing segments (Retail, VIP, B2B), customer records, and support/wholesale inquiries.',
    collections: ['customer_segments', 'customers', 'inquiries'],
    dependsOn: [],
  },
  {
    id: 'sales_orders',
    category: 'commerce',
    labelVi: 'Khuyến mãi, Đơn hàng & Báo giá',
    labelEn: 'Promotions, Orders & Quotations',
    descriptionVi: 'Mã giảm giá, đơn lẻ/sỉ/dự án (project_tender) trải đều khung ngày và báo giá B2B.',
    descriptionEn: 'Vouchers, retail/wholesale/project_tender orders spread across the date range, and B2B quotes.',
    collections: ['promotions', 'orders', 'quotations'],
    dependsOn: ['catalog', 'customers_crm'],
  },
  {
    id: 'inventory_purchasing',
    category: 'operations',
    labelVi: 'Tồn kho đa kho, PO & Biến động kho',
    labelEn: 'Multi-Warehouse Stock, POs & Movements',
    descriptionVi: 'Cân bằng tồn kho chi tiết 3 chi nhánh (warehouse_stocks), đơn nhập NCC và lịch sử nhập/xuất/chuyển.',
    descriptionEn: 'Per-branch warehouse_stocks balances, supplier purchase orders, and import/export/transfer ledger.',
    collections: ['warehouse_stocks', 'purchase_orders', 'stock_movements'],
    dependsOn: ['warehouses_suppliers', 'catalog'],
  },
  {
    id: 'shipping',
    category: 'operations',
    labelVi: 'Đơn vị vận chuyển & Vận đơn',
    labelEn: 'Shipping Carriers & Shipments',
    descriptionVi: 'Cấu hình bảng cước GHN, GHTK, Viettel Post (sandbox) và vận đơn có lịch sử hành trình.',
    descriptionEn: 'GHN, GHTK, Viettel Post sandbox rate cards and shipments with tracking timelines.',
    collections: ['shipping_carriers', 'shipments'],
    dependsOn: ['sales_orders'],
  },
  {
    id: 'delivery_dispatch',
    category: 'operations',
    labelVi: 'Chuyến xe & Giao hàng nội bộ',
    labelEn: 'In-House Delivery Trips & Dispatches',
    descriptionVi: 'Chuyến xe giao hàng nội bộ theo khung giờ/khu vực và phiếu điều phối đa điểm gắn đơn dự án.',
    descriptionEn: 'Scheduled in-house delivery trips and multi-stop dispatches linked to project/wholesale orders.',
    collections: ['delivery_trips', 'delivery_dispatches'],
    dependsOn: ['sales_orders', 'hr_payroll'],
  },
  {
    id: 'finance',
    category: 'operations',
    labelVi: 'Sổ quỹ Thu / Chi',
    labelEn: 'Finance Cashbook',
    descriptionVi: 'Phiếu thu bán hàng và phiếu chi nhập hàng/vận chuyển đồng bộ theo đơn hàng mẫu.',
    descriptionEn: 'Sales income receipts and supplier/shipping expense vouchers aligned with seeded orders.',
    collections: ['finance_transactions'],
    dependsOn: ['sales_orders', 'inventory_purchasing'],
  },
  {
    id: 'hr_payroll',
    category: 'operations',
    labelVi: 'Nhân sự, Chấm công & Bảng lương',
    labelEn: 'HR Staff, Attendance & Payroll',
    descriptionVi: 'Hồ sơ nhân viên đa phòng ban, chấm công nhiều ngày và bảng lương tháng hiện tại.',
    descriptionEn: 'Departmental staff profiles, multi-day attendance logs, and current-month payroll sheets.',
    collections: ['staff', 'attendances', 'payrolls'],
    dependsOn: ['warehouses_suppliers'],
  },
  {
    id: 'cms_content',
    category: 'cms',
    labelVi: 'CMS Bài viết, Trang tĩnh & Menu đa tầng',
    labelEn: 'CMS Posts, Static Pages & Nested Menus',
    descriptionVi: 'Bài viết blog SEO song ngữ, 7 trang tĩnh, 9 nhóm menu đa tầng (header/footer/sidebar/category) và thông báo.',
    descriptionEn: 'Bilingual SEO blog posts, 7 static pages, multi-level menu groups, and system notifications.',
    collections: ['posts', 'static_pages', 'menu_items', 'notifications'],
    dependsOn: ['catalog'],
  },
  {
    id: 'media_seo',
    category: 'cms',
    labelVi: 'Thư viện Media Link & SEO Redirect',
    labelEn: 'Media Link Assets & SEO Redirects',
    descriptionVi: 'Danh mục ảnh công khai (provider: link) kèm alt song ngữ và quy tắc chuyển hướng 301/302 mẫu.',
    descriptionEn: 'Public curated link media assets with bilingual alt text and sample 301/302 SEO redirect rules.',
    collections: ['media_assets', 'content_redirects'],
    dependsOn: ['cms_content'],
  },
];

export const SEED_INDUSTRIES: readonly SeedIndustryDefinition[] = [
  {
    id: 'multi_category_showcase',
    labelVi: 'Tổng hợp Đa ngành (Showcase)',
    labelEn: 'Multi-Category Showcase',
    descriptionVi: 'Bộ tham chiếu ẩn danh: 10 nhóm SP, 6 chuyên mục tin, 4 thuộc tính/tùy chọn, biến thể & IMEI, 9 nhóm menu.',
    descriptionEn: 'Anonymized reference pack: 10 product categories, 6 news categories, attributes/options, variants & IMEI, nested menus.',
    defaultBrandName: 'TM Admin',
  },
  {
    id: 'office_tech',
    labelVi: 'Thiết bị Văn phòng & Công nghệ',
    labelEn: 'Office Tech & Workspace',
    descriptionVi: 'Bàn phím cơ, màn hình 4K, ghế công thái học, bàn nâng hạ, máy in tem.',
    descriptionEn: 'Mechanical keyboards, 4K monitors, ergonomic chairs, standing desks, label printers.',
    defaultBrandName: 'TM Admin',
  },
  {
    id: 'fashion_retail',
    labelVi: 'Thời trang & Phụ kiện Bán lẻ',
    labelEn: 'Fashion & Apparel Retail',
    descriptionVi: 'Áo sơ mi linen, áo khoác bomber, quần tây, túi da thủ công, giày sneaker.',
    descriptionEn: 'Linen shirts, bomber jackets, tailored trousers, leather bags, everyday sneakers.',
    defaultBrandName: 'Atelier Moda VN',
  },
  {
    id: 'fnb_cafe',
    labelVi: 'F&B, Cà phê & Đặc sản',
    labelEn: 'F&B, Coffee & Specialty Goods',
    descriptionVi: 'Cà phê Arabica Cầu Đất, trà Ô Long, bột Matcha, máy pha espresso, ly giữ nhiệt.',
    descriptionEn: 'Cau Dat Arabica beans, Oolong tea, ceremonial Matcha, espresso gear, tumblers.',
    defaultBrandName: 'Highland Craft Roastery',
  },
  {
    id: 'electronics_iot',
    labelVi: 'Điện tử & Nhà thông minh (IoT)',
    labelEn: 'Electronics & Smart Home IoT',
    descriptionVi: 'Khóa vân tay, camera AI 2K, công tắc WiFi, robot hút bụi, cảm biến cửa.',
    descriptionEn: 'Smart locks, 2K AI cameras, WiFi switches, robot vacuums, door sensors.',
    defaultBrandName: 'NexaHome Smart IoT',
  },
];

export const SEED_SCALES: readonly SeedScaleDefinition[] = [
  {
    id: 'minimal',
    labelVi: 'Gọn nhẹ (Minimal)',
    labelEn: 'Minimal',
    descriptionVi: '4 SP, 3 KH, 4 đơn, 2 bài viết — phù hợp kiểm thử nhanh.',
    descriptionEn: '4 products, 3 customers, 4 orders, 2 posts — fast smoke check.',
    counts: {
      products: 4,
      customers: 3,
      orders: 4,
      quotations: 1,
      purchaseOrders: 1,
      posts: 2,
      inquiries: 1,
      staff: 3,
      attendanceDays: 3,
      deliveryTrips: 1,
      deliveryDispatches: 2,
      mediaAssets: 6,
      redirects: 2,
      staticPages: 3,
      menuGroups: 2,
    },
  },
  {
    id: 'standard',
    labelVi: 'Tiêu chuẩn (Standard)',
    labelEn: 'Standard',
    descriptionVi: '8 SP, 6 KH, 10 đơn, 3 bài viết — cân đối cho demo & QA.',
    descriptionEn: '8 products, 6 customers, 10 orders, 3 posts — balanced demo dataset.',
    counts: {
      products: 8,
      customers: 6,
      orders: 10,
      quotations: 2,
      purchaseOrders: 2,
      posts: 3,
      inquiries: 2,
      staff: 6,
      attendanceDays: 4,
      deliveryTrips: 2,
      deliveryDispatches: 4,
      mediaAssets: 12,
      redirects: 3,
      staticPages: 5,
      menuGroups: 4,
    },
  },
  {
    id: 'large',
    labelVi: 'Quy mô lớn (Large)',
    labelEn: 'Large',
    descriptionVi: '20 SP, 15 KH, 30 đơn, 60 chấm công — kiểm thử phân trang & biểu đồ 30 ngày.',
    descriptionEn: '20 products, 15 customers, 30 orders — stress-tests pagination & 30-day charts.',
    counts: {
      products: 20,
      customers: 15,
      orders: 30,
      quotations: 6,
      purchaseOrders: 5,
      posts: 6,
      inquiries: 5,
      staff: 10,
      attendanceDays: 6,
      deliveryTrips: 4,
      deliveryDispatches: 10,
      mediaAssets: 24,
      redirects: 6,
      staticPages: 7,
      menuGroups: 6,
    },
  },
  {
    id: 'full_showcase',
    labelVi: 'Full Showcase (69 SP, 114 bài)',
    labelEn: 'Full Showcase (69 SKUs, 114 Posts)',
    descriptionVi: '69 SP (21 biến thể), 165+ tồn kho 3 chi nhánh, 60 đơn, 14 NS, 140 chấm công, 114 bài SEO & 48 media link.',
    descriptionEn: '69 products (21 variable), 165+ branch stocks, 60 orders, 14 staff, 140 attendances, 114 SEO posts & 48 media assets.',
    counts: {
      products: 69,
      customers: 24,
      orders: 60,
      quotations: 10,
      purchaseOrders: 8,
      posts: 114,
      inquiries: 10,
      staff: 14,
      attendanceDays: 10,
      deliveryTrips: 6,
      deliveryDispatches: 16,
      mediaAssets: 48,
      redirects: 12,
      staticPages: 7,
      menuGroups: 9,
    },
  },
];

export const ALL_SEED_MODULE_IDS: readonly SeedModuleId[] = SEED_MODULES.map((m) => m.id);

export const DEFAULT_SELECTED_MODULE_IDS: readonly SeedModuleId[] = SEED_MODULES.filter(
  (m) => !m.optInOnly
).map((m) => m.id);

export const CORE_SEED_MODULE_IDS: readonly SeedModuleId[] = SEED_MODULES.filter(
  (m) => m.category === 'core' && !m.optInOnly
).map((m) => m.id);

export const DEFAULT_SEED_OPTIONS: SeedRunOptions = {
  modules: [...DEFAULT_SELECTED_MODULE_IDS],
  industry: 'multi_category_showcase',
  scale: 'standard',
  mode: 'upsert_missing',
  brandName: '',
  dateRangeDays: 30,
  seedNumber: 2026,
  autoResolveDependencies: true,
  includeDemoAccounts: false,
};

export function getSeedModuleDefinition(id: SeedModuleId): SeedModuleDefinition | undefined {
  return SEED_MODULES.find((m) => m.id === id);
}

export function getSeedIndustryDefinition(id: SeedIndustryId): SeedIndustryDefinition {
  return SEED_INDUSTRIES.find((i) => i.id === id) ?? SEED_INDUSTRIES[0];
}

export function getSeedScaleDefinition(id: SeedScaleId): SeedScaleDefinition {
  return SEED_SCALES.find((s) => s.id === id) ?? SEED_SCALES[1];
}

/**
 * Resolves module selection in strict topological execution order,
 * optionally pulling in upstream dependencies automatically.
 */
export function resolveSeedModuleOrder(
  selected: readonly SeedModuleId[],
  autoResolveDependencies = true
): SeedModuleId[] {
  const wanted = new Set<SeedModuleId>(selected);
  const visited = new Set<SeedModuleId>();
  const ordered: SeedModuleId[] = [];
  const defById = new Map(SEED_MODULES.map((m) => [m.id, m]));

  function visit(id: SeedModuleId) {
    if (visited.has(id)) return;
    const def = defById.get(id);
    if (!def) return;
    visited.add(id);
    for (const dep of def.dependsOn) {
      if (autoResolveDependencies || wanted.has(dep)) {
        visit(dep);
      }
    }
    ordered.push(id);
  }

  for (const id of selected) {
    visit(id);
  }
  return ordered;
}
