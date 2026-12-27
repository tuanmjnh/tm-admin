import 'server-only';
import type { SeedIndustryId } from '@/lib/seedCatalog';
import { SHOWCASE_MULTI_CATEGORY_PACK } from './showcaseData';

export interface SeedCategoryTemplate {
  type: 'product' | 'post';
  vi: string;
  en: string;
  slugVi: string;
  slugEn: string;
  /** Optional parent category `slugVi` (same `type`) to build 1–3 level category trees */
  parentSlugVi?: string;
  /** Exact key in CURATED_DEMO_IMAGES for deterministic accurate category thumbnail */
  imageKey?: string;
}

export interface SeedProductTemplate {
  skuPrefix: string;
  uom: string;
  categorySlugVi: string;
  categoryNameVi: string;
  vi: string;
  en: string;
  slugVi: string;
  slugEn: string;
  descVi: string;
  descEn: string;
  price: number;
  compareAtPrice: number;
  costPrice: number;
  tags: string[];
  /** Exact primary image key in CURATED_DEMO_IMAGES */
  imageKey?: string;
  /** Optional additional verified keys from CURATED_DEMO_IMAGES belonging strictly to this product */
  galleryKeys?: string[];
}

export interface SeedSupplierTemplate {
  code: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  taxCode: string;
  address: string;
  debtBalance: number;
  note: string;
}

export interface SeedPostTemplate {
  titleVi: string;
  titleEn: string;
  slugVi: string;
  slugEn: string;
  excerptVi: string;
  excerptEn: string;
  bodyVi: string;
  bodyEn: string;
  category: string;
  tags: string[];
  /** Exact primary image key in CURATED_DEMO_IMAGES */
  imageKey?: string;
  /** Optional additional verified keys from CURATED_DEMO_IMAGES belonging strictly to this post */
  galleryKeys?: string[];
}

export interface SeedIndustryPack {
  brandName: string;
  legalName: string;
  website: string;
  email: string;
  hotline: string;
  address: string;
  categories: SeedCategoryTemplate[];
  products: SeedProductTemplate[];
  suppliers: SeedSupplierTemplate[];
  posts: SeedPostTemplate[];
  inquirySubject: string;
  inquiryMessage: string;
}

/**
 * Deterministic Mulberry32 PRNG so a given `seedNumber` always generates
 * consistent, repeatable business records across runs and environments.
 */
export function createSeededRng(seedNumber: number): () => number {
  let state = (Math.floor(seedNumber) || 2026) >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickOne<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export const VIETNAMESE_CUSTOMERS_POOL = [
  { name: 'Công ty Cổ phần Công nghệ Sáng Tạo Việt', phone: '0908 112 233', email: 'procurement@sangtaoviet.vn', segment: 'wholesale' as const, address: 'Tầng 12, Quận 10, TP.HCM' },
  { name: 'Nguyễn Minh Quân', phone: '0918 445 566', email: 'minhquan.dev@example.com', segment: 'vip' as const, address: '88 Nguyễn Huệ, Quận 1, TP.HCM' },
  { name: 'Trần Thị Mỹ Duyên', phone: '0938 776 655', email: 'myduyen.tran@example.com', segment: 'retail' as const, address: '214 Phan Xích Long, Phú Nhuận, TP.HCM' },
  { name: 'Studio Thiết kế Kiến trúc Bắc Hà', phone: '0989 221 100', email: 'ops@bachastudio.vn', segment: 'wholesale' as const, address: '68 Lê Văn Lương, Thanh Xuân, Hà Nội' },
  { name: 'Lê Hoàng Phúc', phone: '0977 334 455', email: 'hoangphuc.le@example.com', segment: 'retail' as const, address: '15 Bạch Đằng, Hải Châu, Đà Nẵng' },
  { name: 'Phạm Quỳnh Anh', phone: '0903 612 789', email: 'quynhanh.pham@example.com', segment: 'vip' as const, address: '102 Võ Văn Tần, Quận 3, TP.HCM' },
  { name: 'Công ty TNHH Thương mại Nam Phương', phone: '028 3910 8822', email: 'purchasing@namphuong.vn', segment: 'wholesale' as const, address: 'KĐT Sala, TP. Thủ Đức, TP.HCM' },
  { name: 'Võ Thành Đạt', phone: '0915 808 909', email: 'thanhdat.vo@example.com', segment: 'retail' as const, address: '45 Lý Tự Trọng, Cần Thơ' },
  { name: 'Đỗ Ngọc Hân', phone: '0966 234 567', email: 'ngochan.do@example.com', segment: 'vip' as const, address: '29 Bà Triệu, Hoàn Kiếm, Hà Nội' },
  { name: 'Bùi Đức Anh', phone: '0944 789 012', email: 'ducanh.bui@example.com', segment: 'retail' as const, address: '77 Nguyễn Văn Cừ, Long Biên, Hà Nội' },
  { name: 'Hoàng Gia Hưng', phone: '0902 555 888', email: 'hung.hoang@fintechvn.com', segment: 'wholesale' as const, address: 'Thảo Điền, TP. Thủ Đức, TP.HCM' },
  { name: 'Ngô Thị Khánh Linh', phone: '0933 414 515', email: 'khanhlinh.ngo@example.com', segment: 'retail' as const, address: '19 Trần Phú, Nha Trang' },
  { name: 'Trịnh Công Sơn', phone: '0981 909 123', email: 'congson.trinh@example.com', segment: 'vip' as const, address: '54 Lê Lợi, TP. Huế' },
  { name: 'Huỳnh Tấn Phát', phone: '0907 321 654', email: 'tanphat.huynh@example.com', segment: 'retail' as const, address: '120 CMT8, Biên Hòa, Đồng Nai' },
  { name: 'Công ty Cổ phần Logistics Đông Nam', phone: '028 3775 2468', email: 'supply@dongnamlogistics.vn', segment: 'wholesale' as const, address: 'Quận 7, TP.HCM' },
] as const;

export const INDUSTRY_PACKS: Record<SeedIndustryId, SeedIndustryPack> = {
  office_tech: {
    brandName: 'TM Admin',
    legalName: 'Công ty TNHH Giải pháp TM Admin',
    website: 'https://tm-admin.local',
    email: 'contact@tm-admin.local',
    hotline: '1900 6868',
    address: '268 Lý Thường Kiệt, Quận 10, TP. Hồ Chí Minh',
    categories: [
      // Product categories (1–3 levels)
      { type: 'product', vi: 'Thiết bị văn phòng', en: 'Office Equipment', slugVi: 'thiet-bi-van-phong', slugEn: 'office-equipment', imageKey: 'monitor' },
      { type: 'product', vi: 'Màn hình & Hiển thị', en: 'Monitors & Displays', slugVi: 'man-hinh-hien-thi', slugEn: 'monitors-displays', parentSlugVi: 'thiet-bi-van-phong', imageKey: 'monitor-2' },
      { type: 'product', vi: 'Màn hình 4K Đồ họa', en: '4K Creator Monitors', slugVi: 'man-hinh-4k-do-hoa', slugEn: '4k-creator-monitors', parentSlugVi: 'man-hinh-hien-thi', imageKey: 'monitor' },
      { type: 'product', vi: 'Máy in & Thiết bị mã vạch', en: 'Printers & Barcode', slugVi: 'may-in-ma-vach', slugEn: 'printers-barcode', parentSlugVi: 'thiet-bi-van-phong', imageKey: 'printer' },
      { type: 'product', vi: 'Máy in nhiệt A6', en: 'Thermal A6 Printers', slugVi: 'may-in-nhiet-a6', slugEn: 'thermal-a6-printers', parentSlugVi: 'may-in-ma-vach', imageKey: 'printer' },

      { type: 'product', vi: 'Phụ kiện công nghệ', en: 'Tech Accessories', slugVi: 'phu-kien-cong-nghe', slugEn: 'tech-accessories', imageKey: 'electronics-desk' },
      { type: 'product', vi: 'Bàn phím & Chuột', en: 'Keyboards & Mice', slugVi: 'ban-phim-chuot', slugEn: 'keyboards-mice', parentSlugVi: 'phu-kien-cong-nghe', imageKey: 'keyboard' },
      { type: 'product', vi: 'Bàn phím cơ không dây', en: 'Wireless Mechanical Keyboards', slugVi: 'ban-phim-co-khong-day', slugEn: 'wireless-mechanical-keyboards', parentSlugVi: 'ban-phim-chuot', imageKey: 'keyboard-2' },
      { type: 'product', vi: 'Hub & Cáp kết nối', en: 'Hubs & Cables', slugVi: 'hub-cap-ket-noi', slugEn: 'hubs-cables', parentSlugVi: 'phu-kien-cong-nghe', imageKey: 'electronics-desk' },

      { type: 'product', vi: 'Nội thất làm việc', en: 'Workspace Furniture', slugVi: 'noi-that-lam-viec', slugEn: 'workspace-furniture', imageKey: 'desk' },
      { type: 'product', vi: 'Ghế công thái học', en: 'Ergonomic Chairs', slugVi: 'ghe-cong-thai-hoc-ot', slugEn: 'ergonomic-chairs', parentSlugVi: 'noi-that-lam-viec', imageKey: 'chair' },
      { type: 'product', vi: 'Ghế lưới tựa đầu', en: 'Mesh Headrest Chairs', slugVi: 'ghe-luoi-tua-dau', slugEn: 'mesh-headrest-chairs', parentSlugVi: 'ghe-cong-thai-hoc-ot', imageKey: 'chair-2' },
      { type: 'product', vi: 'Bàn nâng hạ thông minh', en: 'Standing Desks', slugVi: 'ban-nang-ha-thong-minh', slugEn: 'standing-desks', parentSlugVi: 'noi-that-lam-viec', imageKey: 'desk-standing' },

      { type: 'product', vi: 'Vật tư tiêu hao', en: 'Consumables', slugVi: 'vat-tu-tieu-hao', slugEn: 'consumables', imageKey: 'printer' },

      // Content categories (1–3 levels)
      { type: 'post', vi: 'Tin tức doanh nghiệp', en: 'Company News', slugVi: 'tin-tuc-doanh-nghiep', slugEn: 'company-news', imageKey: 'post-workspace' },
      { type: 'post', vi: 'Thông báo & Sự kiện', en: 'Announcements & Events', slugVi: 'thong-bao-su-kien', slugEn: 'announcements-events', parentSlugVi: 'tin-tuc-doanh-nghiep', imageKey: 'post-event' },
      { type: 'post', vi: 'Hội thảo công nghệ', en: 'Tech Workshops', slugVi: 'hoi-thao-cong-nghe', slugEn: 'tech-workshops', parentSlugVi: 'thong-bao-su-kien', imageKey: 'post-event' },
      { type: 'post', vi: 'Tuyển dụng & Văn hóa', en: 'Careers & Culture', slugVi: 'tuyen-dung-van-hoa', slugEn: 'careers-culture', parentSlugVi: 'tin-tuc-doanh-nghiep', imageKey: 'post-workspace' },

      { type: 'post', vi: 'Hướng dẫn sử dụng', en: 'User Guides', slugVi: 'huong-dan-su-dung', slugEn: 'user-guides', imageKey: 'post-guide' },
      { type: 'post', vi: 'Thiết lập không gian làm việc', en: 'Workspace Setup', slugVi: 'thiet-lap-khong-gian', slugEn: 'workspace-setup', parentSlugVi: 'huong-dan-su-dung', imageKey: 'desk-2' },
      { type: 'post', vi: 'Mẹo công thái học', en: 'Ergonomic Tips', slugVi: 'meo-cong-thai-hoc', slugEn: 'ergonomic-tips', parentSlugVi: 'thiet-lap-khong-gian', imageKey: 'chair' },
      { type: 'post', vi: 'Xử lý sự cố thiết bị', en: 'Troubleshooting', slugVi: 'xu-ly-su-co', slugEn: 'troubleshooting', parentSlugVi: 'huong-dan-su-dung', imageKey: 'post-guide' },
    ],
    products: [
      {
        skuPrefix: 'OT-KB', uom: 'Chiếc', categorySlugVi: 'phu-kien-cong-nghe', categoryNameVi: 'Phụ kiện công nghệ',
        vi: 'Bàn phím cơ không dây Pro 75%', en: 'Pro 75% Wireless Mechanical Keyboard',
        slugVi: 'ban-phim-co-khong-day-pro-75', slugEn: 'pro-75-wireless-mechanical-keyboard',
        descVi: '<p>Bàn phím cơ nhôm CNC 3 chế độ kết nối Bluetooth, 2.4GHz và USB-C.</p>',
        descEn: '<p>CNC aluminum mechanical keyboard with tri-mode Bluetooth, 2.4GHz, and USB-C.</p>',
        price: 2490000, compareAtPrice: 2890000, costPrice: 1650000, tags: ['keyboard', 'wireless'],
        imageKey: 'keyboard', galleryKeys: ['keyboard-2'],
      },
      {
        skuPrefix: 'OT-MS', uom: 'Chiếc', categorySlugVi: 'phu-kien-cong-nghe', categoryNameVi: 'Phụ kiện công nghệ',
        vi: 'Chuột công thái học Silent Master', en: 'Silent Master Ergonomic Mouse',
        slugVi: 'chuot-cong-thai-hoc-silent-master', slugEn: 'silent-master-ergonomic-mouse',
        descVi: '<p>Cảm biến 8000 DPI trên mặt kính, nút bấm siêu êm phù hợp văn phòng.</p>',
        descEn: '<p>8000 DPI track-on-glass sensor with silent switches for office focus.</p>',
        price: 1690000, compareAtPrice: 1950000, costPrice: 1100000, tags: ['mouse', 'ergonomic'],
        imageKey: 'mouse',
      },
      {
        skuPrefix: 'OT-MN', uom: 'Chiếc', categorySlugVi: 'thiet-bi-van-phong', categoryNameVi: 'Thiết bị văn phòng',
        vi: 'Màn hình 27 inch 4K IPS USB-C 90W', en: '27-inch 4K IPS USB-C 90W Monitor',
        slugVi: 'man-hinh-27-inch-4k-ips-usbc', slugEn: '27-inch-4k-ips-usbc-monitor',
        descVi: '<p>Độ phủ màu 99% sRGB, chuẩn Delta E &lt; 2, sạc ngược USB-C 90W.</p>',
        descEn: '<p>99% sRGB coverage with Delta E &lt; 2 and single-cable 90W USB-C power.</p>',
        price: 9490000, compareAtPrice: 10900000, costPrice: 7200000, tags: ['monitor', '4k'],
        imageKey: 'monitor', galleryKeys: ['monitor-2'],
      },
      {
        skuPrefix: 'OT-CH', uom: 'Chiếc', categorySlugVi: 'noi-that-lam-viec', categoryNameVi: 'Nội thất làm việc',
        vi: 'Ghế công thái học lưới thoáng khí AeroMesh', en: 'AeroMesh Ergonomic Office Chair',
        slugVi: 'ghe-cong-thai-hoc-aeromesh', slugEn: 'aeromesh-ergonomic-office-chair',
        descVi: '<p>Tựa lưng phân vùng hỗ trợ thắt lưng 3D, tay vịn 4D chuẩn BIFMA.</p>',
        descEn: '<p>Split lumbar support with 4D armrests and BIFMA Class-4 lift.</p>',
        price: 6850000, compareAtPrice: 7600000, costPrice: 4600000, tags: ['chair', 'furniture'],
        imageKey: 'chair', galleryKeys: ['chair-2'],
      },
      {
        skuPrefix: 'OT-DK', uom: 'Bộ', categorySlugVi: 'noi-that-lam-viec', categoryNameVi: 'Nội thất làm việc',
        vi: 'Bàn nâng hạ thông minh Dual Motor 140x70', en: 'Dual Motor Standing Desk 140x70',
        slugVi: 'ban-nang-ha-dual-motor-140x70', slugEn: 'dual-motor-standing-desk-140x70',
        descVi: '<p>Hai động cơ nâng tải 120kg, bộ nhớ 4 vị trí chiều cao chống va chạm.</p>',
        descEn: '<p>Dual-motor 120kg lift with 4 height presets and anti-collision sensor.</p>',
        price: 8900000, compareAtPrice: 9800000, costPrice: 6100000, tags: ['desk', 'standing-desk'],
        imageKey: 'desk-standing', galleryKeys: ['desk', 'desk-2'],
      },
      {
        skuPrefix: 'OT-HB', uom: 'Chiếc', categorySlugVi: 'phu-kien-cong-nghe', categoryNameVi: 'Phụ kiện công nghệ',
        vi: 'Hub chuyển đổi USB-C 11-in-1 4K60Hz', en: '11-in-1 USB-C Hub 4K60Hz',
        slugVi: 'hub-chuyen-doi-usbc-11-in-1', slugEn: '11-in-1-usbc-hub-4k60',
        descVi: '<p>Tích hợp HDMI 4K60Hz, LAN Gigabit, PD 100W và khe đọc thẻ SD/TF.</p>',
        descEn: '<p>HDMI 4K60Hz, Gigabit Ethernet, 100W PD pass-through, SD/TF slots.</p>',
        price: 1250000, compareAtPrice: 1490000, costPrice: 780000, tags: ['hub', 'usbc'],
        imageKey: 'electronics-desk',
      },
      {
        skuPrefix: 'OT-PR', uom: 'Chiếc', categorySlugVi: 'thiet-bi-van-phong', categoryNameVi: 'Thiết bị văn phòng',
        vi: 'Máy in tem vận đơn nhiệt XPrint A6', en: 'XPrint A6 Thermal Shipping Label Printer',
        slugVi: 'may-in-tem-van-don-nhiet-xprint-a6', slugEn: 'xprint-a6-thermal-label-printer',
        descVi: '<p>In nhiệt trực tiếp không cần mực, tốc độ 150mm/s, tương thích GHN/GHTK.</p>',
        descEn: '<p>Direct thermal shipping label printer at 150mm/s with zero ink.</p>',
        price: 1850000, compareAtPrice: 2150000, costPrice: 1200000, tags: ['printer', 'logistics'],
        imageKey: 'printer',
      },
      {
        skuPrefix: 'OT-PP', uom: 'Thùng', categorySlugVi: 'vat-tu-tieu-hao', categoryNameVi: 'Vật tư tiêu hao',
        vi: 'Giấy decal nhiệt A6 100x150mm (500 tem)', en: 'Thermal Label Paper A6 100x150mm (500 sheets)',
        slugVi: 'giay-decal-nhiet-a6-500-tem', slugEn: 'thermal-label-paper-a6-500',
        descVi: '<p>Giấy decal chống thấm nước, keo bám chắc trên thùng carton và túi đóng hàng.</p>',
        descEn: '<p>Water-resistant thermal labels with high-tack adhesive.</p>',
        price: 95000, compareAtPrice: 120000, costPrice: 52000, tags: ['decal', 'consumable'],
        imageKey: 'printer',
      },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Công ty TNHH Phân phối Thiết bị Số Minh Quang', contactName: 'Phạm Hữu Nghĩa', phone: '028 3899 1122', email: 'sales@minhquangtech.vn', taxCode: '0314223344', address: 'KCN Tân Bình, TP.HCM', debtBalance: 18500000, note: 'Phân phối bàn phím, chuột, màn hình.' },
      { code: 'SUP-002', name: 'Xưởng Nội thất Văn phòng Đông Á', contactName: 'Lê Hoàng Nam', phone: '024 3788 5566', email: 'b2b@noithatdonga.vn', taxCode: '0108776655', address: 'Đông Anh, Hà Nội', debtBalance: 0, note: 'Ghế lưới & bàn nâng hạ bảo hành 3 năm.' },
      { code: 'SUP-003', name: 'Công ty Vật tư In ấn & Đóng gói Sài Gòn', contactName: 'Võ Thị Thanh Tâm', phone: '0903 778 899', email: 'order@vattusaigon.vn', taxCode: '0315998877', address: 'Quận Bình Tân, TP.HCM', debtBalance: 4200000, note: 'Giao giấy tem và máy in trong ngày.' },
    ],
    posts: [
      {
        titleVi: 'Hướng dẫn chọn ghế công thái học chuẩn tư thế cho văn phòng hiện đại',
        titleEn: 'How to Choose an Ergonomic Chair for Modern Workspaces',
        slugVi: 'huong-dan-chon-ghe-cong-thai-hoc-van-phong',
        slugEn: 'how-to-choose-ergonomic-chair-modern-workspaces',
        excerptVi: '5 tiêu chí tựa lưng, tay vịn 4D và lưới thoáng khí giúp bảo vệ cột sống.',
        excerptEn: 'Five criteria covering lumbar support, 4D armrests, and breathable mesh.',
        bodyVi: '<p>Ghế công thái học đúng chuẩn giúp giảm áp lực cột sống và tăng tập trung khi làm việc 8 tiếng mỗi ngày.</p>',
        bodyEn: '<p>A properly fitted ergonomic chair supports posture and focus throughout the workday.</p>',
        category: 'Hướng dẫn sử dụng',
        tags: ['ergonomic', 'workspace'],
        imageKey: 'chair', galleryKeys: ['chair-2'],
      },
      {
        titleVi: 'Tối ưu bàn làm việc 1 dây cáp duy nhất với màn hình USB-C 90W',
        titleEn: 'Single-Cable Desk Setup with a 90W USB-C 4K Monitor',
        slugVi: 'toi-uu-ban-lam-viec-mot-day-cap-usbc-90w',
        slugEn: 'single-cable-desk-setup-90w-usbc-monitor',
        excerptVi: 'Truyền hình ảnh 4K, dữ liệu và sạc laptop đồng thời chỉ qua 1 sợi cáp USB-C.',
        excerptEn: 'Deliver 4K video, data, and 90W charging over one USB-C cable.',
        bodyVi: '<p>Giảm tối đa dây nguồn rối mắt và chuyển đổi tức thì giữa MacBook và Windows laptop.</p>',
        bodyEn: '<p>Eliminate cable clutter and switch effortlessly between work laptops.</p>',
        category: 'Tin tức doanh nghiệp',
        tags: ['monitor', 'usbc'],
        imageKey: 'monitor-2', galleryKeys: ['desk-2'],
      },
      {
        titleVi: 'So sánh tốc độ đóng gói vận đơn giữa máy in nhiệt A6 và in laser',
        titleEn: 'Thermal A6 vs Laser Printers for Ecommerce Fulfillment Speed',
        slugVi: 'so-sanh-may-in-nhiet-a6-va-in-laser',
        slugEn: 'thermal-a6-vs-laser-printers-fulfillment',
        excerptVi: 'Tiết kiệm tới 60% thời gian dán nhãn khi xử lý trên 100 đơn mỗi ngày.',
        excerptEn: 'Cut packing time by 60% when shipping over 100 parcels per day.',
        bodyVi: '<p>Máy in nhiệt A6 không tốn mực và tự cắt tem giúp nhân viên kho thao tác nhanh gấp đôi.</p>',
        bodyEn: '<p>Ink-free A6 thermal labels streamline warehouse dispatch.</p>',
        category: 'Hướng dẫn sử dụng',
        tags: ['logistics', 'printer'],
        imageKey: 'printer', galleryKeys: ['post-warehouse'],
      },
    ],
    inquirySubject: 'Yêu cầu báo giá 15 bộ bàn nâng hạ & ghế công thái học',
    inquiryMessage: 'Công ty chuẩn bị mở rộng văn phòng mới tại TP. Thủ Đức, cần báo giá chiết khấu B2B và lịch lắp đặt.',
  },

  fashion_retail: {
    brandName: 'Atelier Moda VN',
    legalName: 'Công ty TNHH Thời trang Atelier Moda Việt Nam',
    website: 'https://ateliermoda.local',
    email: 'hello@ateliermoda.local',
    hotline: '1900 8822',
    address: '96 Đồng Khởi, Quận 1, TP. Hồ Chí Minh',
    categories: [
      // Product categories (1–3 levels)
      { type: 'product', vi: 'Áo sơ mi & Áo thun', en: 'Shirts & Tees', slugVi: 'ao-so-mi-ao-thun', slugEn: 'shirts-and-tees', imageKey: 'tshirt' },
      { type: 'product', vi: 'Áo sơ mi nam', en: 'Men Shirts', slugVi: 'ao-so-mi-nam', slugEn: 'men-shirts', parentSlugVi: 'ao-so-mi-ao-thun', imageKey: 'shirt-linen' },
      { type: 'product', vi: 'Sơ mi Linen', en: 'Linen Shirts', slugVi: 'so-mi-linen', slugEn: 'linen-shirts', parentSlugVi: 'ao-so-mi-nam', imageKey: 'shirt-linen' },
      { type: 'product', vi: 'Áo thun basic', en: 'Basic Tees', slugVi: 'ao-thun-basic', slugEn: 'basic-tees', parentSlugVi: 'ao-so-mi-ao-thun', imageKey: 'tshirt' },

      { type: 'product', vi: 'Áo khoác & Blazer', en: 'Outerwear & Blazers', slugVi: 'ao-khoac-blazer', slugEn: 'outerwear-and-blazers', imageKey: 'blazer' },
      { type: 'product', vi: 'Blazer công sở', en: 'Office Blazers', slugVi: 'blazer-cong-so', slugEn: 'office-blazers', parentSlugVi: 'ao-khoac-blazer', imageKey: 'blazer' },

      { type: 'product', vi: 'Quần & Chân váy', en: 'Trousers & Skirts', slugVi: 'quan-chan-vay', slugEn: 'trousers-and-skirts', imageKey: 'trousers' },
      { type: 'product', vi: 'Quần tây ống suông', en: 'Wide-Leg Trousers', slugVi: 'quan-tay-ong-suong', slugEn: 'wide-leg-trousers', parentSlugVi: 'quan-chan-vay', imageKey: 'trousers' },

      { type: 'product', vi: 'Túi xách & Phụ kiện', en: 'Bags & Accessories', slugVi: 'tui-xach-phu-kien', slugEn: 'bags-and-accessories', imageKey: 'handbag' },

      // Content categories (1–3 levels)
      { type: 'post', vi: 'Lookbook & Xu hướng', en: 'Lookbook & Trends', slugVi: 'lookbook-xu-huong', slugEn: 'lookbook-trends', imageKey: 'menswear' },
      { type: 'post', vi: 'Bộ sưu tập theo mùa', en: 'Seasonal Collections', slugVi: 'bo-suu-tap-theo-mua', slugEn: 'seasonal-collections', parentSlugVi: 'lookbook-xu-huong', imageKey: 'dress' },
      { type: 'post', vi: 'Xu hướng Xuân Hè', en: 'Spring Summer', slugVi: 'xu-huong-xuan-he', slugEn: 'spring-summer', parentSlugVi: 'bo-suu-tap-theo-mua', imageKey: 'shirt-linen' },
      { type: 'post', vi: 'Gợi ý phối đồ', en: 'Styling Tips', slugVi: 'goi-y-phoi-do', slugEn: 'styling-tips', parentSlugVi: 'lookbook-xu-huong', imageKey: 'blazer' },

      { type: 'post', vi: 'Chăm sóc trang phục', en: 'Garment Care', slugVi: 'cham-soc-trang-phuc', slugEn: 'garment-care', imageKey: 'post-guide' },
      { type: 'post', vi: 'Bảo quản vải tự nhiên', en: 'Natural Fabric Care', slugVi: 'bao-quan-vai-tu-nhien', slugEn: 'natural-fabric-care', parentSlugVi: 'cham-soc-trang-phuc', imageKey: 'shirt-linen' },
    ],
    products: [
      {
        skuPrefix: 'FM-SH', uom: 'Chiếc', categorySlugVi: 'ao-so-mi-ao-thun', categoryNameVi: 'Áo sơ mi & Áo thun',
        vi: 'Áo sơ mi Linen Pháp dáng Relaxed', en: 'French Linen Relaxed Shirt',
        slugVi: 'ao-so-mi-linen-phap-relaxed', slugEn: 'french-linen-relaxed-shirt',
        descVi: '<p>Chất liệu 100% sợi lanh thoáng mát, đường may tinh tế phù hợp khí hậu nhiệt đới.</p>',
        descEn: '<p>100% breathable French flax linen tailored for warm climates.</p>',
        price: 890000, compareAtPrice: 1050000, costPrice: 410000, tags: ['linen', 'shirt'],
        imageKey: 'shirt-linen',
      },
      {
        skuPrefix: 'FM-BZ', uom: 'Chiếc', categorySlugVi: 'ao-khoac-blazer', categoryNameVi: 'Áo khoác & Blazer',
        vi: 'Áo khoác Blazer Wool Blend 2 khuy', en: 'Two-Button Wool Blend Blazer',
        slugVi: 'ao-khoac-blazer-wool-blend', slugEn: 'two-button-wool-blend-blazer',
        descVi: '<p>Form đứng thanh lịch, lớp lót lụa mịn, dễ phối đồ công sở lẫn dạo phố.</p>',
        descEn: '<p>Structured silhouette with silky lining for effortless smart-casual styling.</p>',
        price: 2450000, compareAtPrice: 2890000, costPrice: 1180000, tags: ['blazer', 'tailoring'],
        imageKey: 'blazer', galleryKeys: ['menswear'],
      },
      {
        skuPrefix: 'FM-TR', uom: 'Chiếc', categorySlugVi: 'quan-chan-vay', categoryNameVi: 'Quần & Chân váy',
        vi: 'Quần tây xếp ly ống đứng Smart Fit', en: 'Pleated Smart Fit Trousers',
        slugVi: 'quan-tay-xep-ly-smart-fit', slugEn: 'pleated-smart-fit-trousers',
        descVi: '<p>Vải tuyết mưa co giãn nhẹ chống nhăn, giữ form chuẩn suốt ngày dài.</p>',
        descEn: '<p>Wrinkle-resistant stretch twill engineered for all-day drape.</p>',
        price: 1150000, compareAtPrice: 1350000, costPrice: 520000, tags: ['trousers', 'office'],
        imageKey: 'trousers',
      },
      {
        skuPrefix: 'FM-BG', uom: 'Chiếc', categorySlugVi: 'tui-xach-phu-kien', categoryNameVi: 'Túi xách & Phụ kiện',
        vi: 'Túi Tote da bò thật đựng Laptop 14 inch', en: 'Full-Grain Leather 14-inch Laptop Tote',
        slugVi: 'tui-tote-da-bo-laptop-14', slugEn: 'full-grain-leather-laptop-tote',
        descVi: '<p>Da bò nguyên tấm mềm mịn, ngăn chống sốc laptop và dây đeo vai êm ái.</p>',
        descEn: '<p>Full-grain leather tote with padded laptop sleeve and reinforced handles.</p>',
        price: 2950000, compareAtPrice: 3400000, costPrice: 1450000, tags: ['bag', 'leather'],
        imageKey: 'handbag',
      },
      {
        skuPrefix: 'FM-JK', uom: 'Chiếc', categorySlugVi: 'ao-khoac-blazer', categoryNameVi: 'Áo khoác & Blazer',
        vi: 'Áo khoác Bomber chống gió tối giản', en: 'Minimalist Windproof Bomber Jacket',
        slugVi: 'ao-khoac-bomber-chong-gio', slugEn: 'minimalist-windproof-bomber-jacket',
        descVi: '<p>Vải dù Nhật trượt nước nhẹ, khóa kéo YKK kim loại cao cấp.</p>',
        descEn: '<p>Water-repellent Japanese nylon shell with brushed YKK metal zippers.</p>',
        price: 1650000, compareAtPrice: 1900000, costPrice: 780000, tags: ['bomber', 'outerwear'],
        imageKey: 'jacket',
      },
      {
        skuPrefix: 'FM-TS', uom: 'Chiếc', categorySlugVi: 'ao-so-mi-ao-thun', categoryNameVi: 'Áo sơ mi & Áo thun',
        vi: 'Áo thun Supima Cotton 240GSM cổ tròn', en: '240GSM Supima Cotton Crewneck Tee',
        slugVi: 'ao-thun-supima-cotton-240gsm', slugEn: '240gsm-supima-cotton-tee',
        descVi: '<p>Sợi bông Supima dệt dày dặn không xù lông, giữ cổ áo phẳng sau nhiều lần giặt.</p>',
        descEn: '<p>Heavyweight Supima cotton knit that holds its collar shape wash after wash.</p>',
        price: 450000, compareAtPrice: 520000, costPrice: 185000, tags: ['tshirt', 'basics'],
        imageKey: 'tshirt',
      },
      {
        skuPrefix: 'FM-SN', uom: 'Đôi', categorySlugVi: 'tui-xach-phu-kien', categoryNameVi: 'Túi xách & Phụ kiện',
        vi: 'Giày Sneaker da trắng tối giản Court', en: 'Minimalist White Leather Court Sneaker',
        slugVi: 'giay-sneaker-da-trang-court', slugEn: 'minimalist-white-leather-sneaker',
        descVi: '<p>Đế cao su khâu viền bền bỉ, lót êm kháng khuẩn mang cả ngày không mỏi chân.</p>',
        descEn: '<p>Stitched cup-sole leather sneaker with cushioned breathable footbed.</p>',
        price: 1890000, compareAtPrice: 2200000, costPrice: 910000, tags: ['sneaker', 'footwear'],
        imageKey: 'sneaker-tan', galleryKeys: ['sneaker-2'],
      },
      {
        skuPrefix: 'FM-BL', uom: 'Chiếc', categorySlugVi: 'tui-xach-phu-kien', categoryNameVi: 'Túi xách & Phụ kiện',
        vi: 'Thắt lưng da Ý khóa kim loại mờ', en: 'Italian Leather Matte Buckle Belt',
        slugVi: 'that-lung-da-y-khoa-mo', slugEn: 'italian-leather-matte-belt',
        descVi: '<p>Bản 32mm tinh gọn, da thuộc thảo mộc bền màu theo thời gian.</p>',
        descEn: '<p>32mm vegetable-tanned Italian leather belt with brushed alloy buckle.</p>',
        price: 690000, compareAtPrice: 790000, costPrice: 290000, tags: ['belt', 'accessory'],
        imageKey: 'fashion-acc',
      },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Xưởng May Thời trang Cao cấp Phương Nam', contactName: 'Nguyễn Thị Kim Chi', phone: '028 3864 1199', email: 'sx@mayphuongnam.vn', taxCode: '0312112233', address: 'Quận Tân Phú, TP.HCM', debtBalance: 12400000, note: 'Gia công áo sơ mi linen và quần tây.' },
      { code: 'SUP-002', name: 'Công ty Thuộc Da & Phụ kiện Thủ công An Gia', contactName: 'Trần Văn Hải', phone: '0909 556 778', email: 'leather@angiacraft.vn', taxCode: '0316554433', address: 'Quận Bình Thạnh, TP.HCM', debtBalance: 6500000, note: 'Cung cấp túi tote da thật và thắt lưng.' },
      { code: 'SUP-003', name: 'Nhà phân phối Vải sợi tự nhiên Việt Nhật', contactName: 'Lê Thanh Sơn', phone: '024 3911 2244', email: 'fabric@vietnhattextile.vn', taxCode: '0109223311', address: 'Hoàng Mai, Hà Nội', debtBalance: 0, note: 'Vải linen, cotton Supima và wool blend.' },
    ],
    posts: [
      {
        titleVi: 'Bí quyết giữ áo sơ mi Linen luôn phẳng đẹp và mềm mại',
        titleEn: 'How to Keep Your Linen Shirts Crisp and Soft',
        slugVi: 'bi-quyet-giu-ao-so-mi-linen-phang-dep',
        slugEn: 'how-to-keep-linen-shirts-soft',
        excerptVi: 'Hướng dẫn giặt nhẹ, phơi râm và ủi hơi nước giúp sợi lanh bền màu nhiều năm.',
        excerptEn: 'Gentle washing, shade drying, and steaming tips for long-lasting flax linen.',
        bodyVi: '<p>Sợi linen tự nhiên càng giặt đúng cách sẽ càng mềm mịn và thoáng mát hơn theo thời gian.</p>',
        bodyEn: '<p>Natural flax linen grows softer with every gentle wash.</p>',
        category: 'Chăm sóc trang phục',
        tags: ['linen', 'care'],
        imageKey: 'shirt-linen',
      },
      {
        titleVi: 'Gợi ý phối đồ tối giản 5 món cho tủ đồ công sở hiện đại',
        titleEn: '5-Piece Minimalist Capsule Wardrobe for Work',
        slugVi: 'goi-y-phoi-do-toi-gian-5-mon-cong-so',
        slugEn: '5-piece-minimalist-work-capsule',
        excerptVi: 'Kết hợp blazer trung tính, sơ mi linen và quần tây để tạo 10 bộ trang phục khác nhau.',
        excerptEn: 'Mix neutral blazers, linen shirts, and tailored trousers into 10 effortless looks.',
        bodyVi: '<p>Tủ đồ tinh gọn giúp tiết kiệm thời gian chọn trang phục mỗi sáng mà vẫn chỉn chu.</p>',
        bodyEn: '<p>A focused capsule wardrobe elevates daily dressing with less clutter.</p>',
        category: 'Lookbook & Xu hướng',
        tags: ['capsule', 'lookbook'],
        imageKey: 'blazer', galleryKeys: ['menswear'],
      },
      {
        titleVi: 'Cách bảo dưỡng túi da bò thật trong mùa mưa ẩm',
        titleEn: 'Caring for Full-Grain Leather Bags in Humid Weather',
        slugVi: 'cach-bao-duong-tui-da-bo-that-mua-mua',
        slugEn: 'caring-for-leather-bags-humid-weather',
        excerptVi: 'Dưỡng ẩm da định kỳ và chống ẩm đúng cách để giữ phom túi như mới.',
        excerptEn: 'Conditioning and storage routines to keep full-grain leather supple.',
        bodyVi: '<p>Tránh phơi nắng trực tiếp và sử dụng giấy giữ phom khi cất túi trong tủ.</p>',
        bodyEn: '<p>Avoid direct heat and stuff bags lightly to preserve silhouette.</p>',
        category: 'Chăm sóc trang phục',
        tags: ['leather', 'care'],
        imageKey: 'handbag',
      },
    ],
    inquirySubject: 'Đặt may đồng phục sơ mi Linen & Blazer cho 40 nhân sự',
    inquiryMessage: 'Bên mình cần báo giá ưu đãi cho đơn hàng đồng phục doanh nghiệp kèm thêu logo tinh tế.',
  },

  fnb_cafe: {
    brandName: 'Highland Craft Roastery',
    legalName: 'Công ty TNHH Rang Xay & Đặc sản Highland Craft',
    website: 'https://highlandcraft.local',
    email: 'roastery@highlandcraft.local',
    hotline: '1900 7979',
    address: '142 Pasteur, Quận 1, TP. Hồ Chí Minh',
    categories: [
      // Product categories (1–3 levels)
      { type: 'product', vi: 'Cà phê hạt rang mộc', en: 'Specialty Roasted Coffee', slugVi: 'ca-phe-hat-rang-moc', slugEn: 'specialty-roasted-coffee', imageKey: 'coffee-beans' },
      { type: 'product', vi: 'Single Origin', en: 'Single Origin', slugVi: 'single-origin', slugEn: 'single-origin', parentSlugVi: 'ca-phe-hat-rang-moc', imageKey: 'coffee-bag' },
      { type: 'product', vi: 'Arabica Cầu Đất', en: 'Cau Dat Arabica', slugVi: 'arabica-cau-dat', slugEn: 'cau-dat-arabica', parentSlugVi: 'single-origin', imageKey: 'coffee-beans' },
      { type: 'product', vi: 'House Blend', en: 'House Blend', slugVi: 'house-blend', slugEn: 'house-blend', parentSlugVi: 'ca-phe-hat-rang-moc', imageKey: 'coffee-brew' },

      { type: 'product', vi: 'Trà & Matcha nguyên chất', en: 'Artisan Tea & Matcha', slugVi: 'tra-matcha-nguyen-chat', slugEn: 'artisan-tea-matcha', imageKey: 'matcha' },
      { type: 'product', vi: 'Trà Ô Long', en: 'Oolong Tea', slugVi: 'tra-o-long', slugEn: 'oolong-tea', parentSlugVi: 'tra-matcha-nguyen-chat', imageKey: 'tea' },

      { type: 'product', vi: 'Dụng cụ pha chế', en: 'Brewing Gear', slugVi: 'dung-cu-pha-che', slugEn: 'brewing-gear', imageKey: 'coffee-black' },
      { type: 'product', vi: 'Pour Over', en: 'Pour Over', slugVi: 'pour-over', slugEn: 'pour-over', parentSlugVi: 'dung-cu-pha-che', imageKey: 'coffee-black' },

      { type: 'product', vi: 'Quà tặng & Bao bì', en: 'Gift Sets & Packaging', slugVi: 'qua-tang-bao-bi', slugEn: 'gift-sets-packaging', imageKey: 'gift-box' },

      // Content categories (1–3 levels)
      { type: 'post', vi: 'Công thức pha chế', en: 'Brew Guides', slugVi: 'cong-thuc-pha-che', slugEn: 'brew-guides', imageKey: 'coffee' },
      { type: 'post', vi: 'Pha thủ công', en: 'Manual Brew', slugVi: 'pha-thu-cong', slugEn: 'manual-brew', parentSlugVi: 'cong-thuc-pha-che', imageKey: 'coffee-black' },
      { type: 'post', vi: 'Tỷ lệ V60 chuẩn', en: 'V60 Ratio Guide', slugVi: 'ty-le-v60-chuan', slugEn: 'v60-ratio-guide', parentSlugVi: 'pha-thu-cong', imageKey: 'coffee-black' },
      { type: 'post', vi: 'Cold Brew & Đá', en: 'Cold Brew', slugVi: 'cold-brew-guide', slugEn: 'cold-brew', parentSlugVi: 'cong-thuc-pha-che', imageKey: 'coffee-brew' },

      { type: 'post', vi: 'Hành trình vùng nguyên liệu', en: 'Origin Stories', slugVi: 'vung-nguyen-lieu', slugEn: 'origin-stories', imageKey: 'coffee-beans' },
      { type: 'post', vi: 'Nông trại Đà Lạt', en: 'Da Lat Farms', slugVi: 'nong-trai-da-lat', slugEn: 'da-lat-farms', parentSlugVi: 'vung-nguyen-lieu', imageKey: 'coffee-beans' },
    ],
    products: [
      {
        skuPrefix: 'FB-CF', uom: 'Gói 500g', categorySlugVi: 'ca-phe-hat-rang-moc', categoryNameVi: 'Cà phê hạt rang mộc',
        vi: 'Cà phê Arabica Cầu Đất Washed rang vừa (500g)', en: 'Cau Dat Washed Arabica Medium Roast (500g)',
        slugVi: 'ca-phe-arabica-cau-dat-500g', slugEn: 'cau-dat-washed-arabica-500g',
        descVi: '<p>Hương hoa trắng, cam chanh thanh nhẹ và hậu ngọt mật ong, rang mới mỗi tuần.</p>',
        descEn: '<p>Floral jasmine, bright citrus acidity, and honey finish roasted weekly.</p>',
        price: 320000, compareAtPrice: 360000, costPrice: 165000, tags: ['arabica', 'coffee'],
        imageKey: 'coffee-beans', galleryKeys: ['coffee-bag', 'coffee-black'],
      },
      {
        skuPrefix: 'FB-RB', uom: 'Gói 1kg', categorySlugVi: 'ca-phe-hat-rang-moc', categoryNameVi: 'Cà phê hạt rang mộc',
        vi: 'Cà phê Fine Robusta Honey Đắk Lắk Espresso (1kg)', en: 'Dak Lak Honey Fine Robusta Espresso (1kg)',
        slugVi: 'ca-phe-fine-robusta-honey-1kg', slugEn: 'dak-lak-honey-robusta-1kg',
        descVi: '<p>Body dày dặn, lớp crema nâu cánh gián đậm đà, lý tưởng cho cà phê sữa đá và espresso.</p>',
        descEn: '<p>Full-bodied honey-processed Robusta with velvety dark chocolate crema.</p>',
        price: 380000, compareAtPrice: 420000, costPrice: 195000, tags: ['robusta', 'espresso'],
        imageKey: 'coffee-beans', galleryKeys: ['coffee-brew'],
      },
      {
        skuPrefix: 'FB-MT', uom: 'Hộp 100g', categorySlugVi: 'tra-matcha-nguyen-chat', categoryNameVi: 'Trà & Matcha nguyên chất',
        vi: 'Bột Matcha Uji Ceremonial vụ Xuân (100g)', en: 'Uji Ceremonial First-Harvest Matcha (100g)',
        slugVi: 'bot-matcha-uji-ceremonial-100g', slugEn: 'uji-ceremonial-matcha-100g',
        descVi: '<p>Màu xanh ngọc bích tự nhiên, vị umami đậm dịu không chát gắt, nhập khẩu Nhật Bản.</p>',
        descEn: '<p>Vibrant jade first-harvest Uji matcha with smooth umami sweetness.</p>',
        price: 690000, compareAtPrice: 780000, costPrice: 390000, tags: ['matcha', 'tea'],
        imageKey: 'matcha',
      },
      {
        skuPrefix: 'FB-OL', uom: 'Hộp 250g', categorySlugVi: 'tra-matcha-nguyen-chat', categoryNameVi: 'Trà & Matcha nguyên chất',
        vi: 'Trà Ô Long Bảo Lộc sao than thủ công (250g)', en: 'Bao Loc Charcoal-Roasted Oolong Tea (250g)',
        slugVi: 'tra-o-long-bao-loc-250g', slugEn: 'bao-loc-charcoal-oolong-250g',
        descVi: '<p>Hương thơm lan rừng ấm áp, nước trà vàng sánh dùng pha trà nóng hoặc trà trái cây.</p>',
        descEn: '<p>Aromatic orchid notes and golden liquor suited for hot tea or cold brew.</p>',
        price: 290000, compareAtPrice: 330000, costPrice: 140000, tags: ['oolong', 'tea'],
        imageKey: 'tea',
      },
      {
        skuPrefix: 'FB-GR', uom: 'Chiếc', categorySlugVi: 'dung-cu-pha-che', categoryNameVi: 'Dụng cụ pha chế',
        vi: 'Cối xay cà phê cầm tay lưỡi thép CNC 38mm', en: '38mm CNC Burr Manual Coffee Grinder',
        slugVi: 'coi-xay-ca-phe-cam-tay-cnc-38mm', slugEn: 'cnc-burr-manual-coffee-grinder',
        descVi: '<p>36 nấc chỉnh độ mịn chuẩn xác cho cả Pour Over V60, AeroPress và Espresso.</p>',
        descEn: '<p>36 stepped grind clicks covering pour-over, AeroPress, and espresso.</p>',
        price: 1290000, compareAtPrice: 1490000, costPrice: 690000, tags: ['grinder', 'gear'],
        imageKey: 'coffee-brew', galleryKeys: ['coffee-beans'],
      },
      {
        skuPrefix: 'FB-V60', uom: 'Bộ', categorySlugVi: 'dung-cu-pha-che', categoryNameVi: 'Dụng cụ pha chế',
        vi: 'Bộ phễu Pour Over V60 thủy tinh & bình Server 600ml', en: 'Glass V60 Pour-Over Dripper & 600ml Server Set',
        slugVi: 'bo-pheu-pour-over-v60-600ml', slugEn: 'glass-v60-pour-over-set',
        descVi: '<p>Thủy tinh borosilicate chịu nhiệt cao, tặng kèm 40 tờ giấy lọc không tẩy trắng.</p>',
        descEn: '<p>Heat-resistant borosilicate glass dripper and server with 40 unbleached filters.</p>',
        price: 540000, compareAtPrice: 620000, costPrice: 270000, tags: ['v60', 'pourover'],
        imageKey: 'coffee-black', galleryKeys: ['coffee'],
      },
      {
        skuPrefix: 'FB-TM', uom: 'Chiếc', categorySlugVi: 'qua-tang-bao-bi', categoryNameVi: 'Quà tặng & Bao bì',
        vi: 'Ly giữ nhiệt gốm sứ chân không 450ml', en: 'Ceramic-Lined Vacuum Tumbler 450ml',
        slugVi: 'ly-giu-nhiet-gom-su-450ml', slugEn: 'ceramic-lined-tumbler-450ml',
        descVi: '<p>Lòng phủ gốm không ám mùi kim loại, giữ đá 12 giờ và giữ nóng 6 giờ.</p>',
        descEn: '<p>Ceramic interior preserves pure coffee flavor with 12h cold insulation.</p>',
        price: 420000, compareAtPrice: 490000, costPrice: 210000, tags: ['tumbler', 'gift'],
        imageKey: 'mug',
      },
      {
        skuPrefix: 'FB-GS', uom: 'Hộp', categorySlugVi: 'qua-tang-bao-bi', categoryNameVi: 'Quà tặng & Bao bì',
        vi: 'Hộp quà doanh nghiệp 3 vị Cà phê Đặc sản', en: 'Corporate Specialty Coffee Tasting Trio Box',
        slugVi: 'hop-qua-doanh-nghiep-3-vi-ca-phe', slugEn: 'specialty-coffee-tasting-trio-box',
        descVi: '<p>Hộp cứng ép kim sang trọng gồm 3 gói 250g Arabica, Honey Robusta và Cold Brew.</p>',
        descEn: '<p>Foil-stamped gift box with three 250g specialty roasts.</p>',
        price: 750000, compareAtPrice: 850000, costPrice: 390000, tags: ['giftbox', 'b2b'],
        imageKey: 'gift-box', galleryKeys: ['coffee-bag'],
      },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Hợp tác xã Cà phê Đặc sản Cầu Đất Lâm Đồng', contactName: 'K’Brệch', phone: '0263 3822 114', email: 'farm@caudatcoffee.vn', taxCode: '5801122334', address: 'Xuân Trường, TP. Đà Lạt', debtBalance: 9800000, note: 'Cung cấp nhân xanh Arabica sơ chế ướt.' },
      { code: 'SUP-002', name: 'Nông trại Trà Ô Long Bảo Lộc', contactName: 'Trần Hữu Lộc', phone: '0919 332 211', email: 'tea@baolocoolong.vn', taxCode: '5801445566', address: 'TP. Bảo Lộc, Lâm Đồng', debtBalance: 0, note: 'Trà Ô Long nguyên lá thu hoạch theo vụ.' },
      { code: 'SUP-003', name: 'Công ty Dụng cụ Barista Pro Việt Nam', contactName: 'Đặng Minh Khôi', phone: '028 3844 7788', email: 'b2b@baristapro.vn', taxCode: '0315667788', address: 'Quận 3, TP.HCM', debtBalance: 5400000, note: 'Cối xay, phễu V60 và ly giữ nhiệt.' },
    ],
    posts: [
      {
        titleVi: 'Công thức pha V60 tỷ lệ 1:15 cho hạt Arabica Cầu Đất ngọt hậu',
        titleEn: '1:15 V60 Pour-Over Recipe for Cau Dat Arabica',
        slugVi: 'cong-thuc-pha-v60-arabica-cau-dat',
        slugEn: 'v60-pour-over-recipe-cau-dat-arabica',
        excerptVi: 'Nhiệt độ nước 92°C, thời gian chiết xuất 2 phút 30 giây làm nổi bật hương cam chanh.',
        excerptEn: '92°C water and a 2:30 drawdown unlock crisp floral and citrus clarity.',
        bodyVi: '<p>Dùng 15g cà phê xay cỡ trung bình và 225ml nước lọc mềm, rót thành 3 nhịp đều tay.</p>',
        bodyEn: '<p>Brew 15g medium-fine coffee with 225ml soft water across three steady pours.</p>',
        category: 'Công thức pha chế',
        tags: ['v60', 'recipe'],
        imageKey: 'coffee-black', galleryKeys: ['coffee'],
      },
      {
        titleVi: 'Cold Brew 16 giờ tại nhà: Chọn hạt và tỷ lệ ủ chuẩn vị',
        titleEn: '16-Hour Homemade Cold Brew Ratio Guide',
        slugVi: 'cold-brew-16-gio-tai-nha-chuan-vi',
        slugEn: '16-hour-cold-brew-ratio-guide',
        excerptVi: 'Ít đắng gắt, giữ trọn hương thơm trái cây và bảo quản lạnh được 5 ngày.',
        excerptEn: 'Low-acidity, smooth concentrate that keeps fresh in the fridge for 5 days.',
        bodyVi: '<p>Tỷ lệ 1:10 xay thô và ủ trong ngăn mát tủ lạnh 16 tiếng mang lại vị ngọt tự nhiên.</p>',
        bodyEn: '<p>Steep coarse grounds at a 1:10 ratio in the fridge for 16 hours.</p>',
        category: 'Công thức pha chế',
        tags: ['coldbrew', 'guide'],
        imageKey: 'coffee-brew',
      },
      {
        titleVi: 'Mùa thu hoạch chín đỏ tại độ cao 1.500m Cầu Đất',
        titleEn: 'Ripe Cherry Harvest at 1,500m in Cau Dat',
        slugVi: 'mua-thu-hoach-chin-do-cau-dat',
        slugEn: 'ripe-cherry-harvest-cau-dat',
        excerptVi: 'Quy trình hái lựa 100% trái chín và phơi giàn giúp nâng chuẩn hương vị đặc sản.',
        excerptEn: 'Hand-picked 100% ripe cherries and raised-bed drying elevate cup quality.',
        bodyVi: '<p>Mỗi mẻ hạt đều được truy xuất rõ lô vườn và ngày rang để đảm bảo độ tươi tối đa.</p>',
        bodyEn: '<p>Every micro-lot is traced by farm block and roast date.</p>',
        category: 'Hành trình vùng nguyên liệu',
        tags: ['origin', 'dalat'],
        imageKey: 'coffee-beans', galleryKeys: ['coffee-bag'],
      },
    ],
    inquirySubject: 'Đặt cung cấp cà phê hạt rang mộc định kỳ cho chuỗi 5 quán',
    inquiryMessage: 'Chuỗi quán bên mình cần khoảng 120kg hạt Espresso mỗi tháng, nhờ gửi bảng giá sỉ và mẫu thử.',
  },

  electronics_iot: {
    brandName: 'NexaHome Smart IoT',
    legalName: 'Công ty TNHH Giải pháp Nhà thông minh NexaHome',
    website: 'https://nexahome.local',
    email: 'support@nexahome.local',
    hotline: '1900 9090',
    address: '82 Nguyễn Cơ Thạch, TP. Thủ Đức, TP. Hồ Chí Minh',
    categories: [
      // Product categories (1–3 levels)
      { type: 'product', vi: 'An ninh & Khóa thông minh', en: 'Security & Smart Locks', slugVi: 'an-ninh-khoa-thong-minh', slugEn: 'security-smart-locks', imageKey: 'smart-lock' },
      { type: 'product', vi: 'Khóa vân tay cửa gỗ', en: 'Wood Door Smart Locks', slugVi: 'khoa-van-tay-cua-go', slugEn: 'wood-door-smart-locks', parentSlugVi: 'an-ninh-khoa-thong-minh', imageKey: 'smart-lock' },
      { type: 'product', vi: 'Khóa nhận diện 3D', en: '3D Face Locks', slugVi: 'khoa-nhan-dien-3d', slugEn: '3d-face-locks', parentSlugVi: 'khoa-van-tay-cua-go', imageKey: 'smart-lock' },

      { type: 'product', vi: 'Camera AI & Giám sát', en: 'AI Security Cameras', slugVi: 'camera-ai-giam-sat', slugEn: 'ai-security-cameras', imageKey: 'smart-lock' },
      { type: 'product', vi: 'Camera ngoài trời', en: 'Outdoor Cameras', slugVi: 'camera-ngoai-troi', slugEn: 'outdoor-cameras', parentSlugVi: 'camera-ai-giam-sat', imageKey: 'smart-lock' },

      { type: 'product', vi: 'Chiếu sáng & Công tắc', en: 'Lighting & Switches', slugVi: 'chieu-sang-cong-tac', slugEn: 'lighting-switches', imageKey: 'lamp' },
      { type: 'product', vi: 'Công tắc cảm ứng Zigbee', en: 'Zigbee Touch Switches', slugVi: 'cong-tac-zigbee', slugEn: 'zigbee-touch-switches', parentSlugVi: 'chieu-sang-cong-tac', imageKey: 'lamp-2' },

      { type: 'product', vi: 'Gia dụng thông minh', en: 'Smart Appliances', slugVi: 'gia-dung-thong-minh', slugEn: 'smart-appliances', imageKey: 'robot-vac' },

      // Content categories (1–3 levels)
      { type: 'post', vi: 'Giải pháp nhà thông minh', en: 'Smart Home Solutions', slugVi: 'giai-phap-nha-thong-minh', slugEn: 'smart-home-solutions', imageKey: 'smart-lock' },
      { type: 'post', vi: 'Căn hộ & Chung cư', en: 'Apartments', slugVi: 'giai-phap-can-ho', slugEn: 'apartment-solutions', parentSlugVi: 'giai-phap-nha-thong-minh', imageKey: 'post-workspace' },
      { type: 'post', vi: 'Combo an ninh 24/7', en: '24/7 Security Bundles', slugVi: 'combo-an-ninh-24-7', slugEn: '24-7-security-bundles', parentSlugVi: 'giai-phap-can-ho', imageKey: 'smart-lock' },

      { type: 'post', vi: 'Kỹ thuật lắp đặt', en: 'Installation Guides', slugVi: 'ky-thuat-lap-dat', slugEn: 'installation-guides', imageKey: 'post-guide' },
      { type: 'post', vi: 'Sơ đồ đấu nối Zigbee', en: 'Zigbee Wiring Diagrams', slugVi: 'so-do-zigbee', slugEn: 'zigbee-wiring', parentSlugVi: 'ky-thuat-lap-dat', imageKey: 'post-guide' },
    ],
    products: [
      {
        skuPrefix: 'IO-LK', uom: 'Bộ', categorySlugVi: 'an-ninh-khoa-thong-minh', categoryNameVi: 'An ninh & Khóa thông minh',
        vi: 'Khóa cửa vân tay nhận diện khuôn mặt 3D Pro', en: '3D Face & Fingerprint Smart Door Lock Pro',
        slugVi: 'khoa-cua-van-tay-khuon-mat-3d-pro', slugEn: '3d-face-smart-door-lock-pro',
        descVi: '<p>Mở khóa 6 phương thức: Face ID 3D, vân tay bán dẫn, thẻ NFC, mã số, App và chìa cơ.</p>',
        descEn: '<p>6-in-1 unlocking: 3D Face ID, semiconductor fingerprint, NFC, PIN, app, and mechanical key.</p>',
        price: 7490000, compareAtPrice: 8500000, costPrice: 4900000, tags: ['smartlock', 'security'],
        imageKey: 'smart-lock',
      },
      {
        skuPrefix: 'IO-CM', uom: 'Chiếc', categorySlugVi: 'camera-ai-giam-sat', categoryNameVi: 'Camera AI & Giám sát',
        vi: 'Camera WiFi 2K AI xoay 360 độ nhận diện người', en: '2K 360° AI Human-Detection WiFi Camera',
        slugVi: 'camera-wifi-2k-ai-360', slugEn: '2k-360-ai-wifi-camera',
        descVi: '<p>Cảnh báo chuyển động người chính xác, đàm thoại 2 chiều và lưu trữ thẻ nhớ/Cloud.</p>',
        descEn: '<p>Accurate on-device human detection, two-way audio, and local/cloud recording.</p>',
        price: 990000, compareAtPrice: 1250000, costPrice: 540000, tags: ['camera', 'ai'],
        imageKey: 'smart-lock',
      },
      {
        skuPrefix: 'IO-SW', uom: 'Chiếc', categorySlugVi: 'chieu-sang-cong-tac', categoryNameVi: 'Chiếu sáng & Công tắc',
        vi: 'Công tắc cảm ứng mặt kính 3 nút Zigbee/Matter', en: '3-Gang Glass Touch Switch (Zigbee/Matter)',
        slugVi: 'cong-tac-cam-ung-3-nut-matter', slugEn: '3-gang-glass-touch-switch-matter',
        descVi: '<p>Tương thích Apple Home, Google Home và Home Assistant, viền nhôm sang trọng.</p>',
        descEn: '<p>Works natively with Apple Home, Google Home, and Home Assistant.</p>',
        price: 680000, compareAtPrice: 790000, costPrice: 360000, tags: ['switch', 'matter'],
        imageKey: 'lamp',
      },
      {
        skuPrefix: 'IO-RB', uom: 'Chiếc', categorySlugVi: 'gia-dung-thong-minh', categoryNameVi: 'Gia dụng thông minh',
        vi: 'Robot hút bụi lau nhà LiDAR tự giặt giẻ S9', en: 'S9 LiDAR Robot Vacuum with Self-Wash Dock',
        slugVi: 'robot-hut-bui-lidar-s9', slugEn: 's9-lidar-robot-vacuum',
        descVi: '<p>Lực hút 8000Pa, vẽ bản đồ đa tầng chính xác và sấy khô giẻ bằng khí nóng.</p>',
        descEn: '<p>8000Pa suction, multi-floor LiDAR mapping, and hot-air mop drying dock.</p>',
        price: 12900000, compareAtPrice: 14900000, costPrice: 8900000, tags: ['robot', 'vacuum'],
        imageKey: 'robot-vac',
      },
      {
        skuPrefix: 'IO-HB', uom: 'Chiếc', categorySlugVi: 'chieu-sang-cong-tac', categoryNameVi: 'Chiếu sáng & Công tắc',
        vi: 'Bộ điều khiển trung tâm Hub Matter & Zigbee 3.0', en: 'Matter & Zigbee 3.0 Smart Home Hub',
        slugVi: 'hub-trung-tam-matter-zigbee', slugEn: 'matter-zigbee-smart-hub',
        descVi: '<p>Kết nối ổn định tới 128 thiết bị cảm biến, hỗ trợ cổng LAN PoE độ trễ siêu thấp.</p>',
        descEn: '<p>Supports up to 128 sensors with low-latency PoE Ethernet connectivity.</p>',
        price: 1150000, compareAtPrice: 1350000, costPrice: 640000, tags: ['hub', 'zigbee'],
        imageKey: 'electronics-desk',
      },
      {
        skuPrefix: 'IO-SN', uom: 'Chiếc', categorySlugVi: 'an-ninh-khoa-thong-minh', categoryNameVi: 'An ninh & Khóa thông minh',
        vi: 'Cảm biến đóng mở cửa Zigbee pin 2 năm', en: 'Zigbee Door & Window Sensor (2-Year Battery)',
        slugVi: 'cam-bien-cua-zigbee', slugEn: 'zigbee-door-window-sensor',
        descVi: '<p>Tự động bật đèn khi mở cửa và gửi cảnh báo tức thì về điện thoại khi vắng nhà.</p>',
        descEn: '<p>Triggers arrival lighting scenes and instant away-mode security alerts.</p>',
        price: 290000, compareAtPrice: 350000, costPrice: 145000, tags: ['sensor', 'security'],
        imageKey: 'smart-lock',
      },
      {
        skuPrefix: 'IO-AP', uom: 'Chiếc', categorySlugVi: 'gia-dung-thong-minh', categoryNameVi: 'Gia dụng thông minh',
        vi: 'Máy lọc không khí HEPA H13 cảm biến bụi mịn PM2.5', en: 'HEPA H13 Smart Air Purifier with PM2.5 Sensor',
        slugVi: 'may-loc-khong-khi-hepa-h13', slugEn: 'hepa-h13-smart-air-purifier',
        descVi: '<p>Lọc 99.97% bụi mịn PM2.5 cho phòng 50m², vận hành siêu êm 24dB ban đêm.</p>',
        descEn: '<p>Captures 99.97% PM2.5 for 50m² rooms with whisper-quiet 24dB sleep mode.</p>',
        price: 4290000, compareAtPrice: 4890000, costPrice: 2750000, tags: ['airpurifier', 'hepa'],
        imageKey: 'robot-vac',
      },
      {
        skuPrefix: 'IO-IR', uom: 'Chiếc', categorySlugVi: 'chieu-sang-cong-tac', categoryNameVi: 'Chiếu sáng & Công tắc',
        vi: 'Bộ điều khiển hồng ngoại WiFi cho điều hòa & TV', en: 'WiFi Universal IR Blaster for AC & TV',
        slugVi: 'bo-dieu-khien-hong-ngoai-wifi', slugEn: 'wifi-universal-ir-blaster',
        descVi: '<p>Bật tắt máy lạnh từ xa theo lịch biểu hoặc cảm biến nhiệt độ phòng.</p>',
        descEn: '<p>Automate air conditioners and TVs by schedule or room temperature.</p>',
        price: 390000, compareAtPrice: 460000, costPrice: 190000, tags: ['ir', 'automation'],
        imageKey: 'electronics-desk',
      },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Công ty Cổ phần Thiết bị IoT Á Châu', contactName: 'Vũ Quốc Tuấn', phone: '028 3622 4455', email: 'dist@asiaiot.vn', taxCode: '0317112244', address: 'Khu Công nghệ Cao, TP. Thủ Đức', debtBalance: 24000000, note: 'Nhập khẩu khóa vân tay, hub Matter và cảm biến.' },
      { code: 'SUP-002', name: 'Nhà phân phối Gia dụng Thông minh Hưng Thịnh', contactName: 'Phan Thanh Bình', phone: '024 3555 8899', email: 'sales@hungthinhsmart.vn', taxCode: '0108334455', address: 'Nam Từ Liêm, Hà Nội', debtBalance: 0, note: 'Robot hút bụi và máy lọc không khí bảo hành 24 tháng.' },
      { code: 'SUP-003', name: 'Công ty Vật tư Điện nhẹ & Mạng Toàn Cầu', contactName: 'Nguyễn Văn Toàn', phone: '0904 223 344', email: 'order@diennhetoancau.vn', taxCode: '0313445566', address: 'Quận Tân Bình, TP.HCM', debtBalance: 3800000, note: 'Phụ kiện thi công công tắc âm tường.' },
    ],
    posts: [
      {
        titleVi: 'Chuẩn Matter là gì và vì sao nên chọn cho nhà thông minh 2026?',
        titleEn: 'What Is Matter and Why Choose It for Your 2026 Smart Home?',
        slugVi: 'chuan-matter-nha-thong-minh-2026',
        slugEn: 'what-is-matter-smart-home-2026',
        excerptVi: 'Kết nối đa nền tảng Apple Home, Google Home và điều khiển cục bộ không phụ thuộc đám mây.',
        excerptEn: 'Cross-platform compatibility across Apple Home and Google Home with fast local control.',
        bodyVi: '<p>Matter giúp các thiết bị từ nhiều hãng hoạt động mượt mà chung một kịch bản tự động hóa.</p>',
        bodyEn: '<p>Matter unifies devices from different brands into reliable local automations.</p>',
        category: 'Giải pháp nhà thông minh',
        tags: ['matter', 'iot'],
        imageKey: 'post-ai',
      },
      {
        titleVi: '5 kịch bản tự động hóa giúp tiết kiệm 25% tiền điện mỗi tháng',
        titleEn: '5 Smart Home Automations That Cut Monthly Power Bills by 25%',
        slugVi: '5-kich-ban-tu-dong-hoa-tiet-kiem-dien',
        slugEn: '5-smart-automations-save-energy',
        excerptVi: 'Tự tắt máy lạnh khi cửa mở quá 3 phút và hẹn giờ thiết bị theo thói quen sinh hoạt.',
        excerptEn: 'Auto-pause AC when doors stay open and schedule standby appliances smartly.',
        bodyVi: '<p>Kết hợp cảm biến cửa và bộ điều khiển hồng ngoại giúp loại bỏ hoàn toàn tình trạng quên tắt thiết bị.</p>',
        bodyEn: '<p>Pairing door sensors with IR controllers prevents wasted cooling effortlessly.</p>',
        category: 'Giải pháp nhà thông minh',
        tags: ['automation', 'energy'],
        imageKey: 'smart-lock', galleryKeys: ['post-report'],
      },
      {
        titleVi: 'Checklist đi dây nguội (N) trước khi lắp công tắc thông minh',
        titleEn: 'Neutral Wire Checklist Before Installing Smart Switches',
        slugVi: 'checklist-di-day-nguoi-cong-tac-thong-minh',
        slugEn: 'neutral-wire-checklist-smart-switches',
        excerptVi: 'Đảm bảo đế âm chuẩn chữ nhật/vuông và dây trung tính cho độ ổn định cao nhất.',
        excerptEn: 'Verify wall-box depth and neutral wiring for rock-solid Zigbee relays.',
        bodyVi: '<p>Chuẩn bị hạ tầng điện ngay từ giai đoạn hoàn thiện thô giúp lắp đặt nhanh và đẹp mắt.</p>',
        bodyEn: '<p>Preparing clean neutral lines during rough-in guarantees reliable operation.</p>',
        category: 'Kỹ thuật lắp đặt',
        tags: ['wiring', 'installation'],
        imageKey: 'post-guide',
      },
    ],
    inquirySubject: 'Khảo sát lắp đặt trọn gói nhà thông minh cho căn hộ 3 phòng ngủ',
    inquiryMessage: 'Gia đình chuẩn bị nhận bàn giao căn hộ 110m², cần tư vấn gói khóa vân tay, công tắc Matter và camera.',
  },
  multi_category_showcase: SHOWCASE_MULTI_CATEGORY_PACK,
};
