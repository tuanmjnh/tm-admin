import type { LocalizedText } from '@/lib/i18n/messages';
import type { EditorEngine } from '@/components/tm-ui/types';

export interface CategoryItem {
  id: string;
  name: LocalizedText;
  slug: LocalizedText;
  type: 'post' | 'product';
  parentId: string | null;
  sortOrder: number;
  active: boolean;
}

export interface ProductAttributeItem {
  k: string;
  v: string;
  g?: string;
}

export interface ProductOptionItem {
  title: string;
  code: string;
  values: string[];
}

export interface ProductVariantItem {
  sku: string;
  barcode?: string;
  label: string;
  attributes: Array<{ k: string; v: string }>;
  price: number;
  compareAtPrice: number;
  costPrice: number;
  stock: number;
  thumbnail?: string;
}

export interface ProductSeoData {
  metaTitle: LocalizedText;
  metaDescription: LocalizedText;
  keywords: string[];
}

export interface ProductItem {
  id: string;
  sku: string;
  barcode?: string;
  uom?: string;
  productType?: 'simple' | 'variable';
  name: LocalizedText;
  slug: LocalizedText;
  description: LocalizedText;
  categoryId: string;
  categoryName: string;
  price: number;
  compareAtPrice: number;
  costPrice?: number;
  stock: number;
  lowStockThreshold: number;
  thumbnail?: string;
  gallery?: string[];
  tags?: string[];
  attributes?: ProductAttributeItem[];
  options?: ProductOptionItem[];
  variants?: ProductVariantItem[];
  seo?: ProductSeoData;
  status: 'active' | 'draft' | 'out_of_stock';
  editorPreference: EditorEngine;
  updatedAt: string;
}

export interface OrderLineItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  channel: 'pos' | 'website' | 'wholesale';
  items: OrderLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount?: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  note: string;
  createdAt: string;
}

export interface QuotationLineItem {
  productId: string;
  sku: string;
  productName: string;
  uom?: string;
  thumbnail?: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  lineTotal: number;
}

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted';

export interface QuotationItem {
  id: string;
  quotationCode: string;
  title: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  hubUserId?: string;
  items: QuotationLineItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  estimatedCost?: number;
  estimatedProfit?: number;
  status: QuotationStatus;
  validUntil: string | null;
  convertedOrderId: string;
  convertedOrderCode: string;
  convertedAt: string | null;
  note: string;
  internalNote?: string;
  version: number;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CustomerSegmentItem {
  id: string;
  code: string;
  title: string;
  description: string;
  defaultDiscountPercent: number;
  freeShipping: boolean;
  autoJoinCriteria: {
    minSpent: number;
    minOrders: number;
  };
  sort: number;
  active: boolean;
  createdAt?: string;
}

export interface CustomerItem {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  segment: 'retail' | 'vip' | 'wholesale';
  segmentCode?: string;
  hubUserId?: string;
  loyaltyPoints?: number;
  address: string;
  totalOrders: number;
  totalSpent: number;
  note: string;
  active: boolean;
  createdAt: string;
}

export interface SupplierItem {
  id: string;
  supplierCode: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  taxCode: string;
  address: string;
  debtBalance: number;
  note: string;
  active: boolean;
}

export interface PurchaseOrderLineItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  receivedQuantity?: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrderItem {
  id: string;
  poCode: string;
  supplierId: string;
  supplierName: string;
  warehouseId?: string;
  warehouseName?: string;
  items: PurchaseOrderLineItem[];
  total: number;
  status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
  receivedAt: string | null;
  note: string;
  createdAt: string;
}

export interface WarehouseSummaryItem {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  isDefault: boolean;
  skuCount: number;
  totalUnits: number;
  lowStockCount: number;
}

export interface WarehouseProductBalanceItem {
  productId: string;
  sku: string;
  productName: string;
  totalStock: number;
  lowStockThreshold: number;
  status: 'active' | 'draft' | 'out_of_stock';
  byWarehouse: Record<string, number>;
}

export interface FinanceTxItem {
  id: string;
  txCode: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  referenceCode: string;
  counterparty: string;
  status: 'completed' | 'pending';
  note: string;
  txDate: string;
}

export interface StaffAllowanceItem {
  title: string;
  amount: number;
}

export interface StaffItem {
  id: string;
  staffCode: string;
  fullName: string;
  department: string;
  position: string;
  phone: string;
  email: string;
  hubUserId?: string;
  workStatus?: 'probation' | 'official' | 'resigned';
  jobDescription?: string;
  baseSalary: number;
  allowance: number;
  allowances?: StaffAllowanceItem[];
  workDays: number;
  status: 'active' | 'on_leave' | 'inactive';
  joinedAt: string;
  note: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'order' | 'inventory' | 'finance' | 'system';
  severity: 'info' | 'warning' | 'success';
  read: boolean;
  actor: string;
  createdAt: string;
}

/**
 * Deterministic integer payroll calculation (standard 26 workdays/month)
 */
export function computeMonthlyPayroll(staff: Pick<StaffItem, 'baseSalary' | 'allowance' | 'workDays'>): number {
  const prorated = Math.round((staff.baseSalary * Math.min(31, Math.max(0, staff.workDays))) / 26);
  return prorated + Math.max(0, staff.allowance);
}

export function slugifyText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function formatVnd(amount: number, locale: 'vi' | 'en' = 'vi'): string {
  return `${amount.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} ₫`;
}

export const INITIAL_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat-1',
    name: { vi: 'Thiết bị văn phòng', en: 'Office Equipment' },
    slug: { vi: 'thiet-bi-van-phong', en: 'office-equipment' },
    type: 'product',
    parentId: null,
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat-2',
    name: { vi: 'Phụ kiện bán lẻ', en: 'Retail Accessories' },
    slug: { vi: 'phu-kien-ban-le', en: 'retail-accessories' },
    type: 'product',
    parentId: null,
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat-3',
    name: { vi: 'Khuyến mãi', en: 'Promotions' },
    slug: { vi: 'khuyen-mai', en: 'promotions' },
    type: 'post',
    parentId: null,
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat-4',
    name: { vi: 'Tin tức & Hướng dẫn', en: 'News & Guides' },
    slug: { vi: 'tin-tuc-huong-dan', en: 'news-and-guides' },
    type: 'post',
    parentId: null,
    sortOrder: 2,
    active: true,
  },
];

export const INITIAL_PRODUCTS: ProductItem[] = [
  {
    id: 'prod-1',
    sku: 'ST-POS-01',
    name: {
      vi: 'Máy in hóa đơn nhiệt không dây Pro 80mm',
      en: 'Pro 80mm Wireless Thermal Receipt Printer',
    },
    slug: {
      vi: 'may-in-hoa-don-nhiet-pro-80mm',
      en: 'pro-80mm-wireless-thermal-printer',
    },
    description: {
      vi: '<p>Tốc độ in 260mm/s, hỗ trợ kết nối LAN, USB và Bluetooth, phù hợp cho quầy thu ngân mật độ cao.</p>',
      en: '<p>260mm/s print speed with LAN, USB, and Bluetooth connectivity built for high-volume counters.</p>',
    },
    categoryId: 'cat-1',
    categoryName: 'Thiết bị văn phòng',
    price: 2450000,
    compareAtPrice: 2890000,
    stock: 34,
    lowStockThreshold: 10,
    status: 'active',
    editorPreference: 'tiptap',
    updatedAt: '25/11/2026',
  },
  {
    id: 'prod-2',
    sku: 'ST-SCN-02',
    name: {
      vi: 'Đầu đọc mã vạch 2D cầm tay đa hướng',
      en: 'Omnidirectional 2D Handheld Barcode Scanner',
    },
    slug: {
      vi: 'dau-doc-ma-vach-2d-cam-tay',
      en: 'omnidirectional-2d-barcode-scanner',
    },
    description: {
      vi: '<p>Đọc nhanh mã QR, mã vạch trên màn hình điện thoại và tem nhãn mờ với chân đế tự động.</p>',
      en: '<p>Fast QR and 1D/2D scanning from screens and matte labels with auto-sense stand included.</p>',
    },
    categoryId: 'cat-1',
    categoryName: 'Thiết bị văn phòng',
    price: 1290000,
    compareAtPrice: 1490000,
    stock: 6,
    lowStockThreshold: 10,
    status: 'active',
    editorPreference: 'tiptap',
    updatedAt: '24/11/2026',
  },
  {
    id: 'prod-3',
    sku: 'ST-PAP-80',
    name: {
      vi: 'Thùng 50 cuộn giấy in nhiệt K80×45 tiêu chuẩn',
      en: 'Case of 50 Standard K80×45 Thermal Paper Rolls',
    },
    slug: {
      vi: 'thung-50-cuon-giay-in-nhiet-k80',
      en: 'case-50-k80-thermal-paper-rolls',
    },
    description: {
      vi: '<p>Giấy trắng mịn không bụi, bảo vệ đầu in nhiệt và giữ nét chữ rõ nét lâu dài.</p>',
      en: '<p>Lint-free high-brightness thermal rolls that protect printheads and retain sharp text.</p>',
    },
    categoryId: 'cat-2',
    categoryName: 'Phụ kiện bán lẻ',
    price: 380000,
    compareAtPrice: 420000,
    stock: 118,
    lowStockThreshold: 20,
    status: 'active',
    editorPreference: 'tinymce',
    updatedAt: '23/11/2026',
  },
  {
    id: 'prod-4',
    sku: 'ST-DRW-04',
    name: {
      vi: 'Ngăn kéo đựng tiền thép nguyên khối 5 ngăn kẹp',
      en: 'Heavy-Duty Steel Cash Drawer (5-Bill)',
    },
    slug: {
      vi: 'ngan-keo-dung-tien-5-ngan',
      en: 'heavy-duty-5-bill-cash-drawer',
    },
    description: {
      vi: '<p>Tự động bật mở khi in hóa đơn qua cổng RJ11, khóa cơ 3 chế độ an toàn.</p>',
      en: '<p>RJ11 auto-kick trigger with 3-position mechanical security lock.</p>',
    },
    categoryId: 'cat-1',
    categoryName: 'Thiết bị văn phòng',
    price: 950000,
    compareAtPrice: 1150000,
    stock: 0,
    lowStockThreshold: 5,
    status: 'out_of_stock',
    editorPreference: 'tiptap',
    updatedAt: '21/11/2026',
  },
];

export const INITIAL_ORDERS: OrderItem[] = [
  {
    id: 'ord-1',
    orderCode: 'DH-2611-4821',
    customerName: 'Nguyễn Minh Quân',
    customerPhone: '0908 421 890',
    customerEmail: 'quan.nm@cafemoi.vn',
    channel: 'pos',
    items: [
      {
        productId: 'prod-1',
        sku: 'ST-POS-01',
        productName: 'Máy in hóa đơn nhiệt không dây Pro 80mm',
        quantity: 2,
        unitPrice: 2450000,
        lineTotal: 4900000,
      },
      {
        productId: 'prod-3',
        sku: 'ST-PAP-80',
        productName: 'Thùng 50 cuộn giấy in nhiệt K80×45 tiêu chuẩn',
        quantity: 2,
        unitPrice: 380000,
        lineTotal: 760000,
      },
    ],
    subtotal: 5660000,
    discount: 160000,
    total: 5500000,
    paymentStatus: 'paid',
    status: 'completed',
    note: 'Giao kèm cáp LAN 2m và phiếu bảo hành.',
    createdAt: '25/11/2026',
  },
  {
    id: 'ord-2',
    orderCode: 'DH-2611-4820',
    customerName: 'Trần Thị Thu Hà',
    customerPhone: '0913 774 205',
    customerEmail: 'ha.tran@bepxanh.vn',
    channel: 'website',
    items: [
      {
        productId: 'prod-2',
        sku: 'ST-SCN-02',
        productName: 'Đầu đọc mã vạch 2D cầm tay đa hướng',
        quantity: 3,
        unitPrice: 1290000,
        lineTotal: 3870000,
      },
    ],
    subtotal: 3870000,
    discount: 0,
    total: 3870000,
    paymentStatus: 'unpaid',
    status: 'pending',
    note: 'Khách yêu cầu xuất hóa đơn VAT công ty.',
    createdAt: '25/11/2026',
  },
  {
    id: 'ord-3',
    orderCode: 'DH-2611-4817',
    customerName: 'Đại lý Minh Khang',
    customerPhone: '028 3899 1122',
    customerEmail: 'muahang@minhkhang.com.vn',
    channel: 'wholesale',
    items: [
      {
        productId: 'prod-3',
        sku: 'ST-PAP-80',
        productName: 'Thùng 50 cuộn giấy in nhiệt K80×45 tiêu chuẩn',
        quantity: 20,
        unitPrice: 380000,
        lineTotal: 7600000,
      },
    ],
    subtotal: 7600000,
    discount: 600000,
    total: 7000000,
    paymentStatus: 'paid',
    status: 'shipping',
    note: 'Gửi chành xe miền Tây trước 16h.',
    createdAt: '24/11/2026',
  },
];

export const INITIAL_CUSTOMERS: CustomerItem[] = [
  {
    id: 'cust-1',
    customerCode: 'KH-1042',
    name: 'Nguyễn Minh Quân',
    phone: '0908 421 890',
    email: 'quan.nm@cafemoi.vn',
    segment: 'vip',
    address: '82 Võ Văn Tần, Quận 3, TP. Hồ Chí Minh',
    totalOrders: 12,
    totalSpent: 34800000,
    note: 'Chuỗi 4 quán cà phê, thường đặt định kỳ đầu tháng.',
    active: true,
    createdAt: '10/08/2026',
  },
  {
    id: 'cust-2',
    customerCode: 'KH-1043',
    name: 'Trần Thị Thu Hà',
    phone: '0913 774 205',
    email: 'ha.tran@bepxanh.vn',
    segment: 'retail',
    address: '15 Phan Xích Long, Phú Nhuận, TP. Hồ Chí Minh',
    totalOrders: 3,
    totalSpent: 7650000,
    note: 'Cần xuất hóa đơn VAT điện tử sau mỗi đơn.',
    active: true,
    createdAt: '19/10/2026',
  },
  {
    id: 'cust-3',
    customerCode: 'KH-1044',
    name: 'Đại lý Minh Khang',
    phone: '028 3899 1122',
    email: 'muahang@minhkhang.com.vn',
    segment: 'wholesale',
    address: 'KCN Tân Bình, TP. Hồ Chí Minh',
    totalOrders: 28,
    totalSpent: 196500000,
    note: 'Đối tác phân phối khu vực miền Tây, chiết khấu bậc 2.',
    active: true,
    createdAt: '04/03/2026',
  },
];

export const INITIAL_SUPPLIERS: SupplierItem[] = [
  {
    id: 'sup-1',
    supplierCode: 'NCC-201',
    name: 'Công ty CP Thiết bị Bán lẻ Á Châu',
    contactName: 'Lê Hoàng Dũng',
    phone: '028 6255 4411',
    email: 'sales@achautech.vn',
    taxCode: '0311229944',
    address: '112 Cộng Hòa, Tân Bình, TP. Hồ Chí Minh',
    debtBalance: 14500000,
    note: 'Nhà phân phối máy in nhiệt và ngăn kéo thu ngân.',
    active: true,
  },
  {
    id: 'sup-2',
    supplierCode: 'NCC-202',
    name: 'Xưởng Giấy Nhiệt Thành Đạt',
    contactName: 'Phạm Thị Kim Oanh',
    phone: '0938 511 092',
    email: 'kinhdoanh@giaythanhdat.vn',
    taxCode: '0314887123',
    address: 'Khu Công nghiệp Sóng Thần, Bình Dương',
    debtBalance: 0,
    note: 'Giao trong 24h với đơn từ 50 thùng.',
    active: true,
  },
];

export const INITIAL_PURCHASE_ORDERS: PurchaseOrderItem[] = [
  {
    id: 'po-1',
    poCode: 'PN-2611-3108',
    supplierId: 'sup-1',
    supplierName: 'Công ty CP Thiết bị Bán lẻ Á Châu',
    items: [
      {
        productId: 'prod-2',
        sku: 'ST-SCN-02',
        productName: 'Đầu đọc mã vạch 2D cầm tay đa hướng',
        quantity: 15,
        unitCost: 890000,
        lineTotal: 13350000,
      },
      {
        productId: 'prod-4',
        sku: 'ST-DRW-04',
        productName: 'Ngăn kéo đựng tiền thép nguyên khối 5 ngăn kẹp',
        quantity: 10,
        unitCost: 620000,
        lineTotal: 6200000,
      },
    ],
    total: 19550000,
    status: 'ordered',
    receivedAt: null,
    note: 'Dự kiến giao kho Quận 3 sáng ngày mai.',
    createdAt: '25/11/2026',
  },
  {
    id: 'po-2',
    poCode: 'PN-2611-3094',
    supplierId: 'sup-2',
    supplierName: 'Xưởng Giấy Nhiệt Thành Đạt',
    items: [
      {
        productId: 'prod-3',
        sku: 'ST-PAP-80',
        productName: 'Thùng 50 cuộn giấy in nhiệt K80×45 tiêu chuẩn',
        quantity: 60,
        unitCost: 265000,
        lineTotal: 15900000,
      },
    ],
    total: 15900000,
    status: 'received',
    receivedAt: '22/11/2026',
    note: 'Đã kiểm đủ số lượng và nhập kho chính.',
    createdAt: '21/11/2026',
  },
];

export const INITIAL_FINANCE_TXS: FinanceTxItem[] = [
  {
    id: 'tx-1',
    txCode: 'PT-2611-8812',
    type: 'income',
    category: 'Thu bán hàng',
    amount: 5500000,
    paymentMethod: 'bank_transfer',
    referenceCode: 'DH-2611-4821',
    counterparty: 'Nguyễn Minh Quân',
    status: 'completed',
    note: 'Thanh toán chuyển khoản đơn POS.',
    txDate: '25/11/2026',
  },
  {
    id: 'tx-2',
    txCode: 'PT-2611-8809',
    type: 'income',
    category: 'Thu công nợ đại lý',
    amount: 7000000,
    paymentMethod: 'bank_transfer',
    referenceCode: 'DH-2611-4817',
    counterparty: 'Đại lý Minh Khang',
    status: 'completed',
    note: 'Đối soát lô hàng giấy in nhiệt tháng 11.',
    txDate: '24/11/2026',
  },
  {
    id: 'tx-3',
    txCode: 'PC-2611-4105',
    type: 'expense',
    category: 'Nhập hàng nhà cung cấp',
    amount: 15900000,
    paymentMethod: 'bank_transfer',
    referenceCode: 'PN-2611-3094',
    counterparty: 'Xưởng Giấy Nhiệt Thành Đạt',
    status: 'completed',
    note: 'Thanh toán phiếu nhập 60 thùng giấy K80.',
    txDate: '22/11/2026',
  },
  {
    id: 'tx-4',
    txCode: 'PC-2611-4102',
    type: 'expense',
    category: 'Chi phí vận hành & giao hàng',
    amount: 1850000,
    paymentMethod: 'cash',
    referenceCode: '',
    counterparty: 'Đơn vị vận chuyển nội thành',
    status: 'pending',
    note: 'Cước giao hàng tuần 3 tháng 11.',
    txDate: '23/11/2026',
  },
];

export const INITIAL_STAFF: StaffItem[] = [
  {
    id: 'stf-1',
    staffCode: 'NV-101',
    fullName: 'Nguyễn Minh Tuấn',
    department: 'Điều hành',
    position: 'Quản lý vận hành',
    phone: '0909 112 345',
    email: 'tuan.nm@sentuan.vn',
    baseSalary: 22000000,
    allowance: 2500000,
    workDays: 26,
    status: 'active',
    joinedAt: '15/01/2024',
    note: 'Phụ trách điều phối chung và đối tác đại lý.',
  },
  {
    id: 'stf-2',
    staffCode: 'NV-102',
    fullName: 'Trần Lan Anh',
    department: 'Kinh doanh',
    position: 'Chuyên viên chăm sóc khách hàng',
    phone: '0918 445 210',
    email: 'lananh@sentuan.vn',
    baseSalary: 13500000,
    allowance: 1200000,
    workDays: 25,
    status: 'active',
    joinedAt: '03/06/2024',
    note: 'Quản lý đơn hàng website và nội dung khuyến mãi.',
  },
  {
    id: 'stf-3',
    staffCode: 'NV-103',
    fullName: 'Phạm Hoàng Nam',
    department: 'Kho vận',
    position: 'Thủ kho kiêm giao nhận',
    phone: '0932 889 104',
    email: 'nam.ph@sentuan.vn',
    baseSalary: 11000000,
    allowance: 1500000,
    workDays: 26,
    status: 'active',
    joinedAt: '20/11/2024',
    note: 'Kiểm kê kho Quận 3 và điều phối giao hàng nội thành.',
  },
  {
    id: 'stf-4',
    staffCode: 'NV-104',
    fullName: 'Lê Ngọc Hân',
    department: 'Kế toán',
    position: 'Kế toán tổng hợp',
    phone: '0977 310 662',
    email: 'han.ln@sentuan.vn',
    baseSalary: 15000000,
    allowance: 1000000,
    workDays: 22,
    status: 'on_leave',
    joinedAt: '12/02/2025',
    note: 'Nghỉ phép 4 ngày trong tháng 11.',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'noti-1',
    title: 'Đơn hàng mới DH-2611-4820 chờ xác nhận',
    message: 'Khách hàng Trần Thị Thu Hà vừa đặt 3 đầu đọc mã vạch 2D qua Website.',
    category: 'order',
    severity: 'info',
    read: false,
    actor: 'Kênh Website',
    createdAt: '09:42 · 25/11',
  },
  {
    id: 'noti-2',
    title: 'Cảnh báo tồn kho thấp & hết hàng',
    message: 'Ngăn kéo đựng tiền ST-DRW-04 đã hết kho; Đầu đọc mã vạch ST-SCN-02 còn 6 sản phẩm.',
    category: 'inventory',
    severity: 'warning',
    read: false,
    actor: 'Cảnh báo kho',
    createdAt: '08:15 · 25/11',
  },
  {
    id: 'noti-3',
    title: 'Phiếu chi PC-2611-4102 đang chờ duyệt',
    message: 'Khoản cước vận chuyển nội thành 1.850.000 ₫ cần kế toán đối soát.',
    category: 'finance',
    severity: 'warning',
    read: false,
    actor: 'Lê Ngọc Hân',
    createdAt: '17:20 · 24/11',
  },
  {
    id: 'noti-4',
    title: 'Đã hoàn tất nhập kho phiếu PN-2611-3094',
    message: '60 thùng giấy in nhiệt K80×45 từ Xưởng Giấy Nhiệt Thành Đạt đã cộng vào tồn kho.',
    category: 'inventory',
    severity: 'success',
    read: true,
    actor: 'Phạm Hoàng Nam',
    createdAt: '14:05 · 22/11',
  },
];

export type MediaFolderKey =
  | 'products'
  | 'posts'
  | 'branding'
  | 'banners'
  | 'documents'
  | 'general';

export type MediaProviderKey = 'local' | 'link' | 'cloudinary' | 's3' | 'external';

export type MediaResourceTypeKey = 'image' | 'video' | 'audio' | 'document' | 'other';

export interface MediaProviderStatusDTO {
  key: MediaProviderKey;
  label: string;
  labelVi: string;
  configured: boolean;
  canUpload: boolean;
  canSync: boolean;
  detail: string;
  providerSettingsKey?: string;
}

export interface MediaAssetItem {
  id: string;
  name: string;
  url: string;
  provider?: MediaProviderKey;
  storageKey?: string;
  folder: MediaFolderKey;
  resourceType?: MediaResourceTypeKey;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  checksum?: string;
  originHost?: string;
  sourceNote?: string;
  isFavorite?: boolean;
  usageCount?: number;
  lastUsedAt?: string | null;
  providerMeta?: Record<string, unknown>;
  alt: LocalizedText;
  tags: string[];
  uploadedBy: string;
  createdAt: string;
}

export const INITIAL_MEDIA_ASSETS: MediaAssetItem[] = [
  {
    id: 'med-1',
    name: 'may-in-hoa-don-k80-pro.jpg',
    url: 'https://picsum.photos/seed/tm-pos-printer/1200/800',
    folder: 'products',
    mimeType: 'image/jpeg',
    sizeKb: 248,
    width: 1200,
    height: 800,
    alt: {
      vi: 'Máy in hóa đơn nhiệt K80 Pro tốc độ cao',
      en: 'High-speed K80 Pro thermal receipt printer',
    },
    tags: ['pos', 'k80', 'thiet-bi'],
    uploadedBy: 'Minh Tuấn',
    createdAt: '25/11/2026',
  },
  {
    id: 'med-2',
    name: 'dau-doc-ma-vach-2d.jpg',
    url: 'https://picsum.photos/seed/tm-barcode-2d/1200/800',
    folder: 'products',
    mimeType: 'image/jpeg',
    sizeKb: 194,
    width: 1200,
    height: 800,
    alt: {
      vi: 'Đầu đọc mã vạch 2D cầm tay đa hướng',
      en: 'Handheld omnidirectional 2D barcode scanner',
    },
    tags: ['scanner', '2d', 'ban-le'],
    uploadedBy: 'Lan Anh',
    createdAt: '24/11/2026',
  },
  {
    id: 'med-3',
    name: 'banner-uu-dai-cuoi-nam-2026.jpg',
    url: 'https://picsum.photos/seed/tm-year-end-banner/1600/900',
    folder: 'posts',
    mimeType: 'image/jpeg',
    sizeKb: 412,
    width: 1600,
    height: 900,
    alt: {
      vi: 'Banner chương trình ưu đãi doanh nghiệp cuối năm',
      en: 'Year-end enterprise promotional campaign banner',
    },
    tags: ['khuyen-mai', 'banner', '2026'],
    uploadedBy: 'Minh Tuấn',
    createdAt: '23/11/2026',
  },
  {
    id: 'med-4',
    name: 'showroom-quan-3-khai-truong.jpg',
    url: 'https://picsum.photos/seed/tm-showroom-q3/1400/900',
    folder: 'posts',
    mimeType: 'image/jpeg',
    sizeKb: 365,
    width: 1400,
    height: 900,
    alt: {
      vi: 'Không gian showroom chi nhánh Quận 3',
      en: 'District 3 showroom grand opening space',
    },
    tags: ['showroom', 'tin-tuc'],
    uploadedBy: 'Hoàng Nam',
    createdAt: '22/11/2026',
  },
  {
    id: 'med-5',
    name: 'sen-tuan-brand-cover.jpg',
    url: 'https://picsum.photos/seed/tm-brand-cover/1600/900',
    folder: 'branding',
    mimeType: 'image/jpeg',
    sizeKb: 286,
    width: 1600,
    height: 900,
    alt: {
      vi: 'Ảnh bìa nhận diện thương hiệu Sen Tuấn Commerce',
      en: 'Sen Tuan Commerce brand cover visual',
    },
    tags: ['thuong-hieu', 'cover'],
    uploadedBy: 'Minh Tuấn',
    createdAt: '20/11/2026',
  },
  {
    id: 'med-6',
    name: 'thung-giay-in-nhiet-k80.jpg',
    url: 'https://picsum.photos/seed/tm-thermal-paper/1200/800',
    folder: 'products',
    mimeType: 'image/jpeg',
    sizeKb: 210,
    width: 1200,
    height: 800,
    alt: {
      vi: 'Thùng 50 cuộn giấy in nhiệt K80x45',
      en: 'Box of 50 K80x45 thermal paper rolls',
    },
    tags: ['vat-tu', 'giay-in'],
    uploadedBy: 'Lan Anh',
    createdAt: '19/11/2026',
  },
];

export interface MenuGroupItem {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  position: string;
  sort: number;
  active: boolean;
}

export interface MenuNavItem {
  id: string;
  menuId?: string | null;
  location: 'header' | 'footer' | 'quick';
  label: LocalizedText;
  href: LocalizedText;
  linkType: 'internal' | 'category' | 'external';
  parentId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
}

export const INITIAL_MENU_ITEMS: MenuNavItem[] = [
  {
    id: 'menu-1',
    location: 'header',
    label: { vi: 'Trang chủ', en: 'Home' },
    href: { vi: '/', en: '/en' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 1,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-2',
    location: 'header',
    label: { vi: 'Sản phẩm', en: 'Products' },
    href: { vi: '/san-pham', en: '/en/products' },
    linkType: 'category',
    parentId: null,
    sortOrder: 2,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-3',
    location: 'header',
    label: { vi: 'Thiết bị POS', en: 'POS Hardware' },
    href: { vi: '/san-pham/thiet-bi-pos', en: '/en/products/pos-hardware' },
    linkType: 'category',
    parentId: 'menu-2',
    sortOrder: 3,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-4',
    location: 'header',
    label: { vi: 'Tin tức & Hướng dẫn', en: 'Articles & Guides' },
    href: { vi: '/bai-viet', en: '/en/articles' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 4,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-5',
    location: 'header',
    label: { vi: 'Liên hệ đại lý', en: 'Contact & Wholesale' },
    href: { vi: '/lien-he', en: '/en/contact' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 5,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-6',
    location: 'footer',
    label: { vi: 'Chính sách bảo hành', en: 'Warranty Policy' },
    href: { vi: '/chinh-sach-bao-hanh', en: '/en/warranty-policy' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 1,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-7',
    location: 'footer',
    label: { vi: 'Điều khoản sử dụng', en: 'Terms of Service' },
    href: { vi: '/dieu-khoan', en: '/en/terms' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 2,
    openInNewTab: false,
    active: true,
  },
  {
    id: 'menu-8',
    location: 'quick',
    label: { vi: 'Tra cứu đơn hàng', en: 'Track Order' },
    href: { vi: '/tra-cuu-don-hang', en: '/en/track-order' },
    linkType: 'internal',
    parentId: null,
    sortOrder: 1,
    openInNewTab: false,
    active: true,
  },
];

export interface AuditLogItem {
  id: string;
  module: 'orders' | 'products' | 'finance' | 'content' | 'menus' | 'staff' | 'settings';
  action: string;
  summary: string;
  actor: string;
  targetCode: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export const INITIAL_AUDIT_LOGS: AuditLogItem[] = [
  {
    id: 'aud-1',
    module: 'settings',
    action: 'Cập nhật cấu hình tiền tệ & thuế',
    summary: 'Đã cập nhật cấu hình thuế GTGT 8% (giá đã gồm thuế) và tỷ giá USD/EUR.',
    actor: 'Minh Tuấn',
    targetCode: 'CFG-FINANCE',
    severity: 'warning',
    createdAt: '25/11/2026 · 16:40',
  },
  {
    id: 'aud-2',
    module: 'orders',
    action: 'Xác nhận đơn hàng tại quầy',
    summary: 'Hoàn tất thanh toán đơn hàng DH-2611-4821 trị giá 3.490.000 ₫ và tự động trừ kho.',
    actor: 'Minh Tuấn',
    targetCode: 'DH-2611-4821',
    severity: 'info',
    createdAt: '25/11/2026 · 14:15',
  },
  {
    id: 'aud-3',
    module: 'products',
    action: 'Nhập kho hàng hóa',
    summary: 'Xác nhận nhận 60 thùng giấy in nhiệt K80×45 từ phiếu nhập PN-2611-3094.',
    actor: 'Phạm Hoàng Nam',
    targetCode: 'PN-2611-3094',
    severity: 'info',
    createdAt: '24/11/2026 · 11:30',
  },
  {
    id: 'aud-4',
    module: 'finance',
    action: 'Tạo phiếu chi chờ duyệt',
    summary: 'Ghi nhận khoản cước vận chuyển nội thành 1.850.000 ₫ chờ kế toán đối soát.',
    actor: 'Lê Ngọc Hân',
    targetCode: 'PC-2611-4102',
    severity: 'warning',
    createdAt: '24/11/2026 · 10:05',
  },
  {
    id: 'aud-5',
    module: 'content',
    action: 'Xuất bản bài viết song ngữ',
    summary: 'Đã xuất bản bài viết "Chương trình ưu đãi mùa cuối năm" cho VI và EN.',
    actor: 'Lan Anh',
    targetCode: 'post-1',
    severity: 'info',
    createdAt: '23/11/2026 · 16:22',
  },
];

export interface WarehouseItem {
  id: string;
  code: string;
  name: string;
  branchType: 'main' | 'branch' | 'retail';
  address: string;
  manager: string;
  phone: string;
  active: boolean;
  isDefault: boolean;
}

export const INITIAL_WAREHOUSES: WarehouseItem[] = [
  {
    id: 'wh-1',
    code: 'KHO-HCM',
    name: 'Kho Tổng TP. Hồ Chí Minh',
    branchType: 'main',
    address: '214 Nguyễn Thị Minh Khai, Quận 3, TP. HCM',
    manager: 'Phạm Hoàng Nam',
    phone: '028 7300 8899',
    active: true,
    isDefault: true,
  },
  {
    id: 'wh-2',
    code: 'KHO-HN',
    name: 'Kho Chi Nhánh Hà Nội',
    branchType: 'branch',
    address: '88 Duy Tân, Quận Cầu Giấy, Hà Nội',
    manager: 'Trần Quang Huy',
    phone: '024 7300 6622',
    active: true,
    isDefault: false,
  },
  {
    id: 'wh-3',
    code: 'CH-Q3',
    name: 'Showroom & Quầy POS Quận 3',
    branchType: 'retail',
    address: '214A Nguyễn Thị Minh Khai, Quận 3, TP. HCM',
    manager: 'Nguyễn Lan Anh',
    phone: '0909 412 889',
    active: true,
    isDefault: false,
  },
];

export interface StockMovementItem {
  id: string;
  movementCode: string;
  type: 'import' | 'export' | 'transfer' | 'adjust';
  productId: string;
  productSku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  quantityDelta: number;
  balanceAfter: number;
  referenceCode: string;
  note: string;
  actor: string;
  createdAt: string;
}

export const INITIAL_STOCK_MOVEMENTS: StockMovementItem[] = [
  {
    id: 'mov-1',
    movementCode: 'NK-2611-0142',
    type: 'import',
    productId: 'prod-3',
    productSku: 'ST-PPR-03',
    productName: 'Thùng 50 cuộn giấy in nhiệt K80×45',
    warehouseId: 'wh-1',
    warehouseName: 'Kho Tổng TP. Hồ Chí Minh',
    toWarehouseId: '',
    toWarehouseName: '',
    quantityDelta: 60,
    balanceAfter: 142,
    referenceCode: 'PN-2611-3094',
    note: 'Nhập hàng định kỳ từ Xưởng Giấy Nhiệt Thành Đạt',
    actor: 'Phạm Hoàng Nam',
    createdAt: '25/11/2026 · 09:15',
  },
  {
    id: 'mov-2',
    movementCode: 'XK-2611-0139',
    type: 'export',
    productId: 'prod-1',
    productSku: 'ST-PRN-01',
    productName: 'Máy in hóa đơn nhiệt K80 Pro',
    warehouseId: 'wh-3',
    warehouseName: 'Showroom & Quầy POS Quận 3',
    toWarehouseId: '',
    toWarehouseName: '',
    quantityDelta: -2,
    balanceAfter: 34,
    referenceCode: 'DH-2611-4821',
    note: 'Xuất bán lẻ đơn hàng tại quầy',
    actor: 'Minh Tuấn',
    createdAt: '25/11/2026 · 08:40',
  },
  {
    id: 'mov-3',
    movementCode: 'CK-2611-0135',
    type: 'transfer',
    productId: 'prod-2',
    productSku: 'ST-SCN-02',
    productName: 'Đầu đọc mã vạch 2D cầm tay',
    warehouseId: 'wh-1',
    warehouseName: 'Kho Tổng TP. Hồ Chí Minh',
    toWarehouseId: 'wh-2',
    toWarehouseName: 'Kho Chi Nhánh Hà Nội',
    quantityDelta: 5,
    balanceAfter: 6,
    referenceCode: 'DC-2611-018',
    note: 'Điều chuyển bổ sung hàng trưng bày chi nhánh miền Bắc',
    actor: 'Phạm Hoàng Nam',
    createdAt: '24/11/2026 · 15:20',
  },
  {
    id: 'mov-4',
    movementCode: 'KK-2611-0128',
    type: 'adjust',
    productId: 'prod-4',
    productSku: 'ST-DRW-04',
    productName: 'Ngăn kéo đựng tiền thép 5 ngăn',
    warehouseId: 'wh-1',
    warehouseName: 'Kho Tổng TP. Hồ Chí Minh',
    toWarehouseId: '',
    toWarehouseName: '',
    quantityDelta: -1,
    balanceAfter: 0,
    referenceCode: 'KK-T11-2026',
    note: 'Điều chỉnh sau kiểm kê định kỳ cuối tháng (1 bộ lỗi khóa)',
    actor: 'Lê Ngọc Hân',
    createdAt: '23/11/2026 · 17:10',
  },
];

export interface StaticPageItem {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  body: LocalizedText;
  seoTitle: LocalizedText;
  seoDescription: LocalizedText;
  template: 'standard' | 'landing' | 'policy' | 'contact';
  status: 'published' | 'draft';
  editorPreference: 'tiptap' | 'tinymce';
  showInSitemap: boolean;
  author: string;
  updatedAt: string;
}

export const INITIAL_STATIC_PAGES: StaticPageItem[] = [
  {
    id: 'page-1',
    title: {
      vi: 'Giới thiệu về Sen Tuấn Commerce',
      en: 'About Sen Tuan Commerce',
    },
    slug: {
      vi: 'gioi-thieu',
      en: 'about-us',
    },
    body: {
      vi: '<h2>Hành trình đồng hành cùng doanh nghiệp bán lẻ</h2><p>Sen Tuấn Commerce cung cấp trọn bộ thiết bị bán hàng POS, vật tư tiêu hao và giải pháp vận hành đa chi nhánh với tiêu chuẩn bảo hành minh bạch.</p>',
      en: '<h2>Empowering modern retail businesses</h2><p>Sen Tuan Commerce delivers reliable POS hardware, consumables, and multi-branch commerce solutions backed by transparent warranty coverage.</p>',
    },
    seoTitle: {
      vi: 'Giới thiệu | Sen Tuấn Commerce',
      en: 'About Us | Sen Tuan Commerce',
    },
    seoDescription: {
      vi: 'Tìm hiểu sứ mệnh, năng lực cung ứng thiết bị bán lẻ và mạng lưới chi nhánh của Sen Tuấn Commerce.',
      en: 'Discover our mission, retail hardware expertise, and nationwide distribution network.',
    },
    template: 'landing',
    status: 'published',
    editorPreference: 'tiptap',
    showInSitemap: true,
    author: 'Minh Tuấn',
    updatedAt: '25/11/2026',
  },
  {
    id: 'page-2',
    title: {
      vi: 'Chính sách bảo hành & đổi mới',
      en: 'Warranty & Replacement Policy',
    },
    slug: {
      vi: 'chinh-sach-bao-hanh',
      en: 'warranty-policy',
    },
    body: {
      vi: '<h2>Điều kiện bảo hành chính hãng</h2><p>Tất cả thiết bị phần cứng được bảo hành 12–24 tháng và hỗ trợ 1 đổi 1 trong 30 ngày đầu nếu phát sinh lỗi từ nhà sản xuất.</p>',
      en: '<h2>Official warranty coverage</h2><p>All hardware devices include 12–24 months warranty with 30-day direct replacement for manufacturing defects.</p>',
    },
    seoTitle: {
      vi: 'Chính sách bảo hành | Sen Tuấn Commerce',
      en: 'Warranty Policy | Sen Tuan Commerce',
    },
    seoDescription: {
      vi: 'Quy định tiếp nhận bảo hành, thời hạn đổi mới và trung tâm hỗ trợ kỹ thuật trên toàn quốc.',
      en: 'Warranty terms, replacement window, and technical support center locations.',
    },
    template: 'policy',
    status: 'published',
    editorPreference: 'tinymce',
    showInSitemap: true,
    author: 'Lan Anh',
    updatedAt: '24/11/2026',
  },
  {
    id: 'page-3',
    title: {
      vi: 'Liên hệ & Đăng ký đại lý',
      en: 'Contact & Wholesale Inquiry',
    },
    slug: {
      vi: 'lien-he',
      en: 'contact',
    },
    body: {
      vi: '<p>Liên hệ hotline 028 7300 8899 hoặc ghé trực tiếp Showroom Quận 3 để trải nghiệm thiết bị và nhận báo giá chiết khấu đại lý.</p>',
      en: '<p>Call 028 7300 8899 or visit our District 3 Showroom for product demos and wholesale quotes.</p>',
    },
    seoTitle: {
      vi: 'Liên hệ đại lý & hỗ trợ | Sen Tuấn Commerce',
      en: 'Contact & Wholesale | Sen Tuan Commerce',
    },
    seoDescription: {
      vi: 'Thông tin địa chỉ showroom, hotline tư vấn kỹ thuật và chính sách hợp tác phân phối.',
      en: 'Showroom locations, technical support hotline, and distributor partnership inquiries.',
    },
    template: 'contact',
    status: 'published',
    editorPreference: 'tiptap',
    showInSitemap: true,
    author: 'Minh Tuấn',
    updatedAt: '22/11/2026',
  },
  {
    id: 'page-4',
    title: {
      vi: 'Trang ưu đãi Black Friday 2026 (Bản nháp)',
      en: 'Black Friday 2026 Campaign Landing (Draft)',
    },
    slug: {
      vi: 'uu-dai-black-friday-2026',
      en: 'black-friday-2026',
    },
    body: {
      vi: '<p>Nội dung chiến dịch khuyến mãi đang trong giai đoạn duyệt giá combo thiết bị POS.</p>',
      en: '<p>Promotional POS hardware bundle campaign currently pending final pricing approval.</p>',
    },
    seoTitle: {
      vi: 'Ưu đãi Black Friday 2026',
      en: 'Black Friday 2026 Deals',
    },
    seoDescription: {
      vi: 'Giảm đến 20% combo thiết bị bán lẻ POS.',
      en: 'Save up to 20% on complete retail POS bundles.',
    },
    template: 'landing',
    status: 'draft',
    editorPreference: 'tinymce',
    showInSitemap: false,
    author: 'Hoàng Nam',
    updatedAt: '25/11/2026',
  },
];

export interface PromotionItem {
  id: string;
  code: string;
  name: string;
  discountType: 'percent' | 'fixed' | 'free_shipping';
  discountValue: number;
  maxDiscount: number;
  minOrderValue: number;
  channel: 'all' | 'pos' | 'website' | 'wholesale';
  maxUses: number;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  status: 'active' | 'scheduled' | 'paused' | 'expired';
  note: string;
}

export function computeVoucherDiscount(promo: PromotionItem, subtotal: number): number {
  if (promo.status !== 'active') return 0;
  if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return 0;
  if (subtotal < promo.minOrderValue) return 0;
  if (promo.discountType === 'free_shipping') return 0;
  if (promo.discountType === 'fixed') {
    return Math.min(subtotal, Math.max(0, promo.discountValue));
  }
  const raw = Math.round((subtotal * promo.discountValue) / 100);
  if (promo.maxDiscount > 0) {
    return Math.min(subtotal, Math.min(raw, promo.maxDiscount));
  }
  return Math.min(subtotal, raw);
}

export const INITIAL_PROMOTIONS: PromotionItem[] = [
  {
    id: 'promo-1',
    code: 'WELCOME10',
    name: 'Giảm 10% cho đơn thiết bị POS đầu tiên',
    discountType: 'percent',
    discountValue: 10,
    maxDiscount: 500000,
    minOrderValue: 1500000,
    channel: 'all',
    maxUses: 200,
    usedCount: 68,
    startsAt: '01/11/2026',
    endsAt: '31/12/2026',
    status: 'active',
    note: 'Áp dụng tại quầy POS và đơn đặt hàng website.',
  },
  {
    id: 'promo-2',
    code: 'GIAM250K',
    name: 'Ưu đãi trực tiếp 250.000 ₫ đơn từ 3 triệu',
    discountType: 'fixed',
    discountValue: 250000,
    maxDiscount: 250000,
    minOrderValue: 3000000,
    channel: 'pos',
    maxUses: 150,
    usedCount: 41,
    startsAt: '15/11/2026',
    endsAt: '15/12/2026',
    status: 'active',
    note: 'Dành riêng cho khách thanh toán trực tiếp tại showroom.',
  },
  {
    id: 'promo-3',
    code: 'DAILY8',
    name: 'Chiết khấu đại lý 8% đơn sỉ cuối năm',
    discountType: 'percent',
    discountValue: 8,
    maxDiscount: 5000000,
    minOrderValue: 10000000,
    channel: 'wholesale',
    maxUses: 50,
    usedCount: 14,
    startsAt: '01/12/2026',
    endsAt: '31/12/2026',
    status: 'scheduled',
    note: 'Tự động kích hoạt đầu tháng 12 cho nhóm đối tác phân phối.',
  },
  {
    id: 'promo-4',
    code: 'FREESHIPHN',
    name: 'Miễn phí giao nhanh nội thành',
    discountType: 'free_shipping',
    discountValue: 0,
    maxDiscount: 0,
    minOrderValue: 800000,
    channel: 'website',
    maxUses: 300,
    usedCount: 189,
    startsAt: '01/10/2026',
    endsAt: '30/11/2026',
    status: 'paused',
    note: 'Tạm dừng để rà soát biểu phí vận chuyển mùa cao điểm.',
  },
];

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export const PERMISSION_MODULES = [
  'orders',
  'shipping',
  'pos',
  'products',
  'inventory',
  'customers',
  'promotions',
  'purchasing',
  'finance',
  'staff',
  'content',
  'settings',
] as const;

export type PermissionModuleKey = (typeof PERMISSION_MODULES)[number];

export interface RoleItem {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  memberCount: number;
  permissions: Record<string, PermissionAction[]>;
}

const FULL_PERMS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'export'];

export const INITIAL_ROLES: RoleItem[] = [
  {
    id: 'role-1',
    code: 'super_admin',
    name: 'Quản trị toàn hệ thống',
    description: 'Toàn quyền vận hành thương mại, kho, tài chính, nhân sự và cấu hình hệ thống.',
    isSystem: true,
    memberCount: 2,
    permissions: Object.fromEntries(PERMISSION_MODULES.map((m) => [m, [...FULL_PERMS]])),
  },
  {
    id: 'role-2',
    code: 'store_manager',
    name: 'Quản lý cửa hàng',
    description: 'Quản lý đơn hàng, quầy POS, tồn kho, khuyến mãi và theo dõi khách hàng.',
    isSystem: false,
    memberCount: 3,
    permissions: {
      orders: ['view', 'create', 'edit', 'export'],
      pos: ['view', 'create', 'edit'],
      products: ['view', 'create', 'edit'],
      inventory: ['view', 'create', 'export'],
      customers: ['view', 'create', 'edit'],
      promotions: ['view', 'create', 'edit'],
      purchasing: ['view', 'create'],
      finance: ['view'],
      staff: ['view'],
      content: ['view'],
      settings: ['view'],
    },
  },
  {
    id: 'role-3',
    code: 'cashier',
    name: 'Thu ngân tại quầy',
    description: 'Tạo đơn bán lẻ POS, tra cứu sản phẩm, áp dụng mã giảm giá và xem đơn trong ngày.',
    isSystem: false,
    memberCount: 5,
    permissions: {
      orders: ['view', 'create'],
      pos: ['view', 'create'],
      products: ['view'],
      inventory: ['view'],
      customers: ['view', 'create'],
      promotions: ['view'],
      purchasing: [],
      finance: [],
      staff: [],
      content: [],
      settings: [],
    },
  },
  {
    id: 'role-4',
    code: 'accountant',
    name: 'Kế toán & Công nợ',
    description: 'Quản lý thu chi, đối soát đơn hàng, chứng từ nhập kho và tính lương nhân sự.',
    isSystem: false,
    memberCount: 2,
    permissions: {
      orders: ['view', 'export'],
      pos: ['view'],
      products: ['view'],
      inventory: ['view', 'export'],
      customers: ['view'],
      promotions: ['view'],
      purchasing: ['view', 'edit', 'export'],
      finance: ['view', 'create', 'edit', 'export'],
      staff: ['view', 'edit', 'export'],
      content: [],
      settings: ['view'],
    },
  },
  {
    id: 'role-5',
    code: 'content_editor',
    name: 'Biên tập nội dung',
    description: 'Soạn thảo bài viết đa ngôn ngữ, trang tĩnh SEO, danh mục, menu và thư viện ảnh.',
    isSystem: false,
    memberCount: 2,
    permissions: {
      orders: [],
      pos: [],
      products: ['view', 'edit'],
      inventory: [],
      customers: [],
      promotions: ['view'],
      purchasing: [],
      finance: [],
      staff: [],
      content: ['view', 'create', 'edit', 'export'],
      settings: [],
    },
  },
];

export interface InquiryItem {
  id: string;
  ticketCode: string;
  type: 'contact' | 'wholesale' | 'warranty' | 'support';
  customerName: string;
  phone: string;
  email: string;
  company: string;
  subject: string;
  message: string;
  priority: 'normal' | 'high' | 'urgent';
  status: 'new' | 'in_progress' | 'resolved' | 'archived';
  assignee: string;
  internalNote: string;
  source: 'website' | 'portal' | 'hotline';
  createdAt: string;
}

export const INITIAL_INQUIRIES: InquiryItem[] = [
  {
    id: 'inq-1',
    ticketCode: 'YC-2611-0104',
    type: 'wholesale',
    customerName: 'Nguyễn Thanh Hải',
    phone: '0918 445 772',
    email: 'hai.nguyen@minhphatmart.vn',
    company: 'Hệ thống Siêu thị Minh Phát',
    subject: 'Báo giá đại lý 25 bộ máy in hóa đơn K80 Pro & đầu đọc 2D',
    message:
      'Chúng tôi đang mở rộng 8 chi nhánh mới tại Bình Dương và Đồng Nai, cần báo giá chiết khấu B2B và lịch lắp đặt trong tuần đầu tháng 12.',
    priority: 'urgent',
    status: 'new',
    assignee: 'Minh Tuấn',
    internalNote: '',
    source: 'website',
    createdAt: '25/11/2026 · 10:25',
  },
  {
    id: 'inq-2',
    ticketCode: 'YC-2611-0102',
    type: 'warranty',
    customerName: 'Trần Thị Mai Hương',
    phone: '0903 778 214',
    email: 'huong.tran@cafevuon.vn',
    company: 'Chuỗi Cà phê Vườn Xanh',
    subject: 'Yêu cầu kiểm tra bảo hành dao cắt giấy máy in K80',
    message:
      'Máy in mã đơn DH-2610-3912 mua tháng 10 đôi lúc cắt giấy chưa đứt hoàn toàn, mong kỹ thuật hỗ trợ kiểm tra bảo hành tại Quận 3.',
    priority: 'high',
    status: 'in_progress',
    assignee: 'Phạm Hoàng Nam',
    internalNote: 'Đã hẹn khách mang thiết bị sang showroom chiều 25/11 để vệ sinh và thay cụm dao.',
    source: 'portal',
    createdAt: '24/11/2026 · 15:40',
  },
  {
    id: 'inq-3',
    ticketCode: 'YC-2611-0098',
    type: 'contact',
    customerName: 'Lê Minh Khôi',
    phone: '0987 112 650',
    email: 'khoile@bepnha.vn',
    company: 'Bếp Nhà Quán',
    subject: 'Tư vấn gói giấy in nhiệt K80 giao định kỳ hàng tháng',
    message:
      'Quán sử dụng khoảng 4 thùng giấy K80 mỗi tháng, muốn hỏi chính sách giao định kỳ và xuất hóa đơn VAT cuối tháng.',
    priority: 'normal',
    status: 'resolved',
    assignee: 'Nguyễn Lan Anh',
    internalNote: 'Đã gửi bảng giá gói định kỳ qua email và tạo tài khoản khách hàng B2B.',
    source: 'hotline',
    createdAt: '23/11/2026 · 09:15',
  },
];

// --- Phase 5: Shipping, Dashboard Analytics, Finance Debts & HR Attendance/Payroll ---

export interface ShippingCarrierItem {
  id: string;
  code: string;
  title: string;
  logo: string;
  environment: 'sandbox' | 'production';
  isConnected: boolean;
  isActive: boolean;
  isDefault: boolean;
  rateCard: {
    baseFee: number;
    perKgFee: number;
    codFeePercent: number;
    freeShipThreshold: number;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
  };
  settings: {
    defaultServiceCode: string;
    payer: 'shop' | 'customer';
    autoCompleteOrderOnDelivered: boolean;
    defaultNote: string;
  };
  credentialsMeta: {
    username: string;
    appId: string;
    customerCode: string;
    hasPassword: boolean;
    hasAppSecret: boolean;
    hasAccessToken: boolean;
    hasWebhookSecret: boolean;
    accessTokenMasked: string;
    webhookSecretMasked: string;
  };
  webhookUrlPath: string;
  updatedAt: string;
}

export interface ShippingFeeQuoteItem {
  carrierId: string;
  carrierCode: string;
  carrierTitle: string;
  isDefault: boolean;
  freightFee: number;
  codFee: number;
  totalFee: number;
  freeShipApplied: boolean;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
}

export type ShipmentStatus =
  | 'draft'
  | 'ready_to_pick'
  | 'picking'
  | 'picked'
  | 'delivering'
  | 'delivered'
  | 'delivery_failed'
  | 'returning'
  | 'returned'
  | 'cancelled';

export interface ShipmentTrackingLogItem {
  timestamp: string;
  timeLabel: string;
  status: ShipmentStatus;
  rawStatus: string;
  location: string;
  description: string;
  source: 'manual' | 'webhook';
}

export interface ShipmentItem {
  id: string;
  code: string;
  orderId: string;
  orderCode: string;
  carrierCode: string;
  carrierName: string;
  trackingNumber: string;
  status: ShipmentStatus;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  weight: number;
  codAmount: number;
  shippingFee: number;
  payer: 'shop' | 'customer';
  note: string;
  trackingLogs: ShipmentTrackingLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardAnalyticsSeriesPoint {
  label: string;
  revenue: number;
  revenueMillions: number;
  orders: number;
}

export interface DashboardAnalyticsData {
  connected: boolean;
  series7d: DashboardAnalyticsSeriesPoint[];
  series30d: DashboardAnalyticsSeriesPoint[];
  summary: {
    revenue7d: number;
    revenue30d: number;
    orders7d: number;
    orders30d: number;
    income30d: number;
    expense30d: number;
    netCashflow30d: number;
    receivablesTotal: number;
    payablesTotal: number;
    activeShipments: number;
  };
}

export interface FinanceReceivableItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  total: number;
  paidAmount: number;
  remaining: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: string;
  createdAt: string;
}

export interface FinancePayableItem {
  id: string;
  supplierCode: string;
  name: string;
  contactName: string;
  phone: string;
  debtBalance: number;
}

export interface FinanceDebtsData {
  connected: boolean;
  receivables: FinanceReceivableItem[];
  payables: FinancePayableItem[];
  summary: {
    totalReceivables: number;
    totalPayables: number;
    netPosition: number;
    receivableCount: number;
    payableCount: number;
  };
}

export interface AttendanceItem {
  id: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  warehouseId: string;
  warehouseName: string;
  date: string;
  shift: 'morning' | 'afternoon' | 'full';
  checkIn: string;
  checkOut: string;
  status: 'present' | 'late' | 'half_day' | 'leave_paid' | 'leave_unpaid' | 'absent';
  workUnits: number;
  note: string;
}

export interface PayrollItem {
  id: string;
  code: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  position: string;
  month: number;
  year: number;
  baseSalary: number;
  standardWorkDays: number;
  actualWorkDays: number;
  allowancesTotal: number;
  bonus: number;
  deduction: number;
  netSalary: number;
  status: 'draft' | 'locked' | 'paid';
  paidAt: string;
  financeTxId: string;
  financeTxCode: string;
  note: string;
}







