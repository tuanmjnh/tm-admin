export const SEED_TAG = 'tm-admin-seed' as const;

export type SeedModuleId =
  | 'core_system'
  | 'roles_rbac'
  | 'warehouses_suppliers'
  | 'catalog'
  | 'customers_crm'
  | 'sales_orders'
  | 'inventory_purchasing'
  | 'shipping'
  | 'finance'
  | 'hr_payroll'
  | 'cms_content';

export type SeedIndustryId =
  | 'office_tech'
  | 'fashion_retail'
  | 'fnb_cafe'
  | 'electronics_iot';

export type SeedScaleId = 'minimal' | 'standard' | 'large';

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
  /** Core modules are never deleted by purge_seeded */
  protectedFromPurge?: boolean;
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
  executedAt: string;
  durationMs: number;
}

export interface SeedPurgeReport {
  ok: boolean;
  dryRun: boolean;
  deletedByCollection: Array<{ collection: string; deleted: number }>;
  totalDeleted: number;
  executedAt: string;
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
    labelVi: 'Cấu hình lõi & Ngôn ngữ',
    labelEn: 'Core Config & Languages',
    descriptionVi: 'Ngôn ngữ vi/en, hồ sơ doanh nghiệp và thiết lập tiền tệ/thuế mặc định.',
    descriptionEn: 'vi/en locales, company profile, and default currency/tax settings.',
    collections: ['languages', 'companies', 'system_configs'],
    dependsOn: [],
    protectedFromPurge: true,
  },
  {
    id: 'roles_rbac',
    category: 'core',
    labelVi: 'Nhóm quyền RBAC chuẩn',
    labelEn: 'Standard RBAC Roles',
    descriptionVi: '5 vai trò mẫu: Quản trị viên, Quản lý vận hành, Bán hàng, Thủ kho, Kế toán.',
    descriptionEn: '5 baseline roles: Admin, Operations Manager, Sales Staff, Warehouse, Accountant.',
    collections: ['roles'],
    dependsOn: [],
    protectedFromPurge: true,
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
    id: 'catalog',
    category: 'commerce',
    labelVi: 'Danh mục & Sản phẩm',
    labelEn: 'Categories & Products',
    descriptionVi: 'Danh mục song ngữ vi/en và bộ sản phẩm theo ngành hàng, gồm mẫu sắp hết & hết hàng.',
    descriptionEn: 'Bilingual categories and industry-tailored SKUs including low-stock and out-of-stock states.',
    collections: ['categories', 'products'],
    dependsOn: [],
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
    descriptionVi: 'Mã giảm giá, đơn hàng đa kênh trải đều theo khung ngày (biểu đồ Dashboard) và báo giá B2B.',
    descriptionEn: 'Vouchers, multi-channel orders spread across the date range for analytics charts, and B2B quotes.',
    collections: ['promotions', 'orders', 'quotations'],
    dependsOn: ['catalog', 'customers_crm'],
  },
  {
    id: 'inventory_purchasing',
    category: 'operations',
    labelVi: 'Phiếu nhập hàng & Biến động kho',
    labelEn: 'Purchase Orders & Stock Movements',
    descriptionVi: 'Đơn đặt nhập NCC (đã nhận & đang chờ) kèm lịch sử nhập/xuất/chuyển kho.',
    descriptionEn: 'Supplier purchase orders (received & ordered) paired with import/export/transfer movements.',
    collections: ['purchase_orders', 'stock_movements'],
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
    descriptionVi: 'Hồ sơ nhân viên theo phòng ban, dữ liệu chấm công gần nhất và bảng lương tháng hiện tại.',
    descriptionEn: 'Departmental staff profiles, recent attendance records, and current-month payroll drafts.',
    collections: ['staff', 'attendances', 'payrolls'],
    dependsOn: ['warehouses_suppliers'],
  },
  {
    id: 'cms_content',
    category: 'cms',
    labelVi: 'CMS Bài viết, Trang tĩnh & Menu',
    labelEn: 'CMS Posts, Static Pages & Menus',
    descriptionVi: 'Bài viết blog song ngữ vi/en, trang tĩnh, thanh điều hướng header/footer và thông báo.',
    descriptionEn: 'Bilingual blog posts, static pages, header/footer menus, and system notifications.',
    collections: ['posts', 'static_pages', 'menu_items', 'notifications'],
    dependsOn: ['catalog'],
  },
];

export const SEED_INDUSTRIES: readonly SeedIndustryDefinition[] = [
  {
    id: 'office_tech',
    labelVi: 'Thiết bị Văn phòng & Công nghệ',
    labelEn: 'Office Tech & Workspace',
    descriptionVi: 'Bàn phím cơ, màn hình 4K, ghế công thái học, bàn nâng hạ, máy in tem.',
    descriptionEn: 'Mechanical keyboards, 4K monitors, ergonomic chairs, standing desks, label printers.',
    defaultBrandName: 'TM-Admin Commerce',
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
    descriptionVi: '4 sản phẩm, 3 khách hàng, 4 đơn hàng — phù hợp kiểm thử nhanh.',
    descriptionEn: '4 products, 3 customers, 4 orders — ideal for fast smoke checks.',
    counts: {
      products: 4,
      customers: 3,
      orders: 4,
      quotations: 1,
      purchaseOrders: 1,
      posts: 2,
      inquiries: 1,
    },
  },
  {
    id: 'standard',
    labelVi: 'Tiêu chuẩn (Standard)',
    labelEn: 'Standard',
    descriptionVi: '8 sản phẩm, 6 khách hàng, 10 đơn hàng — đầy đủ biểu đồ và luồng nghiệp vụ.',
    descriptionEn: '8 products, 6 customers, 10 orders — balanced dataset for demos and QA.',
    counts: {
      products: 8,
      customers: 6,
      orders: 10,
      quotations: 2,
      purchaseOrders: 2,
      posts: 3,
      inquiries: 2,
    },
  },
  {
    id: 'large',
    labelVi: 'Quy mô lớn (Large)',
    labelEn: 'Large',
    descriptionVi: '20 sản phẩm, 15 khách hàng, 30 đơn hàng — kiểm thử phân trang, tìm kiếm và báo cáo 30 ngày.',
    descriptionEn: '20 products, 15 customers, 30 orders — stress-tests pagination, filters, and 30-day charts.',
    counts: {
      products: 20,
      customers: 15,
      orders: 30,
      quotations: 6,
      purchaseOrders: 5,
      posts: 6,
      inquiries: 5,
    },
  },
];

export const ALL_SEED_MODULE_IDS: readonly SeedModuleId[] = SEED_MODULES.map((m) => m.id);

export const CORE_SEED_MODULE_IDS: readonly SeedModuleId[] = SEED_MODULES.filter(
  (m) => m.category === 'core'
).map((m) => m.id);

export const DEFAULT_SEED_OPTIONS: SeedRunOptions = {
  modules: [...ALL_SEED_MODULE_IDS],
  industry: 'office_tech',
  scale: 'standard',
  mode: 'upsert_missing',
  brandName: '',
  dateRangeDays: 14,
  seedNumber: 2026,
  autoResolveDependencies: true,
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
