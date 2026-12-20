import type { NavTab } from '@/lib/adminRoutes';

export type RegistryModuleGroup =
  | 'core'
  | 'commerce'
  | 'supply'
  | 'finance'
  | 'content'
  | 'people';

export type RegistryModuleKey =
  | 'dashboard'
  | 'settings'
  | 'pos'
  | 'orders'
  | 'shipping'
  | 'products'
  | 'inventory'
  | 'purchasing'
  | 'customers'
  | 'promotions'
  | 'finance'
  | 'staff'
  | 'content'
  | 'audit'
  | 'data';

export interface ModuleRegistryDefinition {
  key: RegistryModuleKey;
  group: RegistryModuleGroup;
  locked: boolean;
  defaultEnabled: boolean;
  tabs: readonly NavTab[];
  apiModules: readonly string[];
  title: { vi: string; en: string };
  description: { vi: string; en: string };
}

export interface ModuleSettingItemDTO {
  key: RegistryModuleKey;
  tenantCode: string;
  enabled: boolean;
  locked: boolean;
  group: RegistryModuleGroup;
  tabs: readonly NavTab[];
  updatedBy: string;
  updatedAt: string | null;
}

/**
 * Core modules that can never be disabled through UI or API so administrators
 * can never lock themselves out of restoring disabled modules.
 */
export const LOCKED_MODULE_KEYS: ReadonlySet<string> = new Set([
  'dashboard',
  'settings',
  'workspace_settings',
  'data',
]);

export const MODULE_REGISTRY_CATALOG: readonly ModuleRegistryDefinition[] = [
  {
    key: 'dashboard',
    group: 'core',
    locked: true,
    defaultEnabled: true,
    tabs: ['dashboard', 'notifications', 'ai-chat'],
    apiModules: ['dashboard'],
    title: { vi: 'Tổng quan & Thông báo', en: 'Overview & Notifications' },
    description: {
      vi: 'Bảng điều khiển trung tâm và luồng cảnh báo vận hành lõi.',
      en: 'Central executive dashboard and core operational alerts.',
    },
  },
  {
    key: 'settings',
    group: 'core',
    locked: true,
    defaultEnabled: true,
    tabs: ['company-config', 'roles', 'languages', 'ai-providers', 'infra-providers', 'seed-studio'],
    apiModules: ['settings', 'workspace_settings'],
    title: { vi: 'Cài đặt, Phân quyền & Tích hợp', en: 'Settings, Roles & Integrations' },
    description: {
      vi: 'Cấu hình doanh nghiệp, vai trò RBAC, ngôn ngữ, nhà cung cấp và quản lý module.',
      en: 'Company settings, RBAC roles, locales, providers, and module toggles.',
    },
  },
  {
    key: 'data',
    group: 'core',
    locked: true,
    defaultEnabled: true,
    tabs: ['data-center'],
    apiModules: ['data'],
    title: { vi: 'Trung tâm dữ liệu', en: 'Data Center' },
    description: {
      vi: 'Nhập, xuất và chuyển đổi dữ liệu danh mục tập trung với nhiều định dạng tệp.',
      en: 'Centralized catalog import, export, and format conversion workspace.',
    },
  },
  {
    key: 'pos',
    group: 'commerce',
    locked: false,
    defaultEnabled: true,
    tabs: ['pos'],
    apiModules: ['pos'],
    title: { vi: 'Bán hàng tại quầy (POS)', en: 'Point of Sale (POS)' },
    description: {
      vi: 'Quầy thu ngân, quét mã vạch và tạo hóa đơn bán lẻ nhanh.',
      en: 'Cashier register, barcode scanning, and instant retail checkout.',
    },
  },
  {
    key: 'orders',
    group: 'commerce',
    locked: false,
    defaultEnabled: true,
    tabs: ['orders', 'quotations', 'reports'],
    apiModules: ['orders'],
    title: { vi: 'Đơn hàng, Báo giá & Báo cáo', en: 'Orders, Quotations & Reports' },
    description: {
      vi: 'Xử lý đơn hàng đa kênh, báo giá B2B và báo cáo doanh thu.',
      en: 'Omnichannel order fulfillment, B2B quotations, and sales analytics.',
    },
  },
  {
    key: 'shipping',
    group: 'commerce',
    locked: false,
    defaultEnabled: true,
    tabs: ['shipping'],
    apiModules: ['shipping'],
    title: { vi: 'Vận chuyển & Giao vận', en: 'Shipping & Fulfillment' },
    description: {
      vi: 'Quản lý đơn vị vận chuyển, mã vận đơn và trạng thái giao hàng.',
      en: 'Carrier configuration, tracking codes, and delivery status tracking.',
    },
  },
  {
    key: 'promotions',
    group: 'commerce',
    locked: false,
    defaultEnabled: true,
    tabs: ['promotions'],
    apiModules: ['promotions'],
    title: { vi: 'Khuyến mãi & Mã giảm giá', en: 'Promotions & Vouchers' },
    description: {
      vi: 'Chiến dịch ưu đãi, mã giảm giá và quy tắc áp dụng tự động.',
      en: 'Discount campaigns, coupon codes, and automated promotion rules.',
    },
  },
  {
    key: 'products',
    group: 'supply',
    locked: false,
    defaultEnabled: true,
    tabs: ['products', 'product-categories', 'pricing', 'attributes', 'options'],
    apiModules: ['products', 'pricing'],
    title: { vi: 'Sản phẩm & Danh mục hàng', en: 'Products & Catalog' },
    description: {
      vi: 'Quản lý SKU, biến thể, thuộc tính, giá bán và SEO sản phẩm.',
      en: 'SKU catalog, product variants, attributes, pricing, and product SEO.',
    },
  },
  {
    key: 'inventory',
    group: 'supply',
    locked: false,
    defaultEnabled: true,
    tabs: ['inventory'],
    apiModules: ['inventory'],
    title: { vi: 'Kho hàng & Xuất nhập tồn', en: 'Inventory & Warehouses' },
    description: {
      vi: 'Đa kho, phiếu nhập xuất kho, điều chuyển và cảnh báo tồn tối thiểu.',
      en: 'Multi-warehouse stock ledger, adjustments, transfers, and low-stock alerts.',
    },
  },
  {
    key: 'purchasing',
    group: 'supply',
    locked: false,
    defaultEnabled: true,
    tabs: ['purchasing'],
    apiModules: ['purchasing'],
    title: { vi: 'Mua hàng & Nhà cung cấp', en: 'Purchasing & Suppliers' },
    description: {
      vi: 'Quản lý nhà cung cấp, đơn đặt mua (PO) và nhập kho đầu vào.',
      en: 'Supplier directory, purchase orders (PO), and inbound receiving.',
    },
  },
  {
    key: 'finance',
    group: 'finance',
    locked: false,
    defaultEnabled: true,
    tabs: ['finance'],
    apiModules: ['finance'],
    title: { vi: 'Tài chính & Sổ quỹ', en: 'Finance & Cashbook' },
    description: {
      vi: 'Phiếu thu chi, dòng tiền thanh toán và đối soát công nợ.',
      en: 'Receipts, disbursements, cashflow tracking, and reconciliation.',
    },
  },
  {
    key: 'content',
    group: 'content',
    locked: false,
    defaultEnabled: true,
    tabs: ['content', 'pages', 'content-categories', 'menus', 'redirects', 'media'],
    apiModules: ['content'],
    title: { vi: 'Nội dung CMS & Thư viện Media', en: 'CMS Content & Media Library' },
    description: {
      vi: 'Bài viết, trang tĩnh, danh mục, menu điều hướng, chuyển hướng và media.',
      en: 'Blog posts, static pages, categories, navigation menus, redirects, and media.',
    },
  },
  {
    key: 'customers',
    group: 'people',
    locked: false,
    defaultEnabled: true,
    tabs: ['customers', 'inquiries'],
    apiModules: ['customers'],
    title: { vi: 'Khách hàng & Liên hệ (CRM)', en: 'Customers & Inquiries (CRM)' },
    description: {
      vi: 'Hồ sơ khách hàng, phân nhóm CRM và hộp thư yêu cầu tư vấn.',
      en: 'Customer profiles, segmentation, and inbound inquiry inbox.',
    },
  },
  {
    key: 'staff',
    group: 'people',
    locked: false,
    defaultEnabled: true,
    tabs: ['staff'],
    apiModules: ['staff'],
    title: { vi: 'Nhân sự & Phân công', en: 'Staff & Workforce' },
    description: {
      vi: 'Danh sách nhân viên, chức danh, kho phụ trách và lịch làm việc.',
      en: 'Employee directory, roles, warehouse assignments, and work schedules.',
    },
  },
  {
    key: 'audit',
    group: 'people',
    locked: false,
    defaultEnabled: true,
    tabs: ['audit'],
    apiModules: ['audit'],
    title: { vi: 'Nhật ký kiểm toán (Audit Log)', en: 'Audit Log & Compliance' },
    description: {
      vi: 'Theo dõi lịch sử thao tác quản trị và các thay đổi nhạy cảm.',
      en: 'Immutable trail of administrative actions and security-sensitive edits.',
    },
  },
] as const;

export const MODULE_REGISTRY_BY_KEY: Record<RegistryModuleKey, ModuleRegistryDefinition> =
  MODULE_REGISTRY_CATALOG.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<RegistryModuleKey, ModuleRegistryDefinition>
  );

export const TAB_TO_REGISTRY_MODULE: Record<NavTab, RegistryModuleKey> = {
  dashboard: 'dashboard',
  notifications: 'dashboard',
  'ai-chat': 'dashboard',
  'company-config': 'settings',
  roles: 'settings',
  languages: 'settings',
  'ai-providers': 'settings',
  'infra-providers': 'settings',
  'seed-studio': 'settings',
  pos: 'pos',
  orders: 'orders',
  quotations: 'orders',
  reports: 'orders',
  shipping: 'shipping',
  promotions: 'promotions',
  products: 'products',
  pricing: 'products',
  attributes: 'products',
  options: 'products',
  'data-center': 'data',
  inventory: 'inventory',
  purchasing: 'purchasing',
  finance: 'finance',
  content: 'content',
  pages: 'content',
  'product-categories': 'products',
  'content-categories': 'content',
  menus: 'content',
  redirects: 'content',
  media: 'content',
  customers: 'customers',
  inquiries: 'customers',
  staff: 'staff',
  audit: 'audit',
};

export function isKnownRegistryModuleKey(key: string): key is RegistryModuleKey {
  return Object.prototype.hasOwnProperty.call(MODULE_REGISTRY_BY_KEY, key);
}

export function isLockedModuleKey(key: string): boolean {
  return LOCKED_MODULE_KEYS.has(key);
}

export function buildDefaultEnabledModuleMap(): Record<RegistryModuleKey, boolean> {
  const map = {} as Record<RegistryModuleKey, boolean>;
  for (const mod of MODULE_REGISTRY_CATALOG) {
    map[mod.key] = mod.locked ? true : mod.defaultEnabled;
  }
  return map;
}

export function isTabEnabledByModuleMap(
  tab: NavTab,
  enabledMap?: Record<string, boolean> | null
): boolean {
  if (!enabledMap) return true;
  const modKey = TAB_TO_REGISTRY_MODULE[tab];
  if (!modKey || isLockedModuleKey(modKey)) return true;
  return enabledMap[modKey] !== false;
}
