#!/usr/bin/env node
/**
 * TM-Admin Standalone Customizable MongoDB Seeder (CLI)
 * -----------------------------------------------------
 * Modular, deterministic, idempotent CLI seeder aligned with Seed Studio UI.
 *
 * Key capabilities:
 *  - 11 composable modules with automatic dependency resolution
 *  - 4 bilingual industry templates (office_tech, fashion_retail, fnb_cafe, electronics_iot)
 *  - 3 scale profiles (minimal, standard, large)
 *  - Execution modes: dry_run, upsert_missing (default), refresh_seeded
 *  - Safe purge (--purge-seeded) removing ONLY `_seedTag: 'tm-admin-seed'` on non-core collections
 *  - JSON preset support (--config=seed.config.json exported from Seed Studio)
 *  - Provisions separate Root account (SEED_ROOT_*, role: `root`) and Admin account
 *    (SEED_ADMIN_*, role: `admin` only — never root)
 *
 * Usage:
 *   pnpm seed
 *   pnpm seed:core
 *   node scripts/seed.mjs --industry=fashion_retail --scale=large --brand="Sora Fashion"
 *   node scripts/seed.mjs --modules=core,catalog,sales,finance --mode=dry_run
 *   node scripts/seed.mjs --config=tm-admin-seed-config.json
 *   node scripts/seed.mjs --purge-seeded
 *   node scripts/seed.mjs --help
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = 'scrypt';
const SEED_TAG = 'tm-admin-seed';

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

const MODULE_DEPS = {
  core: [],
  warehouses: [],
  catalog: [],
  crm: [],
  promotions: [],
  sales: ['catalog', 'crm', 'warehouses'],
  shipping: ['sales'],
  purchasing: ['catalog', 'warehouses'],
  finance: ['sales', 'purchasing'],
  hr: ['warehouses'],
  cms: ['catalog'],
};

const ALL_MODULES = Object.keys(MODULE_DEPS);

const SCALE_PROFILES = {
  minimal: { products: 4, customers: 3, orders: 3, quotations: 1, purchaseOrders: 1, financeTx: 2, staff: 2, posts: 1, inquiries: 1, notifications: 2 },
  standard: { products: 8, customers: 6, orders: 8, quotations: 2, purchaseOrders: 2, financeTx: 6, staff: 4, posts: 3, inquiries: 3, notifications: 4 },
  large: { products: 14, customers: 12, orders: 20, quotations: 5, purchaseOrders: 4, financeTx: 14, staff: 8, posts: 5, inquiries: 6, notifications: 8 },
};

const INDUSTRIES = {
  office_tech: {
    brandName: 'TM Admin',
    legalName: 'Công ty TNHH Giải pháp TM Admin',
    email: 'contact@tm-admin.local',
    website: 'https://tm-admin.local',
    address: '268 Lý Thường Kiệt, Quận 10, TP. Hồ Chí Minh',
    hotline: '1900 6868',
    categories: [
      { vi: 'Thiết bị văn phòng', en: 'Office Equipment', slugVi: 'thiet-bi-van-phong', slugEn: 'office-equipment' },
      { vi: 'Phụ kiện công nghệ', en: 'Tech Accessories', slugVi: 'phu-kien-cong-nghe', slugEn: 'tech-accessories' },
      { vi: 'Nội thất làm việc', en: 'Workspace Furniture', slugVi: 'noi-that-lam-viec', slugEn: 'workspace-furniture' },
      { vi: 'Vật tư tiêu hao', en: 'Consumables', slugVi: 'vat-tu-tieu-hao', slugEn: 'consumables' },
      { vi: 'Màn hình & Hiển thị', en: 'Monitors & Displays', slugVi: 'man-hinh-hien-thi', slugEn: 'monitors-displays', parentSlugVi: 'thiet-bi-van-phong' },
      { vi: 'Màn hình 4K Đồ họa', en: '4K Creator Monitors', slugVi: 'man-hinh-4k-do-hoa', slugEn: '4k-creator-monitors', parentSlugVi: 'man-hinh-hien-thi' },
      { vi: 'Máy in & Thiết bị mã vạch', en: 'Printers & Barcode', slugVi: 'may-in-ma-vach', slugEn: 'printers-barcode', parentSlugVi: 'thiet-bi-van-phong' },
      { vi: 'Máy in nhiệt A6', en: 'Thermal A6 Printers', slugVi: 'may-in-nhiet-a6', slugEn: 'thermal-a6-printers', parentSlugVi: 'may-in-ma-vach' },
      { vi: 'Bàn phím & Chuột', en: 'Keyboards & Mice', slugVi: 'ban-phim-chuot', slugEn: 'keyboards-mice', parentSlugVi: 'phu-kien-cong-nghe' },
      { vi: 'Bàn phím cơ không dây', en: 'Wireless Mechanical Keyboards', slugVi: 'ban-phim-co-khong-day', slugEn: 'wireless-mechanical-keyboards', parentSlugVi: 'ban-phim-chuot' },
      { vi: 'Ghế công thái học', en: 'Ergonomic Chairs', slugVi: 'ghe-cong-thai-hoc-ot', slugEn: 'ergonomic-chairs', parentSlugVi: 'noi-that-lam-viec' },
      { vi: 'Ghế lưới tựa đầu', en: 'Mesh Headrest Chairs', slugVi: 'ghe-luoi-tua-dau', slugEn: 'mesh-headrest-chairs', parentSlugVi: 'ghe-cong-thai-hoc-ot' },
    ],
    products: [
      { sku: 'TM-KB-001', vi: 'Bàn phím cơ không dây Pro 75%', en: 'Pro 75% Wireless Mechanical Keyboard', cat: 1, price: 2490000, cost: 1650000, stock: 42, uom: 'Chiếc' },
      { sku: 'TM-MS-002', vi: 'Chuột công thái học Silent Master', en: 'Silent Master Ergonomic Mouse', cat: 1, price: 1690000, cost: 1100000, stock: 65, uom: 'Chiếc' },
      { sku: 'TM-MN-003', vi: 'Màn hình 27 inch 4K IPS USB-C 90W', en: '27-inch 4K IPS USB-C 90W Monitor', cat: 0, price: 9490000, cost: 7200000, stock: 8, uom: 'Chiếc' },
      { sku: 'TM-CH-004', vi: 'Ghế công thái học lưới AeroMesh', en: 'AeroMesh Ergonomic Chair', cat: 2, price: 6850000, cost: 4600000, stock: 19, uom: 'Chiếc' },
      { sku: 'TM-DK-005', vi: 'Bàn nâng hạ thông minh Dual Motor 140x70', en: 'Dual Motor Standing Desk 140x70', cat: 2, price: 8900000, cost: 6100000, stock: 14, uom: 'Bộ' },
      { sku: 'TM-HB-006', vi: 'Hub chuyển đổi USB-C 11-in-1 4K60Hz', en: '11-in-1 USB-C Hub 4K60Hz', cat: 1, price: 1250000, cost: 780000, stock: 54, uom: 'Chiếc' },
      { sku: 'TM-PR-007', vi: 'Máy in tem vận đơn nhiệt XPrint A6', en: 'XPrint A6 Thermal Label Printer', cat: 0, price: 1850000, cost: 1200000, stock: 0, uom: 'Chiếc' },
      { sku: 'TM-PP-008', vi: 'Giấy decal nhiệt A6 (500 tem/tệp)', en: 'Thermal Label Paper A6 (500 sheets)', cat: 3, price: 95000, cost: 52000, stock: 180, uom: 'Tệp' },
      { sku: 'TM-WC-009', vi: 'Webcam Hội nghị 4K HDR Auto-Focus', en: '4K HDR Conference Webcam', cat: 0, price: 3290000, cost: 2200000, stock: 22, uom: 'Chiếc' },
      { sku: 'TM-LP-010', vi: 'Đèn thanh treo màn hình chống chói LED', en: 'Anti-Glare Monitor Light Bar', cat: 1, price: 890000, cost: 520000, stock: 47, uom: 'Chiếc' },
      { sku: 'TM-AM-011', vi: 'Tay đỡ màn hình khí nén chịu tải 12kg', en: 'Pneumatic Monitor Arm 12kg', cat: 2, price: 1350000, cost: 840000, stock: 31, uom: 'Bộ' },
      { sku: 'TM-HD-012', vi: 'Tai nghe chống ồn chủ động Office ANC', en: 'Office ANC Wireless Headset', cat: 1, price: 2790000, cost: 1850000, stock: 26, uom: 'Chiếc' },
      { sku: 'TM-UP-013', vi: 'Bộ lưu điện UPS Offline 1000VA', en: 'Offline UPS 1000VA Backup', cat: 0, price: 2150000, cost: 1550000, stock: 12, uom: 'Chiếc' },
      { sku: 'TM-CB-014', vi: 'Cáp sạc bọc dù USB-C 240W 2m', en: 'Braided USB-C 240W Cable 2m', cat: 3, price: 245000, cost: 125000, stock: 120, uom: 'Sợi' },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Công ty TNHH Phân phối Thiết bị Số Minh Quang', contact: 'Phạm Hữu Nghĩa', phone: '028 3899 1122', email: 'sales@minhquangtech.vn', debt: 18500000 },
      { code: 'SUP-002', name: 'Xưởng Nội thất Văn phòng Đông Á', contact: 'Lê Hoàng Nam', phone: '024 3788 5566', email: 'b2b@noithatdonga.vn', debt: 0 },
      { code: 'SUP-003', name: 'Công ty Vật tư In ấn & Đóng gói Sài Gòn', contact: 'Võ Thị Thanh Tâm', phone: '0903 778 899', email: 'order@vattusaigon.vn', debt: 4200000 },
    ],
  },
  fashion_retail: {
    brandName: 'Sora Studio Fashion',
    legalName: 'Công ty TNHH Thời trang Sora Việt Nam',
    email: 'hello@sorafashion.local',
    website: 'https://sorafashion.local',
    address: '124 Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh',
    hotline: '1900 8822',
    categories: [
      { vi: 'Áo sơ mi & Tops', en: 'Shirts & Tops', slugVi: 'ao-so-mi-tops', slugEn: 'shirts-tops' },
      { vi: 'Quần & Chân váy', en: 'Trousers & Skirts', slugVi: 'quan-chan-vay', slugEn: 'trousers-skirts' },
      { vi: 'Áo khoác & Blazer', en: 'Outerwear & Blazers', slugVi: 'ao-khoac-blazer', slugEn: 'outerwear-blazers' },
      { vi: 'Phụ kiện thời trang', en: 'Fashion Accessories', slugVi: 'phu-kien-thoi-trang', slugEn: 'fashion-accessories' },
    ],
    products: [
      { sku: 'SR-TP-001', vi: 'Áo sơ mi Linen cổ tàu dáng suông', en: 'Relaxed Mandarin Linen Shirt', cat: 0, price: 690000, cost: 340000, stock: 85, uom: 'Cái' },
      { sku: 'SR-BZ-002', vi: 'Blazer dáng suông 2 khuy Wool Blend', en: 'Tailored Wool-Blend Blazer', cat: 2, price: 1890000, cost: 980000, stock: 28, uom: 'Cái' },
      { sku: 'SR-TR-003', vi: 'Quần âu ống rộng xếp ly lưng cao', en: 'High-Waist Pleated Wide Trousers', cat: 1, price: 890000, cost: 430000, stock: 64, uom: 'Cái' },
      { sku: 'SR-TS-004', vi: 'Áo thun Cotton Compact 260gsm', en: 'Heavyweight Compact Cotton Tee', cat: 0, price: 390000, cost: 165000, stock: 140, uom: 'Cái' },
      { sku: 'SR-SK-005', vi: 'Chân váy midi chữ A chất kaki Nhật', en: 'Japanese Twill A-Line Midi Skirt', cat: 1, price: 780000, cost: 370000, stock: 42, uom: 'Cái' },
      { sku: 'SR-JK-006', vi: 'Áo khoác Trench Coat chống thấm nhẹ', en: 'Water-Repellent Trench Coat', cat: 2, price: 2290000, cost: 1180000, stock: 15, uom: 'Cái' },
      { sku: 'SR-BG-007', vi: 'Túi Tote da bò thật Minimalist', en: 'Minimalist Genuine Leather Tote', cat: 3, price: 1650000, cost: 820000, stock: 24, uom: 'Chiếc' },
      { sku: 'SR-BL-008', vi: 'Thắt lưng da Ý khóa kim loại mờ', en: 'Matte Buckle Italian Leather Belt', cat: 3, price: 590000, cost: 260000, stock: 55, uom: 'Chiếc' },
      { sku: 'SR-KN-009', vi: 'Áo len Cardigan dệt kim mỏng Merino', en: 'Fine Merino Knit Cardigan', cat: 2, price: 1250000, cost: 620000, stock: 33, uom: 'Cái' },
      { sku: 'SR-DN-010', vi: 'Quần Jeans ống đứng Selvedge 13oz', en: '13oz Straight Selvedge Jeans', cat: 1, price: 1190000, cost: 580000, stock: 49, uom: 'Cái' },
      { sku: 'SR-PL-011', vi: 'Áo Polo dệt Pique thoáng khí', en: 'Breathable Pique Knit Polo', cat: 0, price: 540000, cost: 245000, stock: 96, uom: 'Cái' },
      { sku: 'SR-SC-012', vi: 'Khăn lụa tơ tằm họa tiết tối giản', en: 'Minimalist Pure Silk Scarf', cat: 3, price: 480000, cost: 210000, stock: 38, uom: 'Chiếc' },
      { sku: 'SR-DR-013', vi: 'Đầm sơ mi Poplin thắt eo thanh lịch', en: 'Belted Poplin Shirt Dress', cat: 0, price: 1390000, cost: 680000, stock: 7, uom: 'Cái' },
      { sku: 'SR-CP-014', vi: 'Mũ lưỡi trai Kaki thêu nổi Logo', en: 'Embroidered Twill Baseball Cap', cat: 3, price: 290000, cost: 115000, stock: 74, uom: 'Chiếc' },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Xưởng May Xuất Khẩu Hoàng Gia', contact: 'Nguyễn Minh Tâm', phone: '028 3811 2233', email: 'sx@hoanggiagarment.vn', debt: 24000000 },
      { code: 'SUP-002', name: 'Công ty Dệt Vải Tự Nhiên Lâm Đồng', contact: 'Trần Bích Ngọc', phone: '0263 382 4455', email: 'sales@lamdongtextile.vn', debt: 6500000 },
      { code: 'SUP-003', name: 'Xưởng Phụ Kiện Da Thủ Công An Khang', contact: 'Lê Quốc Đạt', phone: '0909 556 778', email: 'order@ankhangleather.vn', debt: 0 },
    ],
  },
  fnb_cafe: {
    brandName: 'Kōhī Roastery & Bakery',
    legalName: 'Công ty TNHH Rang Xay & Bánh Kōhī',
    email: 'order@kohiroastery.local',
    website: 'https://kohiroastery.local',
    address: '56 Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh',
    hotline: '1900 5544',
    categories: [
      { vi: 'Cà phê đặc sản & Espresso', en: 'Specialty Coffee', slugVi: 'ca-phe-dac-san', slugEn: 'specialty-coffee' },
      { vi: 'Trà thủ công & Matcha', en: 'Artisan Tea & Matcha', slugVi: 'tra-thu-cong-matcha', slugEn: 'artisan-tea-matcha' },
      { vi: 'Bánh ngọt & Pastry', en: 'Bakery & Pastry', slugVi: 'banh-ngot-pastry', slugEn: 'bakery-pastry' },
      { vi: 'Hạt rang & Dụng cụ pha', en: 'Roasted Beans & Gear', slugVi: 'hat-rang-dung-cu', slugEn: 'roasted-beans-gear' },
    ],
    products: [
      { sku: 'KH-CF-001', vi: 'Cold Brew ủ lạnh 18 giờ Cầu Đất', en: '18h Cau Dat Cold Brew', cat: 0, price: 65000, cost: 19000, stock: 120, uom: 'Ly' },
      { sku: 'KH-CF-002', vi: 'Oat Milk Latte hạt Arabica rang vừa', en: 'Medium Roast Oat Milk Latte', cat: 0, price: 72000, cost: 24000, stock: 150, uom: 'Ly' },
      { sku: 'KH-MT-003', vi: 'Uji Matcha Ceremonial Latte', en: 'Ceremonial Uji Matcha Latte', cat: 1, price: 78000, cost: 28000, stock: 95, uom: 'Ly' },
      { sku: 'KH-BK-004', vi: 'Bánh sừng bò bơ Pháp Croissant', en: 'French Butter Croissant', cat: 2, price: 55000, cost: 18000, stock: 48, uom: 'Chiếc' },
      { sku: 'KH-BN-005', vi: 'Hạt Arabica Cầu Đất Washed 250g', en: 'Cau Dat Washed Arabica 250g', cat: 3, price: 245000, cost: 125000, stock: 75, uom: 'Gói' },
      { sku: 'KH-BN-006', vi: 'Hạt Espresso House Blend 1kg (B2B)', en: 'House Espresso Blend 1kg', cat: 3, price: 590000, cost: 340000, stock: 42, uom: 'Túi' },
      { sku: 'KH-BK-007', vi: 'Bánh Tiramisu Espresso thủ công', en: 'Artisan Espresso Tiramisu', cat: 2, price: 85000, cost: 32000, stock: 26, uom: 'Phần' },
      { sku: 'KH-TE-008', vi: 'Trà Oolong Đào Nhài lạnh', en: 'Iced Peach Jasmine Oolong', cat: 1, price: 62000, cost: 17000, stock: 110, uom: 'Ly' },
      { sku: 'KH-GR-009', vi: 'Phễu lọc Pour-Over V60 gốm sứ Nhật', en: 'Japanese Ceramic V60 Dripper', cat: 3, price: 480000, cost: 260000, stock: 18, uom: 'Chiếc' },
      { sku: 'KH-BK-010', vi: 'Bánh Canelé Bordeaux vani Madagascar', en: 'Madagascar Vanilla Canelé', cat: 2, price: 49000, cost: 16000, stock: 34, uom: 'Chiếc' },
      { sku: 'KH-CF-011', vi: 'Cà phê Muối kem béo Sài Gòn', en: 'Saigon Salted Cream Coffee', cat: 0, price: 58000, cost: 16500, stock: 140, uom: 'Ly' },
      { sku: 'KH-BN-012', vi: 'Hộp 10 túi lọc Drip Bag tiện lợi', en: 'Specialty Drip Bag Box (10 pcs)', cat: 3, price: 195000, cost: 92000, stock: 64, uom: 'Hộp' },
      { sku: 'KH-GR-013', vi: 'Bình giữ nhiệt Barista Tumbler 450ml', en: 'Barista Insulated Tumbler 450ml', cat: 3, price: 390000, cost: 195000, stock: 29, uom: 'Bình' },
      { sku: 'KH-BK-014', vi: 'Bánh Basque Burnt Cheesecake vị vani', en: 'Basque Burnt Cheesecake Slice', cat: 2, price: 89000, cost: 34000, stock: 12, uom: 'Phần' },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Nông trại Cà phê Đặc sản Cầu Đất', contact: 'Nguyễn Văn Sơn', phone: '0263 391 2200', email: 'farm@caudatcoffee.vn', debt: 12000000 },
      { code: 'SUP-002', name: 'Công ty Nguyên liệu Sữa & Bơ Nhập Khẩu', contact: 'Phạm Thúy Hằng', phone: '028 3744 8899', email: 'b2b@dairymaster.vn', debt: 5400000 },
      { code: 'SUP-003', name: 'Bao bì Giấy Kraft & Ly Thân Thiện EcoPack', contact: 'Đỗ Thanh Hải', phone: '0908 667 889', email: 'sales@ecopack.vn', debt: 0 },
    ],
  },
  electronics_iot: {
    brandName: 'Nexa SmartHome & IoT',
    legalName: 'Công ty Cổ phần Giải pháp IoT Nexa',
    email: 'sales@nexaiot.local',
    website: 'https://nexaiot.local',
    address: '92 Khu Công nghệ Cao, Quận 9, TP. Hồ Chí Minh',
    hotline: '1900 9977',
    categories: [
      { vi: 'Bộ điều khiển trung tâm', en: 'Smart Hubs & Gateways', slugVi: 'bo-dieu-khien-trung-tam', slugEn: 'smart-hubs' },
      { vi: 'Cảm biến & An ninh', en: 'Sensors & Security', slugVi: 'cam-bien-an-ninh', slugEn: 'sensors-security' },
      { vi: 'Chiếu sáng thông minh', en: 'Smart Lighting', slugVi: 'chieu-sang-thong-minh', slugEn: 'smart-lighting' },
      { vi: 'Công tắc & Năng lượng', en: 'Switches & Energy', slugVi: 'cong-tac-nang-luong', slugEn: 'switches-energy' },
    ],
    products: [
      { sku: 'NX-HB-001', vi: 'Bộ trung tâm Matter & Zigbee 3.0 Pro', en: 'Matter & Zigbee 3.0 Pro Hub', cat: 0, price: 1890000, cost: 1180000, stock: 38, uom: 'Bộ' },
      { sku: 'NX-CM-002', vi: 'Camera AI ngoài trời 2K PoE nhìn đêm màu', en: '2K PoE Color Night AI Camera', cat: 1, price: 2450000, cost: 1620000, stock: 26, uom: 'Chiếc' },
      { sku: 'NX-LK-003', vi: 'Khóa cửa vân tay nhận diện khuôn mặt 3D', en: '3D Face-ID Smart Door Lock', cat: 1, price: 7990000, cost: 5400000, stock: 11, uom: 'Bộ' },
      { sku: 'NX-SW-004', vi: 'Công tắc cảm ứng mặt kính 3 nút Zigbee', en: '3-Gang Zigbee Glass Touch Switch', cat: 3, price: 690000, cost: 390000, stock: 95, uom: 'Chiếc' },
      { sku: 'NX-SN-005', vi: 'Cảm biến hiện diện Radar mmWave 24GHz', en: '24GHz mmWave Presence Sensor', cat: 1, price: 750000, cost: 420000, stock: 64, uom: 'Chiếc' },
      { sku: 'NX-LT-006', vi: 'Đèn Downlight âm trần RGBCW Matter 12W', en: '12W Matter RGBCW Downlight', cat: 2, price: 420000, cost: 225000, stock: 160, uom: 'Chiếc' },
      { sku: 'NX-CT-007', vi: 'Động cơ rèm tự động kéo tay êm ái', en: 'Silent Automated Curtain Motor', cat: 3, price: 3150000, cost: 2100000, stock: 19, uom: 'Bộ' },
      { sku: 'NX-PM-008', vi: 'Ổ cắm thông minh đo công suất 16A', en: '16A Energy Monitoring Smart Plug', cat: 3, price: 320000, cost: 175000, stock: 110, uom: 'Chiếc' },
      { sku: 'NX-SN-009', vi: 'Cảm biến nhiệt độ & độ ẩm màn hình E-Ink', en: 'E-Ink Temp & Humidity Sensor', cat: 1, price: 450000, cost: 240000, stock: 72, uom: 'Chiếc' },
      { sku: 'NX-LT-010', vi: 'Dây LED COB thông minh 5m 24V Dimming', en: '5m 24V Smart COB LED Strip', cat: 2, price: 890000, cost: 490000, stock: 45, uom: 'Cuộn' },
      { sku: 'NX-PN-011', vi: 'Bảng điều khiển tường màn hình cảm ứng 4"', en: '4-inch In-Wall Smart Touch Panel', cat: 0, price: 3690000, cost: 2450000, stock: 16, uom: 'Bộ' },
      { sku: 'NX-SN-012', vi: 'Cảm biến rò rỉ nước & van khóa tự động', en: 'Water Leak Sensor & Auto Valve', cat: 1, price: 1490000, cost: 910000, stock: 21, uom: 'Bộ' },
      { sku: 'NX-IR-013', vi: 'Bộ điều khiển hồng ngoại điều hòa TV Wi-Fi', en: 'Universal Wi-Fi IR Blaster', cat: 0, price: 350000, cost: 185000, stock: 88, uom: 'Chiếc' },
      { sku: 'NX-CB-014', vi: 'Aptomat thông minh 63A chống giật RCBO', en: '63A Smart Metering RCBO Breaker', cat: 3, price: 1290000, cost: 790000, stock: 29, uom: 'Chiếc' },
    ],
    suppliers: [
      { code: 'SUP-001', name: 'Công ty Linh kiện Bán dẫn & IoT Á Châu', contact: 'Hoàng Đức Thịnh', phone: '028 3733 9900', email: 'b2b@asiaiot.vn', debt: 31000000 },
      { code: 'SUP-002', name: 'Nhà máy Thiết bị Chiếu sáng LED Việt Đức', contact: 'Nguyễn Thành Công', phone: '024 3666 7788', email: 'factory@vietducled.vn', debt: 9500000 },
      { code: 'SUP-003', name: 'Công ty Giải pháp An ninh & Khóa điện tử ProLock', contact: 'Lê Minh Tuấn', phone: '0902 889 900', email: 'supply@prolock.vn', debt: 0 },
    ],
  },
};

const CUSTOMER_POOL = [
  { name: 'Công ty CP Công nghệ Sáng Tạo Việt', phone: '0908 112 233', email: 'procurement@sangtaoviet.vn', segment: 'wholesale', address: 'Tầng 12, Tòa nhà Viettel, Quận 10, TP.HCM' },
  { name: 'Nguyễn Minh Quân', phone: '0918 445 566', email: 'minhquan.dev@example.com', segment: 'vip', address: '88 Nguyễn Huệ, Quận 1, TP.HCM' },
  { name: 'Trần Thị Mỹ Duyên', phone: '0938 776 655', email: 'myduyen.tran@example.com', segment: 'retail', address: '214 Phan Xích Long, Phú Nhuận, TP.HCM' },
  { name: 'Studio Thiết kế Kiến trúc Bắc Hà', phone: '0989 221 100', email: 'ops@bachastudio.vn', segment: 'wholesale', address: '68 Lê Văn Lương, Thanh Xuân, Hà Nội' },
  { name: 'Lê Hoàng Phúc', phone: '0977 334 455', email: 'hoangphuc.le@example.com', segment: 'retail', address: '15 Bạch Đằng, Hải Châu, Đà Nẵng' },
  { name: 'Phạm Gia Hân', phone: '0905 881 199', email: 'giahan.pham@example.com', segment: 'vip', address: '45 Pasteur, Quận 3, TP.HCM' },
  { name: 'Công ty TNHH Thương mại Nam Phương', phone: '028 3844 5511', email: 'purchasing@namphuong.vn', segment: 'wholesale', address: '182 Cộng Hòa, Tân Bình, TP.HCM' },
  { name: 'Đỗ Quốc Khánh', phone: '0912 667 788', email: 'quockhanh.do@example.com', segment: 'retail', address: '29 Láng Hạ, Đống Đa, Hà Nội' },
  { name: 'Võ Thị Bảo Trâm', phone: '0934 552 211', email: 'baotram.vo@example.com', segment: 'vip', address: '101 Nguyễn Văn Trỗi, Phú Nhuận, TP.HCM' },
  { name: 'Huỳnh Tấn Phát', phone: '0966 443 322', email: 'tanphat.huynh@example.com', segment: 'retail', address: '72 Đường 30/4, Ninh Kiều, Cần Thơ' },
  { name: 'Tập đoàn Bán lẻ Đông Dương', phone: '024 3977 8800', email: 'vendor@dongduongretail.vn', segment: 'wholesale', address: '83 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội' },
  { name: 'Bùi Thanh Tùng', phone: '0909 774 433', email: 'thanhtung.bui@example.com', segment: 'retail', address: '33 Lê Lợi, TP. Huế' },
];

const STAFF_POOL = [
  { code: 'NV-001', name: 'Trần Quốc Bảo', dept: 'Vận hành & Kho', pos: 'Trưởng kho tổng', salary: 16500000, allowance: 1800000, phone: '0909 111 222' },
  { code: 'NV-002', name: 'Nguyễn Ngọc Linh', dept: 'Kinh doanh', pos: 'Chuyên viên tư vấn B2B', salary: 14000000, allowance: 1500000, phone: '0914 222 333' },
  { code: 'NV-003', name: 'Phạm Hoàng Minh', dept: 'Bán lẻ POS', pos: 'Thu ngân & Bán hàng', salary: 10500000, allowance: 1000000, phone: '0932 444 555' },
  { code: 'NV-004', name: 'Đặng Thị Phương Thảo', dept: 'Tài chính - Kế toán', pos: 'Kế toán tổng hợp', salary: 17000000, allowance: 1500000, phone: '0978 666 777' },
  { code: 'NV-005', name: 'Lê Minh Khang', dept: 'Vận hành & Kho', pos: 'Quản lý chi nhánh Đà Nẵng', salary: 15000000, allowance: 1500000, phone: '0935 555 666' },
  { code: 'NV-006', name: 'Nguyễn Thu Hà', dept: 'Vận hành & Kho', pos: 'Quản lý kho Hà Nội', salary: 15500000, allowance: 1500000, phone: '0912 333 444' },
  { code: 'NV-007', name: 'Võ Quang Huy', dept: 'Marketing & Nội dung', pos: 'Chuyên viên nội dung số', salary: 13000000, allowance: 1200000, phone: '0903 998 877' },
  { code: 'NV-008', name: 'Trương Mỹ Anh', dept: 'Chăm sóc khách hàng', pos: 'Chuyên viên hỗ trợ đơn hàng', salary: 11500000, allowance: 1000000, phone: '0919 887 766' },
];

function createSeededRng(seed) {
  let state = (Math.floor(Number(seed) || 2026) >>> 0) || 2026;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function printHelp() {
  console.log(`
TM-Admin Customizable MongoDB Seeder
====================================

Usage:
  pnpm seed                                  Seed standard office_tech dataset + root & admin accounts
  pnpm seed:core                             Seed core system data + root & admin accounts only
  node scripts/seed.mjs [options]

Options:
  --industry=<id>          office_tech | fashion_retail | fnb_cafe | electronics_iot (default: office_tech)
  --scale=<id>             minimal | standard | large (default: standard)
  --modules=<csv>          Comma list: ${ALL_MODULES.join(',')}
  --mode=<id>              dry_run | upsert_missing | refresh_seeded (default: upsert_missing)
  --brand=<name>           Override brand name in Company Profile
  --days=<n>               Spread orders/finance across N days (1..90, default: 14)
  --seed=<n>               Deterministic PRNG integer seed (default: 2026)
  --no-deps                Do not auto-include module dependencies
  --config=<file.json>     Load preset JSON exported from Seed Studio UI
  --core-only              Shorthand for --modules=core
  --purge-seeded           Safely remove ONLY documents tagged _seedTag='${SEED_TAG}' on non-core collections

Root Account (role: 'root' — full Seed Studio & permanent delete access):
  --root-email=<email>     Root email (env: SEED_ROOT_EMAIL, default: root@tm-admin.local)
  --root-username=<user>   Root username (env: SEED_ROOT_USERNAME, default: root)
  --root-name=<name>       Root display name (env: SEED_ROOT_NAME)
  --root-password=<pwd>    Root password >= 8 chars (env: SEED_ROOT_PASSWORD)
  --reset-root-password    Reset password of existing root account when password is supplied

Admin Account (role: 'admin' ONLY — no permanent delete, no Seed Studio):
  --admin-email=<email>    Admin email (env: SEED_ADMIN_EMAIL, default: admin@tm-admin.local)
  --admin-username=<user>  Admin username (env: SEED_ADMIN_USERNAME, default: admin)
  --admin-name=<name>      Admin display name (env: SEED_ADMIN_NAME)
  --admin-password=<pwd>   Admin password >= 8 chars (env: SEED_ADMIN_PASSWORD)
  --reset-admin-password   Reset password of existing admin account when password is supplied
  --skip-admin             Skip creating the secondary admin account (seed root only)
  --help, -h               Show this help message
`);
}

function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  const out = {
    help: false,
    coreOnly: false,
    purgeSeeded: false,
    resetRootPassword: false,
    resetAdminPassword: false,
    skipAdmin: false,
    industry: 'office_tech',
    scale: 'standard',
    mode: 'upsert_missing',
    modules: null,
    includeDependencies: true,
    brandName: '',
    daysSpan: 14,
    randomSeed: 2026,
    configPath: '',
    rootEmail: '',
    rootUsername: '',
    rootName: '',
    rootPassword: '',
    adminEmail: '',
    adminUsername: '',
    adminName: '',
    adminPassword: '',
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--core-only') out.coreOnly = true;
    else if (arg === '--purge-seeded') out.purgeSeeded = true;
    else if (arg === '--reset-root-password') out.resetRootPassword = true;
    else if (arg === '--reset-admin-password') out.resetAdminPassword = true;
    else if (arg === '--skip-admin') out.skipAdmin = true;
    else if (arg === '--no-deps') out.includeDependencies = false;
    else if (arg.startsWith('--industry=')) out.industry = arg.slice('--industry='.length).trim();
    else if (arg.startsWith('--scale=')) out.scale = arg.slice('--scale='.length).trim();
    else if (arg.startsWith('--mode=')) out.mode = arg.slice('--mode='.length).trim();
    else if (arg.startsWith('--modules=')) {
      out.modules = arg
        .slice('--modules='.length)
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--brand=')) out.brandName = arg.slice('--brand='.length).trim();
    else if (arg.startsWith('--days=')) out.daysSpan = Math.min(90, Math.max(1, Number(arg.slice('--days='.length)) || 14));
    else if (arg.startsWith('--seed=')) out.randomSeed = Math.floor(Number(arg.slice('--seed='.length)) || 2026);
    else if (arg.startsWith('--config=')) out.configPath = arg.slice('--config='.length).trim();
    else if (arg.startsWith('--root-email=')) out.rootEmail = arg.slice('--root-email='.length).trim();
    else if (arg.startsWith('--root-username=')) out.rootUsername = arg.slice('--root-username='.length).trim();
    else if (arg.startsWith('--root-name=')) out.rootName = arg.slice('--root-name='.length).trim();
    else if (arg.startsWith('--root-password=')) out.rootPassword = arg.slice('--root-password='.length);
    else if (arg.startsWith('--admin-email=')) out.adminEmail = arg.slice('--admin-email='.length).trim();
    else if (arg.startsWith('--admin-username=')) out.adminUsername = arg.slice('--admin-username='.length).trim();
    else if (arg.startsWith('--admin-name=')) out.adminName = arg.slice('--admin-name='.length).trim();
    else if (arg.startsWith('--admin-password=')) out.adminPassword = arg.slice('--admin-password='.length);
  }

  if (out.configPath) {
    const absPath = path.resolve(process.cwd(), out.configPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Seed config file not found: ${absPath}`);
    }
    const raw = JSON.parse(fs.readFileSync(absPath, 'utf8'));
    if (typeof raw.industry === 'string' && INDUSTRIES[raw.industry]) out.industry = raw.industry;
    if (typeof raw.scale === 'string' && SCALE_PROFILES[raw.scale]) out.scale = raw.scale;
    if (typeof raw.mode === 'string' && ['dry_run', 'upsert_missing', 'refresh_seeded'].includes(raw.mode)) out.mode = raw.mode;
    if (Array.isArray(raw.modules) && raw.modules.length > 0) out.modules = raw.modules.map(String);
    if (typeof raw.autoResolveDependencies === 'boolean') out.includeDependencies = raw.autoResolveDependencies;
    else if (typeof raw.includeDependencies === 'boolean') out.includeDependencies = raw.includeDependencies;
    if (typeof raw.brandName === 'string' && raw.brandName.trim()) out.brandName = raw.brandName.trim();
    const rawDays = raw.dateRangeDays ?? raw.daysSpan;
    if (Number.isFinite(Number(rawDays))) out.daysSpan = Math.min(90, Math.max(1, Math.floor(Number(rawDays))));
    const rawSeed = raw.seedNumber ?? raw.randomSeed;
    if (Number.isFinite(Number(rawSeed))) out.randomSeed = Math.floor(Number(rawSeed));
  }

  if (!INDUSTRIES[out.industry]) {
    throw new Error(`Unsupported --industry="${out.industry}". Allowed: ${Object.keys(INDUSTRIES).join(', ')}`);
  }
  if (!SCALE_PROFILES[out.scale]) {
    throw new Error(`Unsupported --scale="${out.scale}". Allowed: ${Object.keys(SCALE_PROFILES).join(', ')}`);
  }
  if (!['dry_run', 'upsert_missing', 'refresh_seeded'].includes(out.mode)) {
    throw new Error(`Unsupported --mode="${out.mode}". Allowed: dry_run, upsert_missing, refresh_seeded`);
  }

  return out;
}

const STUDIO_MODULE_ALIAS = {
  core_system: 'core',
  roles_rbac: 'core',
  warehouses_suppliers: 'warehouses',
  customers_crm: 'crm',
  sales_orders: 'sales',
  inventory_purchasing: 'purchasing',
  hr_payroll: 'hr',
  cms_content: 'cms',
};

function resolveModuleOrder(requested, includeDependencies) {
  const normalized = requested.map((m) => STUDIO_MODULE_ALIAS[m] ?? m);
  const validRequested = normalized.filter((m) => ALL_MODULES.includes(m));
  if (!includeDependencies) {
    return ALL_MODULES.filter((m) => validRequested.includes(m));
  }
  const visited = new Set();
  const visit = (id) => {
    if (visited.has(id)) return;
    for (const dep of MODULE_DEPS[id] ?? []) visit(dep);
    visited.add(id);
  };
  for (const id of validRequested) visit(id);
  return ALL_MODULES.filter((m) => visited.has(m));
}

function hashPasswordScrypt(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN);
  return `${SCRYPT_PREFIX}$${salt}$${derived.toString('hex')}`;
}

function generateStrongPassword(prefix = 'TmRoot') {
  return `${prefix}!${crypto.randomBytes(9).toString('base64url')}`;
}

function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function ymd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function buildSlugIndex(slugMap) {
  return Object.entries(slugMap)
    .filter(([locale, value]) => Boolean(locale) && Boolean(value))
    .map(([locale, value]) => ({ locale, value: String(value).trim().toLowerCase() }));
}

async function applyRecord(db, collectionName, filter, doc, opts, stats) {
  const col = db.collection(collectionName);
  const now = new Date();
  const stamped = opts.protectedCore
    ? { ...doc }
    : { ...doc, _seedTag: SEED_TAG, _seedModule: opts.moduleId, _seedIndustry: opts.industry };

  const existing = await col.findOne(filter, { projection: { _id: 1, _seedTag: 1 } });

  if (opts.mode === 'dry_run') {
    if (!existing) stats.inserted += 1;
    else stats.skipped += 1;
    return;
  }

  if (!existing) {
    await col.insertOne({
      ...stamped,
      createdAt: stamped.createdAt ?? now,
      updatedAt: stamped.updatedAt ?? now,
    });
    stats.inserted += 1;
    return;
  }

  if (opts.mode === 'refresh_seeded' && !opts.protectedCore && existing._seedTag === SEED_TAG) {
    const updateDoc = { ...stamped, updatedAt: now };
    delete updateDoc.createdAt;
    await col.updateOne({ _id: existing._id }, { $set: updateDoc });
    stats.updated += 1;
    return;
  }

  stats.skipped += 1;
}

async function runPurge(db, modules) {
  const allowedCollectionsByModule = {
    warehouses: ['warehouses'],
    catalog: ['categories', 'products'],
    crm: ['customer_segments', 'customers'],
    promotions: ['promotions'],
    sales: ['orders', 'quotations'],
    shipping: ['shipping_carriers', 'shipments'],
    purchasing: ['suppliers', 'purchase_orders', 'stock_movements'],
    finance: ['finance_transactions'],
    hr: ['staff', 'attendances', 'payrolls'],
    cms: ['menu_groups', 'menus', 'pages', 'posts', 'inquiries', 'notifications'],
  };

  const targetModules = modules && modules.length > 0 ? modules : Object.keys(allowedCollectionsByModule);
  const collections = new Set();
  for (const m of targetModules) {
    for (const c of allowedCollectionsByModule[m] ?? []) {
      if (!NEVER_PURGE_COLLECTIONS.has(c)) collections.add(c);
    }
  }

  const results = [];
  for (const colName of collections) {
    if (NEVER_PURGE_COLLECTIONS.has(colName)) continue;
    const res = await db.collection(colName).deleteMany({ _seedTag: SEED_TAG });
    results.push({ collection: colName, deleted: res.deletedCount ?? 0 });
  }
  return results;
}

async function seedCoreAndBootstrapAccount(db, args, pack) {
  const now = new Date();
  const mode = args.mode;
  const stats = { inserted: 0, updated: 0, skipped: 0 };

  for (const lang of [
    { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', isDefault: true, enabled: true },
    { code: 'en', name: 'English', nativeName: 'English', isDefault: false, enabled: true },
  ]) {
    await applyRecord(db, 'languages', { code: lang.code }, lang, { mode, protectedCore: true, moduleId: 'core', industry: args.industry }, stats);
  }

  const normalizeForLegacyMatch = (value) =>
    typeof value === 'string'
      ? value
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .toLowerCase()
      : '';
  const collectStringsRecursive = (value, out, depth = 0) => {
    if (depth > 3 || value === null || value === undefined) return;
    if (typeof value === 'string') {
      if (value.trim()) out.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) collectStringsRecursive(item, out, depth + 1);
      return;
    }
    if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (k.startsWith('$') || k === '_id') continue;
        collectStringsRecursive(v, out, depth + 1);
      }
    }
  };
  const isLegacySenTuanCompany = (doc) => {
    if (!doc) return false;
    const legacyPattern = /sen[\s_-]*tuan|sentuan|noithatsentuan/;
    const candidates = [];
    for (const field of [
      doc.brandName,
      doc.legalName,
      doc.email,
      doc.website,
      doc.phone,
      doc.hotline,
      doc.fax,
      doc.address,
      doc.addresses,
      doc.logoUrl,
      doc.logo,
      doc.favicon,
      doc.coverImage,
      doc.companyName,
      doc.name,
      doc.shortName,
      doc.about,
      doc.desc,
      doc.description,
      doc.slogan,
      doc.workingHours,
      doc.businessLicense,
      doc.bankInfo,
      doc.socialLinks,
      doc.seoDefaults,
    ]) {
      collectStringsRecursive(field, candidates);
    }
    return candidates.some((val) => legacyPattern.test(normalizeForLegacyMatch(val)));
  };

  const brandName = args.brandName || pack.brandName;
  const demoCompanyPayload = {
    key: 'primary',
    companyName: { vi: pack.legalName, en: brandName },
    brandName,
    legalName: pack.legalName,
    taxCode: '0316888999',
    phone: pack.hotline,
    hotline: pack.hotline,
    email: pack.email,
    website: pack.website,
    address: pack.address,
    about: {
      vi: `${brandName} — hệ thống thương mại đa kênh, quản trị kho đa chi nhánh và CMS song ngữ.`,
      en: `${brandName} — omnichannel commerce, multi-branch warehouse, and bilingual CMS platform.`,
    },
    addresses: [
      {
        id: 'hq-hcm',
        label: { vi: 'Trụ sở chính TP.HCM', en: 'HCMC Headquarters' },
        address: { vi: pack.address, en: pack.address },
        fullAddress: { vi: pack.address, en: pack.address },
        phone: pack.hotline,
        email: pack.email,
        mapEmbed: null,
        isDefault: true,
        isActive: true,
        sortOrder: 0,
      },
      {
        id: 'branch-hn',
        label: { vi: 'Chi nhánh Hà Nội', en: 'Hanoi Branch' },
        address: { vi: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', en: '115 Tran Duy Hung, Cau Giay, Hanoi' },
        fullAddress: { vi: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', en: '115 Tran Duy Hung, Cau Giay, Hanoi' },
        phone: '024 3788 5566',
        email: 'hanoi@tm-admin.local',
        mapEmbed: null,
        isDefault: false,
        isActive: true,
        sortOrder: 1,
      },
      {
        id: 'branch-dn',
        label: { vi: 'Chi nhánh Đà Nẵng', en: 'Da Nang Branch' },
        address: { vi: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', en: '42 Nguyen Van Linh, Hai Chau, Da Nang' },
        fullAddress: { vi: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', en: '42 Nguyen Van Linh, Hai Chau, Da Nang' },
        phone: '0236 399 3003',
        email: 'danang@tm-admin.local',
        mapEmbed: null,
        isDefault: false,
        isActive: true,
        sortOrder: 2,
      },
    ],
    logoUrl: '/tenants/default/logo.svg',
    logo: '/tenants/default/logo.svg',
    favicon: '/tenants/default/favicon.svg',
    coverImage: 'https://images.unsplash.com/photo-1497215842964-222b430dc094?auto=format&fit=crop&w=1200&q=75',
    workingHours: 'Thứ 2 – Thứ 7: 08:00 – 18:00 (Hỗ trợ online 24/7)',
    businessLicense: '0316888999 — Cấp bởi Sở KH&ĐT TP.HCM',
    bankInfo: {
      bankName: 'Vietcombank (VCB)',
      accountNumber: '0071001234567',
      accountHolder: pack.legalName,
      branch: 'Chi nhánh TP.HCM',
    },
    socialLinks: {
      facebook: 'https://facebook.com/tmadmin.demo',
      zalo: 'https://zalo.me/19006886',
      youtube: 'https://youtube.com/@tmadmin-demo',
      instagram: 'https://instagram.com/tmadmin.demo',
      linkedin: 'https://linkedin.com/company/tmadmin-demo',
    },
    seoDefaults: {
      metaTitle: `${brandName} — Quản trị Thương mại đa kênh & CMS`,
      metaDescription: `${brandName} cung cấp nền tảng quản trị sản phẩm, đơn hàng, kho đa chi nhánh và nội dung song ngữ.`,
      ogImage: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=75',
      footerNote: `© ${new Date().getFullYear()} ${brandName}. Bản dữ liệu demo phục vụ kiểm thử.`,
    },
  };

  const companiesCol = db.collection('companies');
  const existingCompany =
    (await companiesCol.findOne({ key: 'primary' })) ||
    (await companiesCol.findOne({ isDeleted: { $ne: true } }, { sort: { updatedAt: -1 } })) ||
    (await companiesCol.findOne({}));
  const shouldReplaceCompany =
    Boolean(existingCompany) &&
    (isLegacySenTuanCompany(existingCompany) ||
      mode === 'refresh_seeded' ||
      existingCompany._seedTag === SEED_TAG);
  if (!existingCompany) {
    if (mode !== 'dry_run') {
      await companiesCol.insertOne({
        ...demoCompanyPayload,
        _seedTag: SEED_TAG,
        createdAt: now,
        updatedAt: now,
      });
    }
    stats.inserted += 1;
  } else if (shouldReplaceCompany) {
    if (mode !== 'dry_run') {
      await companiesCol.updateOne(
        { _id: existingCompany._id },
        {
          $set: {
            ...demoCompanyPayload,
            key:
              typeof existingCompany.key === 'string' && existingCompany.key.trim()
                ? existingCompany.key
                : 'primary',
            _seedTag: SEED_TAG,
            updatedAt: now,
          },
          $unset: {
            name: '',
            shortName: '',
            desc: '',
            description: '',
            slogan: '',
            fax: '',
            isDeleted: '',
            deletedAt: '',
          },
        }
      );
    }
    stats.updated += 1;
  } else {
    stats.skipped += 1;
  }

  if ((await db.collection('system_configs').countDocuments({})) === 0 && mode !== 'dry_run') {
    await db.collection('system_configs').insertOne({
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
      createdAt: now,
      updatedAt: now,
    });
    stats.inserted += 1;
  }

  // Roles: `root` has full permissions including permanent `delete`; `admin` has all permissions EXCEPT `delete`.
  const allModules = [
    'orders', 'shipping', 'pos', 'products', 'inventory', 'customers',
    'promotions', 'purchasing', 'finance', 'staff', 'content', 'audit',
    'workspace_settings', 'settings',
  ];
  const rootMatrix = Object.fromEntries(allModules.map((m) => [m, ['view', 'create', 'edit', 'delete', 'export']]));
  const adminMatrix = Object.fromEntries(allModules.map((m) => [m, ['view', 'create', 'edit', 'export']]));

  const roles = [
    {
      code: 'root',
      name: 'Quản trị tối cao (Root)',
      description: 'Toàn quyền tuyệt đối: xóa vĩnh viễn dữ liệu, vận hành Seed Studio và quản trị tài khoản Root.',
      isSystem: true,
      memberCount: 1,
      permissions: rootMatrix,
    },
    {
      code: 'admin',
      name: 'Quản trị hệ thống',
      description: 'Điều hành toàn bộ phân hệ, phân quyền, bảo trì và cấu hình nhà cung cấp (không được xóa vĩnh viễn dữ liệu).',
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
      description: 'Kiểm soát tồn kho, điều chuyển kho, nhập hàng từ nhà cung cấp và đóng gói vận đơn.',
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
      description: 'Quản lý thu chi, công nợ khách hàng/nhà cung cấp, chấm công và bảng lương.',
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
    await applyRecord(db, 'roles', { code: role.code }, role, { mode, protectedCore: true, moduleId: 'core', industry: args.industry }, stats);
  }

  // Ensure existing `admin` system role in DB never retains permanent `delete` permission
  if (mode !== 'dry_run') {
    await db.collection('roles').updateOne(
      { code: 'admin' },
      { $set: { permissions: adminMatrix, updatedAt: now } }
    );
  }

  // Provision separate Root (`role: 'root'`) and Admin (`role: 'admin'` ONLY) accounts from env / CLI
  const rootEmail = (args.rootEmail || process.env.SEED_ROOT_EMAIL || 'root@tm-admin.local')
    .trim()
    .toLowerCase();
  const rootUsername = (args.rootUsername || process.env.SEED_ROOT_USERNAME || 'root')
    .trim()
    .toLowerCase();
  const rootName = (args.rootName || process.env.SEED_ROOT_NAME || 'Quản trị tối cao (Root)').trim();
  const suppliedRootPassword = (args.rootPassword || process.env.SEED_ROOT_PASSWORD || '').trim();

  const adminEmail = (args.adminEmail || process.env.SEED_ADMIN_EMAIL || 'admin@tm-admin.local')
    .trim()
    .toLowerCase();
  const adminUsername = (args.adminUsername || process.env.SEED_ADMIN_USERNAME || 'admin')
    .trim()
    .toLowerCase();
  const adminName = (args.adminName || process.env.SEED_ADMIN_NAME || 'Quản trị hệ thống').trim();
  const suppliedAdminPassword = (args.adminPassword || process.env.SEED_ADMIN_PASSWORD || '').trim();

  const provisionedAccounts = [];

  async function ensureBootstrapAccount({
    role,
    email,
    username,
    displayName,
    suppliedPassword,
    resetPassword,
    envVarName,
    entityCode,
    passwordPrefix,
  }) {
    if (mode === 'dry_run') return;
    const accountsCol = db.collection('accounts');
    const existing = await accountsCol.findOne({
      $or: [
        { role, active: true },
        { email },
        ...(username ? [{ username }] : []),
      ],
    });

    if (!existing) {
      const rawPassword = suppliedPassword || generateStrongPassword(passwordPrefix);
      if (rawPassword.length < 8) {
        throw new Error(`${envVarName} must be at least 8 characters long.`);
      }
      await accountsCol.insertOne({
        email,
        username,
        displayName,
        passwordHash: hashPasswordScrypt(rawPassword),
        role,
        roleCodes: [role],
        linkedEntityCode: entityCode,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      stats.inserted += 1;
      provisionedAccounts.push({
        email,
        username,
        role,
        password: rawPassword,
        generated: !suppliedPassword,
        reset: false,
      });
      return;
    }

    if (existing.role !== role) {
      console.warn(
        `  [warn] Skipped ${role} bootstrap because email/username already belongs to an existing ${existing.role} account (${existing.email}).`
      );
      return;
    }

    if (resetPassword && suppliedPassword) {
      if (suppliedPassword.length < 8) {
        throw new Error(`${envVarName} must be at least 8 characters long.`);
      }
      await accountsCol.updateOne(
        { _id: existing._id },
        {
          $set: {
            passwordHash: hashPasswordScrypt(suppliedPassword),
            active: true,
            failedLoginAttempts: 0,
            lockLevel: 0,
            lockedUntil: null,
            updatedAt: now,
          },
        }
      );
      provisionedAccounts.push({
        email: existing.email,
        username: existing.username || username,
        role: existing.role,
        password: suppliedPassword,
        generated: false,
        reset: true,
      });
    }
  }

  // 1) Root account (always role: 'root', roleCodes: ['root'])
  await ensureBootstrapAccount({
    role: 'root',
    email: rootEmail,
    username: rootUsername,
    displayName: rootName,
    suppliedPassword: suppliedRootPassword,
    resetPassword: args.resetRootPassword,
    envVarName: 'SEED_ROOT_PASSWORD',
    entityCode: 'ROOT-001',
    passwordPrefix: 'TmRoot',
  });

  // 2) Admin account (strictly role: 'admin', roleCodes: ['admin'] — never root)
  if (!args.skipAdmin) {
    if (adminEmail === rootEmail || adminUsername === rootUsername) {
      console.warn(
        `  [warn] Skipped secondary admin account because SEED_ADMIN_EMAIL/USERNAME matches SEED_ROOT_EMAIL/USERNAME (${rootEmail}).`
      );
    } else {
      await ensureBootstrapAccount({
        role: 'admin',
        email: adminEmail,
        username: adminUsername,
        displayName: adminName,
        suppliedPassword: suppliedAdminPassword,
        resetPassword: args.resetAdminPassword,
        envVarName: 'SEED_ADMIN_PASSWORD',
        entityCode: 'ADMIN-001',
        passwordPrefix: 'TmAdmin',
      });
    }
  }

  return { stats, provisionedAccounts };
}

async function runModule(db, moduleId, args, pack, scale, rng) {
  const stats = { inserted: 0, updated: 0, skipped: 0 };
  const opts = { mode: args.mode, protectedCore: false, moduleId, industry: args.industry };
  const now = new Date();
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const randInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;

  if (moduleId === 'warehouses') {
    const warehouses = [
      { code: 'WH-HCM', name: 'Kho Tổng TP. Hồ Chí Minh', branchType: 'main', address: '268 Lý Thường Kiệt, Quận 10, TP.HCM', manager: 'Trần Quốc Bảo', phone: '0909 111 222', active: true, isDefault: true },
      { code: 'WH-HN', name: 'Kho Chi nhánh Hà Nội', branchType: 'branch', address: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', manager: 'Nguyễn Thu Hà', phone: '0912 333 444', active: true, isDefault: false },
      { code: 'WH-DN', name: 'Cửa hàng Bán lẻ Đà Nẵng', branchType: 'retail', address: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', manager: 'Lê Minh Khang', phone: '0935 555 666', active: true, isDefault: false },
    ];
    for (const wh of warehouses) {
      await applyRecord(db, 'warehouses', { code: wh.code }, wh, opts, stats);
    }
  } else if (moduleId === 'catalog') {
    const VERIFIED_IMG = {
      keyboard: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=75',
      keyboard2: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=75',
      mouse: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=75',
      monitor: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=75',
      monitor2: 'https://images.unsplash.com/photo-1547119957-637f8679db1e?auto=format&fit=crop&w=800&q=75',
      printer: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=800&q=75',
      electronicsDesk: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=800&q=75',
      chair: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=75',
      chair2: 'https://images.unsplash.com/photo-1505843490538-5133c6c7d0e1?auto=format&fit=crop&w=800&q=75',
      desk: 'https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=800&q=75',
      desk2: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?auto=format&fit=crop&w=800&q=75',
      deskStanding: 'https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=800&q=75',
      lamp: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=75',
      lamp2: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=800&q=75',
      headphones: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=75',
      headphones2: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=75',
      tshirt: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=75',
      shirtLinen: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=75',
      menswear: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=800&q=75',
      blazer: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=75',
      trousers: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=800&q=75',
      dress: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=75',
      jacket: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=800&q=75',
      handbag: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=75',
      fashionAcc: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=75',
      coffee: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=75',
      coffeeBrew: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=75',
      coffeeBeans: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=800&q=75',
      coffeeBag: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=800&q=75',
      coffeeBlack: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=75',
      mug: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=800&q=75',
      matcha: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=800&q=75',
      tea: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&q=75',
      giftBox: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=75',
      smartLock: 'https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=75',
      robotVac: 'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=800&q=75',
      postWorkspace: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=75',
      postEvent: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=75',
      postGuide: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=75',
      postReport: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=75',
    };
    const CAT_IMG_BY_SLUG = {
      'thiet-bi-van-phong': VERIFIED_IMG.monitor,
      'phu-kien-cong-nghe': VERIFIED_IMG.electronicsDesk,
      'noi-that-lam-viec': VERIFIED_IMG.desk,
      'vat-tu-tieu-hao': VERIFIED_IMG.printer,
      'man-hinh-hien-thi': VERIFIED_IMG.monitor2,
      'man-hinh-4k-do-hoa': VERIFIED_IMG.monitor,
      'may-in-ma-vach': VERIFIED_IMG.printer,
      'may-in-nhiet-a6': VERIFIED_IMG.printer,
      'ban-phim-chuot': VERIFIED_IMG.keyboard,
      'ban-phim-co-khong-day': VERIFIED_IMG.keyboard2,
      'ghe-cong-thai-hoc-ot': VERIFIED_IMG.chair,
      'ghe-luoi-tua-dau': VERIFIED_IMG.chair2,
      'ao-so-mi-tops': VERIFIED_IMG.shirtLinen,
      'quan-chan-vay': VERIFIED_IMG.trousers,
      'ao-khoac-blazer': VERIFIED_IMG.blazer,
      'phu-kien-thoi-trang': VERIFIED_IMG.handbag,
      'ca-phe-dac-san': VERIFIED_IMG.coffeeBrew,
      'tra-thu-cong-matcha': VERIFIED_IMG.matcha,
      'banh-ngot-pastry': VERIFIED_IMG.coffee,
      'hat-rang-dung-cu': VERIFIED_IMG.coffeeBeans,
      'bo-dieu-khien-trung-tam': VERIFIED_IMG.electronicsDesk,
      'cam-bien-an-ninh': VERIFIED_IMG.smartLock,
      'chieu-sang-thong-minh': VERIFIED_IMG.lamp,
      'cong-tac-nang-luong': VERIFIED_IMG.lamp2,
      'tin-tuc-doanh-nghiep': VERIFIED_IMG.postWorkspace,
      'thong-bao-su-kien': VERIFIED_IMG.postEvent,
      'hoi-thao-cong-nghe': VERIFIED_IMG.postEvent,
      'tuyen-dung-van-hoa': VERIFIED_IMG.postWorkspace,
      'huong-dan-su-dung': VERIFIED_IMG.postGuide,
      'thiet-lap-khong-gian': VERIFIED_IMG.desk2,
      'meo-cong-thai-hoc': VERIFIED_IMG.chair,
      'xu-ly-su-co': VERIFIED_IMG.postGuide,
    };
    const SKU_IMAGES = {
      'TM-KB-001': [VERIFIED_IMG.keyboard, VERIFIED_IMG.keyboard2],
      'TM-MS-002': [VERIFIED_IMG.mouse],
      'TM-MN-003': [VERIFIED_IMG.monitor, VERIFIED_IMG.monitor2],
      'TM-CH-004': [VERIFIED_IMG.chair, VERIFIED_IMG.chair2],
      'TM-DK-005': [VERIFIED_IMG.deskStanding, VERIFIED_IMG.desk, VERIFIED_IMG.desk2],
      'TM-HB-006': [VERIFIED_IMG.electronicsDesk],
      'TM-PR-007': [VERIFIED_IMG.printer],
      'TM-PP-008': [VERIFIED_IMG.printer],
      'TM-WC-009': [VERIFIED_IMG.monitor2],
      'TM-LP-010': [VERIFIED_IMG.lamp, VERIFIED_IMG.lamp2],
      'TM-AM-011': [VERIFIED_IMG.monitor],
      'TM-HD-012': [VERIFIED_IMG.headphones, VERIFIED_IMG.headphones2],
      'TM-UP-013': [VERIFIED_IMG.electronicsDesk],
      'TM-CB-014': [VERIFIED_IMG.electronicsDesk],
      'SR-TP-001': [VERIFIED_IMG.shirtLinen],
      'SR-BZ-002': [VERIFIED_IMG.blazer, VERIFIED_IMG.menswear],
      'SR-TR-003': [VERIFIED_IMG.trousers],
      'SR-TS-004': [VERIFIED_IMG.tshirt],
      'SR-SK-005': [VERIFIED_IMG.dress],
      'SR-JK-006': [VERIFIED_IMG.jacket],
      'SR-BG-007': [VERIFIED_IMG.handbag],
      'SR-BL-008': [VERIFIED_IMG.fashionAcc],
      'SR-KN-009': [VERIFIED_IMG.blazer],
      'SR-DN-010': [VERIFIED_IMG.trousers],
      'SR-PL-011': [VERIFIED_IMG.tshirt],
      'SR-SC-012': [VERIFIED_IMG.fashionAcc],
      'SR-DR-013': [VERIFIED_IMG.dress],
      'SR-CP-014': [VERIFIED_IMG.fashionAcc],
      'KH-CF-001': [VERIFIED_IMG.coffeeBlack],
      'KH-CF-002': [VERIFIED_IMG.coffee],
      'KH-MT-003': [VERIFIED_IMG.matcha],
      'KH-BK-004': [VERIFIED_IMG.coffee],
      'KH-BN-005': [VERIFIED_IMG.coffeeBeans, VERIFIED_IMG.coffeeBag],
      'KH-BN-006': [VERIFIED_IMG.coffeeBag, VERIFIED_IMG.coffeeBeans],
      'KH-BK-007': [VERIFIED_IMG.coffeeBrew],
      'KH-TE-008': [VERIFIED_IMG.tea],
      'KH-GR-009': [VERIFIED_IMG.coffeeBlack],
      'KH-BK-010': [VERIFIED_IMG.coffee],
      'KH-CF-011': [VERIFIED_IMG.coffeeBrew],
      'KH-BN-012': [VERIFIED_IMG.giftBox, VERIFIED_IMG.coffeeBag],
      'KH-GR-013': [VERIFIED_IMG.mug],
      'KH-BK-014': [VERIFIED_IMG.coffee],
      'NX-HB-001': [VERIFIED_IMG.electronicsDesk],
      'NX-CM-002': [VERIFIED_IMG.smartLock],
      'NX-LK-003': [VERIFIED_IMG.smartLock],
      'NX-SW-004': [VERIFIED_IMG.lamp],
      'NX-SN-005': [VERIFIED_IMG.smartLock],
      'NX-LT-006': [VERIFIED_IMG.lamp, VERIFIED_IMG.lamp2],
      'NX-CT-007': [VERIFIED_IMG.robotVac],
      'NX-PM-008': [VERIFIED_IMG.electronicsDesk],
      'NX-SN-009': [VERIFIED_IMG.smartLock],
      'NX-LT-010': [VERIFIED_IMG.lamp2],
      'NX-PN-011': [VERIFIED_IMG.electronicsDesk],
      'NX-SN-012': [VERIFIED_IMG.smartLock],
      'NX-IR-013': [VERIFIED_IMG.electronicsDesk],
      'NX-CB-014': [VERIFIED_IMG.electronicsDesk],
    };
    const brandLabel = args.brandName || pack.brandName;
    const catIds = [];
    const prodCatIdBySlug = new Map();
    const prodSiblingSort = new Map();
    for (let i = 0; i < pack.categories.length; i++) {
      const c = pack.categories[i];
      const parentId = c.parentSlugVi ? (prodCatIdBySlug.get(c.parentSlugVi) ?? null) : null;
      const siblingKey = parentId ?? 'root';
      const sortOrder = (prodSiblingSort.get(siblingKey) ?? 0) + 1;
      prodSiblingSort.set(siblingKey, sortOrder);
      const doc = {
        type: 'product',
        name: { vi: c.vi, en: c.en },
        slug: { vi: c.slugVi, en: c.slugEn },
        slugIndex: buildSlugIndex({ vi: c.slugVi, en: c.slugEn }),
        description: {
          vi: `Danh mục ${c.vi} chính hãng tại ${brandLabel}, đầy đủ thông số và bảo hành minh bạch.`,
          en: `Official ${c.en} catalog at ${brandLabel} with transparent pricing and warranty.`,
        },
        thumbnail: CAT_IMG_BY_SLUG[c.slugVi] ?? VERIFIED_IMG.electronicsDesk,
        parentId,
        sortOrder,
        active: true,
      };
      await applyRecord(db, 'categories', { type: 'product', 'slug.vi': c.slugVi }, doc, opts, stats);
      const found = await db.collection('categories').findOne({ type: 'product', 'slug.vi': c.slugVi });
      const idStr = found?._id?.toString() ?? '';
      if (idStr) prodCatIdBySlug.set(c.slugVi, idStr);
      catIds.push({ id: idStr, name: c.vi, slugVi: c.slugVi });
    }
    const postCatIdBySlug = new Map();
    const postSiblingSort = new Map();
    const postCatList = [
      { vi: 'Tin tức doanh nghiệp', en: 'Company News', slugVi: 'tin-tuc-doanh-nghiep', slugEn: 'company-news' },
      { vi: 'Thông báo & Sự kiện', en: 'Announcements & Events', slugVi: 'thong-bao-su-kien', slugEn: 'announcements-events', parentSlugVi: 'tin-tuc-doanh-nghiep' },
      { vi: 'Hội thảo công nghệ', en: 'Tech Workshops', slugVi: 'hoi-thao-cong-nghe', slugEn: 'tech-workshops', parentSlugVi: 'thong-bao-su-kien' },
      { vi: 'Tuyển dụng & Văn hóa', en: 'Careers & Culture', slugVi: 'tuyen-dung-van-hoa', slugEn: 'careers-culture', parentSlugVi: 'tin-tuc-doanh-nghiep' },
      { vi: 'Hướng dẫn sử dụng', en: 'User Guides', slugVi: 'huong-dan-su-dung', slugEn: 'user-guides' },
      { vi: 'Thiết lập không gian làm việc', en: 'Workspace Setup', slugVi: 'thiet-lap-khong-gian', slugEn: 'workspace-setup', parentSlugVi: 'huong-dan-su-dung' },
      { vi: 'Mẹo công thái học', en: 'Ergonomic Tips', slugVi: 'meo-cong-thai-hoc', slugEn: 'ergonomic-tips', parentSlugVi: 'thiet-lap-khong-gian' },
      { vi: 'Xử lý sự cố thiết bị', en: 'Troubleshooting', slugVi: 'xu-ly-su-co', slugEn: 'troubleshooting', parentSlugVi: 'huong-dan-su-dung' },
    ];
    for (let pi = 0; pi < postCatList.length; pi++) {
      const postCat = postCatList[pi];
      const parentId = postCat.parentSlugVi ? (postCatIdBySlug.get(postCat.parentSlugVi) ?? null) : null;
      const siblingKey = parentId ?? 'root';
      const sortOrder = (postSiblingSort.get(siblingKey) ?? 0) + 1;
      postSiblingSort.set(siblingKey, sortOrder);
      await applyRecord(
        db,
        'categories',
        { type: 'post', 'slug.vi': postCat.slugVi },
        {
          type: 'post',
          name: { vi: postCat.vi, en: postCat.en },
          slug: { vi: postCat.slugVi, en: postCat.slugEn },
          slugIndex: buildSlugIndex({ vi: postCat.slugVi, en: postCat.slugEn }),
          description: {
            vi: `Tổng hợp bài viết, phân tích và hướng dẫn chuyên sâu thuộc chuyên mục ${postCat.vi}.`,
            en: `Curated articles, insights, and guides under ${postCat.en}.`,
          },
          thumbnail: CAT_IMG_BY_SLUG[postCat.slugVi] ?? VERIFIED_IMG.postWorkspace,
          parentId,
          sortOrder,
          active: true,
        },
        opts,
        stats
      );
      const foundPost = await db.collection('categories').findOne({ type: 'post', 'slug.vi': postCat.slugVi });
      const postIdStr = foundPost?._id?.toString() ?? '';
      if (postIdStr) postCatIdBySlug.set(postCat.slugVi, postIdStr);
    }

    const list = pack.products.slice(0, scale.products);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const cat = catIds[p.cat] ?? { id: '', name: '', slugVi: '' };
      const slugBase = p.sku.toLowerCase();
      const prodGallery = SKU_IMAGES[p.sku] ?? [CAT_IMG_BY_SLUG[cat.slugVi] ?? VERIFIED_IMG.electronicsDesk];
      const thumb = prodGallery[0];
      await applyRecord(
        db,
        'products',
        { sku: p.sku },
        {
          sku: p.sku,
          barcode: `8936${String(10000000 + i * 137).slice(0, 8)}`,
          uom: p.uom,
          productType: 'simple',
          name: { vi: p.vi, en: p.en },
          slug: { vi: slugBase, en: slugBase },
          slugIndex: buildSlugIndex({ vi: slugBase, en: slugBase }),
          description: { vi: `<p>${p.vi} — phân phối chính hãng bởi ${brandLabel}.</p>`, en: `<p>${p.en} — official catalog item.</p>` },
          categoryId: cat.id,
          categoryName: cat.name,
          price: p.price,
          compareAtPrice: Math.round(p.price * 1.12),
          costPrice: p.cost,
          stock: p.stock,
          lowStockThreshold: 10,
          shipping: { weight: 850, length: 28, width: 20, height: 12 },
          seo: {
            metaTitle: { vi: `${p.vi} — Chính hãng | ${brandLabel}`, en: `${p.en} — Official | ${brandLabel}` },
            metaDescription: { vi: `Đặt mua ${p.vi} chính hãng, bảo hành minh bạch và giao hàng toàn quốc.`, en: `Order ${p.en} with official warranty and nationwide shipping.` },
            keywords: [args.industry, slugBase],
          },
          tags: [args.industry, p.stock === 0 ? 'out-of-stock' : 'featured'],
          status: p.stock === 0 ? 'out_of_stock' : 'active',
          editorPreference: 'tiptap',
          thumbnail: thumb,
          gallery: prodGallery,
          attributes: [
            { k: 'warranty', v: '12 tháng', g: 'policy' },
            { k: 'origin', v: 'Chính hãng', g: 'general' },
          ],
          options: [],
          variants: [],
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'crm') {
    for (const seg of [
      { code: 'RETAIL', title: 'Khách lẻ tiêu chuẩn', description: 'Khách hàng mua lẻ tại cửa hàng hoặc website.', defaultDiscountPercent: 0, freeShipping: false, autoJoinCriteria: { minSpent: 0, minOrders: 0 }, sort: 1, active: true },
      { code: 'VIP', title: 'Thành viên VIP', description: 'Ưu đãi 5% tự động và miễn phí vận chuyển.', defaultDiscountPercent: 5, freeShipping: true, autoJoinCriteria: { minSpent: 15000000, minOrders: 3 }, sort: 2, active: true },
      { code: 'WHOLESALE', title: 'Đại lý / Doanh nghiệp B2B', description: 'Chiết khấu 10% cho đơn số lượng lớn.', defaultDiscountPercent: 10, freeShipping: true, autoJoinCriteria: { minSpent: 50000000, minOrders: 2 }, sort: 3, active: true },
    ]) {
      await applyRecord(db, 'customer_segments', { code: seg.code }, seg, opts, stats);
    }

    const list = CUSTOMER_POOL.slice(0, scale.customers);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const code = `CUS-${String(i + 1).padStart(3, '0')}`;
      await applyRecord(
        db,
        'customers',
        { customerCode: code },
        {
          customerCode: code,
          name: c.name,
          phone: c.phone,
          email: c.email,
          segment: c.segment,
          segmentCode: c.segment.toUpperCase(),
          loyaltyPoints: randInt(40, 1200),
          address: c.address,
          totalOrders: randInt(1, 8),
          totalSpent: randInt(2, 65) * 1000000,
          note: '',
          active: true,
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'promotions') {
    for (const pr of [
      { code: 'WELCOME10', name: 'Giảm 10% cho đơn hàng đầu tiên', discountType: 'percent', discountValue: 10, maxDiscount: 500000, minOrderValue: 1000000, channel: 'website', maxUses: 200, usedCount: 18, startsAt: ymd(daysAgo(15)), endsAt: ymd(daysAgo(-45)), status: 'active', note: 'Áp dụng cho khách hàng mới.' },
      { code: 'VIP200K', name: 'Voucher tri ân thành viên VIP 200.000đ', discountType: 'fixed', discountValue: 200000, maxDiscount: 200000, minOrderValue: 3000000, channel: 'all', maxUses: 100, usedCount: 9, startsAt: ymd(daysAgo(10)), endsAt: ymd(daysAgo(-60)), status: 'active', note: 'Dùng tại POS và online.' },
      { code: 'FREESHIP', name: 'Miễn phí vận chuyển toàn quốc', discountType: 'free_shipping', discountValue: 0, maxDiscount: 50000, minOrderValue: 1500000, channel: 'all', maxUses: 0, usedCount: 34, startsAt: ymd(daysAgo(30)), endsAt: ymd(daysAgo(-90)), status: 'active', note: 'Tối đa 50.000đ phí vận chuyển.' },
    ]) {
      await applyRecord(db, 'promotions', { code: pr.code }, pr, opts, stats);
    }
  } else if (moduleId === 'sales') {
    const products = await db.collection('products').find({}).limit(20).toArray();
    const customers = await db.collection('customers').find({}).limit(20).toArray();
    const channels = ['website', 'pos', 'wholesale'];
    const statuses = ['completed', 'completed', 'shipping', 'confirmed', 'pending'];

    for (let i = 0; i < scale.orders; i++) {
      const cus = customers[i % Math.max(1, customers.length)] ?? CUSTOMER_POOL[0];
      const prod1 = products[i % Math.max(1, products.length)];
      const qty = randInt(1, 3);
      const unitPrice = prod1?.price ?? 950000;
      const subtotal = unitPrice * qty;
      const discount = i % 3 === 0 ? Math.min(200000, Math.round(subtotal * 0.05)) : 0;
      const total = Math.max(0, subtotal - discount);
      const st = statuses[i % statuses.length];
      const paidAmount = st === 'completed' || st === 'shipping' ? total : st === 'confirmed' ? Math.round(total * 0.4) : 0;
      const created = daysAgo(Math.min(args.daysSpan, Math.floor((i * args.daysSpan) / Math.max(1, scale.orders))));
      const orderCode = `ORD-2026-${String(i + 1).padStart(4, '0')}`;

      await applyRecord(
        db,
        'orders',
        { orderCode },
        {
          orderCode,
          customerName: cus.name,
          customerPhone: cus.phone,
          customerEmail: cus.email,
          channel: pick(channels),
          items: [
            {
              productId: prod1?._id?.toString() ?? '',
              sku: prod1?.sku ?? 'SKU-001',
              productName: prod1?.name?.vi ?? 'Sản phẩm mẫu',
              quantity: qty,
              unitPrice,
              lineTotal: subtotal,
            },
          ],
          subtotal,
          discount,
          total,
          paidAmount,
          paymentStatus: paidAmount >= total ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid',
          status: st,
          note: `Đơn hàng mẫu #${i + 1}`,
          createdAt: created,
          updatedAt: created,
        },
        opts,
        stats
      );
    }

    for (let i = 0; i < scale.quotations; i++) {
      const cus = customers[i % Math.max(1, customers.length)] ?? CUSTOMER_POOL[0];
      const prod = products[i % Math.max(1, products.length)];
      const qty = randInt(3, 8);
      const unitPrice = prod?.price ?? 1200000;
      const costPrice = prod?.costPrice ?? Math.round(unitPrice * 0.65);
      const subtotal = unitPrice * qty;
      const code = `BG-2026-${String(i + 1).padStart(4, '0')}`;
      await applyRecord(
        db,
        'quotations',
        { code },
        {
          code,
          title: `Báo giá cung cấp ${prod?.name?.vi ?? 'sản phẩm'} (${qty} đơn vị)`,
          customerId: cus._id?.toString() ?? '',
          customerName: cus.name,
          customerPhone: cus.phone,
          customerEmail: cus.email,
          channel: 'admin',
          status: i === 0 ? 'sent' : 'draft',
          items: [
            {
              productId: prod?._id?.toString() ?? '',
              sku: prod?.sku ?? 'SKU-001',
              productName: prod?.name?.vi ?? 'Sản phẩm mẫu',
              uom: prod?.uom ?? 'Chiếc',
              quantity: qty,
              unitPrice,
              costPrice,
              lineTotal: subtotal,
            },
          ],
          subtotal,
          discount: 0,
          shippingFee: 0,
          total: subtotal,
          estimatedCost: costPrice * qty,
          estimatedProfit: (unitPrice - costPrice) * qty,
          validUntil: daysAgo(-14),
          note: 'Giá đã bao gồm VAT 8%.',
          version: 1,
          createdBy: 'Nguyễn Ngọc Linh',
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'shipping') {
    for (const car of [
      { code: 'ghn', title: 'Giao Hàng Nhanh (GHN)', environment: 'sandbox', isConnected: false, isActive: true, isDefault: true, rateCard: { baseFee: 28000, perKgFee: 6000, codFeePercent: 0.5, freeShipThreshold: 3000000, estimatedDaysMin: 1, estimatedDaysMax: 3 }, settings: { defaultServiceCode: 'STANDARD', payer: 'shop', autoCompleteOrderOnDelivered: true, defaultNote: 'Cho khách kiểm tra hàng' } },
      { code: 'ghtk', title: 'Giao Hàng Tiết Kiệm (GHTK)', environment: 'sandbox', isConnected: false, isActive: true, isDefault: false, rateCard: { baseFee: 24000, perKgFee: 5000, codFeePercent: 0.5, freeShipThreshold: 2500000, estimatedDaysMin: 2, estimatedDaysMax: 4 }, settings: { defaultServiceCode: 'ROAD', payer: 'customer', autoCompleteOrderOnDelivered: true, defaultNote: 'Giao giờ hành chính' } },
      { code: 'viettelpost', title: 'Viettel Post', environment: 'sandbox', isConnected: false, isActive: true, isDefault: false, rateCard: { baseFee: 30000, perKgFee: 7000, codFeePercent: 0.8, freeShipThreshold: 5000000, estimatedDaysMin: 2, estimatedDaysMax: 5 }, settings: { defaultServiceCode: 'VCN', payer: 'shop', autoCompleteOrderOnDelivered: false, defaultNote: 'Hàng dễ vỡ' } },
    ]) {
      await applyRecord(db, 'shipping_carriers', { code: car.code }, car, opts, stats);
    }

    const orders = await db.collection('orders').find({ status: { $in: ['shipping', 'completed'] } }).limit(4).toArray();
    for (let i = 0; i < orders.length; i++) {
      const ord = orders[i];
      const tracking = `GHN2026${String(1001 + i)}`;
      await applyRecord(
        db,
        'shipments',
        { trackingNumber: tracking },
        {
          orderId: ord._id?.toString() ?? '',
          orderCode: ord.orderCode,
          carrierCode: i % 2 === 0 ? 'ghn' : 'ghtk',
          carrierTitle: i % 2 === 0 ? 'Giao Hàng Nhanh (GHN)' : 'Giao Hàng Tiết Kiệm (GHTK)',
          trackingNumber: tracking,
          recipientName: ord.customerName,
          recipientPhone: ord.customerPhone,
          recipientAddress: 'TP. Hồ Chí Minh',
          codAmount: ord.paymentStatus === 'paid' ? 0 : ord.total,
          shippingFee: 32000,
          status: ord.status === 'completed' ? 'delivered' : 'delivering',
          createdAt: ord.createdAt ?? now,
          updatedAt: now,
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'purchasing') {
    for (const s of pack.suppliers) {
      await applyRecord(
        db,
        'suppliers',
        { supplierCode: s.code },
        {
          supplierCode: s.code,
          name: s.name,
          contactName: s.contact,
          phone: s.phone,
          email: s.email,
          taxCode: '0314223344',
          address: 'TP. Hồ Chí Minh',
          debtBalance: s.debt,
          note: '',
          active: true,
        },
        opts,
        stats
      );
    }
    const products = await db.collection('products').find({}).limit(8).toArray();
    const suppliers = await db.collection('suppliers').find({}).limit(5).toArray();
    const wh = await db.collection('warehouses').findOne({ isDefault: true });

    for (let i = 0; i < scale.purchaseOrders; i++) {
      const sup = suppliers[i % Math.max(1, suppliers.length)];
      const prod = products[i % Math.max(1, products.length)];
      const qty = randInt(10, 30);
      const unitCost = prod?.costPrice ?? 500000;
      const poCode = `PO-2026-${String(i + 1).padStart(4, '0')}`;
      await applyRecord(
        db,
        'purchase_orders',
        { poCode },
        {
          poCode,
          supplierId: sup?._id?.toString() ?? '',
          supplierName: sup?.name ?? 'Nhà cung cấp mẫu',
          warehouseId: wh?._id?.toString() ?? '',
          warehouseName: wh?.name ?? 'Kho Tổng',
          status: i === 0 ? 'received' : 'ordered',
          items: [
            {
              productId: prod?._id?.toString() ?? '',
              sku: prod?.sku ?? 'SKU-001',
              productName: prod?.name?.vi ?? 'Sản phẩm mẫu',
              quantity: qty,
              receivedQuantity: i === 0 ? qty : 0,
              unitCost,
              lineTotal: unitCost * qty,
            },
          ],
          totalCost: unitCost * qty,
          note: 'Đơn nhập hàng định kỳ',
          createdAt: daysAgo(i + 2),
          updatedAt: now,
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'finance') {
    for (let i = 0; i < scale.financeTx; i++) {
      const isIncome = i % 2 === 0;
      const code = isIncome ? `PT-2026-${String(i + 1).padStart(4, '0')}` : `PC-2026-${String(i + 1).padStart(4, '0')}`;
      const amount = isIncome ? randInt(3, 25) * 1000000 : randInt(1, 12) * 1000000;
      const created = daysAgo(Math.min(args.daysSpan, i + 1));
      await applyRecord(
        db,
        'finance_transactions',
        { txCode: code },
        {
          txCode: code,
          type: isIncome ? 'income' : 'expense',
          category: isIncome ? 'Doanh thu bán hàng' : 'Chi phí vận hành & nhập hàng',
          amount,
          paymentMethod: i % 3 === 0 ? 'cash' : 'bank_transfer',
          referenceCode: isIncome ? `ORD-2026-${String(i + 1).padStart(4, '0')}` : `PO-2026-0001`,
          description: isIncome ? `Thu tiền đơn hàng #${i + 1}` : `Thanh toán chi phí kỳ #${i + 1}`,
          status: 'completed',
          txDate: ymd(created),
          createdAt: created,
          updatedAt: created,
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'hr') {
    const list = STAFF_POOL.slice(0, scale.staff);
    for (const st of list) {
      await applyRecord(
        db,
        'staff',
        { staffCode: st.code },
        {
          staffCode: st.code,
          fullName: st.name,
          department: st.dept,
          position: st.pos,
          phone: st.phone,
          email: `${st.code.toLowerCase()}@tm-admin.local`,
          workStatus: 'official',
          baseSalary: st.salary,
          allowance: st.allowance,
          allowances: [{ title: 'Phụ cấp ăn trưa & đi lại', amount: st.allowance }],
          workDays: 26,
          status: 'active',
          joinedAt: '2024-06-01',
          note: '',
        },
        opts,
        stats
      );
    }
  } else if (moduleId === 'cms') {
    const brand = args.brandName || pack.brandName;
    const postThumbnails = [
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=75',
      'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=75',
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=75',
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=75',
      'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=75',
    ];
    for (let i = 0; i < scale.posts; i++) {
      const slugVi = `ban-tin-${args.industry.replace(/_/g, '-')}-${i + 1}`;
      const slugEn = `news-${args.industry.replace(/_/g, '-')}-${i + 1}`;
      await applyRecord(
        db,
        'posts',
        { 'slug.vi': slugVi },
        {
          title: { vi: `${brand}: Bản tin cập nhật vận hành #${i + 1}`, en: `${brand}: Operations Update #${i + 1}` },
          slug: { vi: slugVi, en: slugEn },
          slugIndex: buildSlugIndex({ vi: slugVi, en: slugEn }),
          excerpt: { vi: 'Cập nhật sản phẩm, chính sách dịch vụ và quy trình giao nhận mới.', en: 'Latest catalog, service policy, and fulfillment updates.' },
          body: { vi: `<p>Chào mừng bạn đến với bản tin chính thức của <strong>${brand}</strong>.</p>`, en: `<p>Welcome to the official bulletin of <strong>${brand}</strong>.</p>` },
          content: { vi: `<p>Chào mừng bạn đến với bản tin chính thức của <strong>${brand}</strong>.</p>`, en: `<p>Welcome to the official bulletin of <strong>${brand}</strong>.</p>` },
          thumbnail: postThumbnails[i % postThumbnails.length],
          gallery: [],
          format: 'standard',
          status: 'published',
          author: 'Admin',
          tags: [args.industry, 'news'],
          editorPreference: 'tiptap',
          publishedAt: daysAgo(i + 1),
        },
        opts,
        stats
      );
    }

    for (let i = 0; i < scale.inquiries; i++) {
      const code = `INQ-2026-${String(i + 1).padStart(3, '0')}`;
      await applyRecord(
        db,
        'inquiries',
        { inquiryCode: code },
        {
          inquiryCode: code,
          customerName: CUSTOMER_POOL[i % CUSTOMER_POOL.length].name,
          phone: CUSTOMER_POOL[i % CUSTOMER_POOL.length].phone,
          email: CUSTOMER_POOL[i % CUSTOMER_POOL.length].email,
          subject: `Yêu cầu tư vấn báo giá số lượng lớn #${i + 1}`,
          message: 'Vui lòng gửi báo giá chiết khấu B2B và thời gian giao hàng dự kiến.',
          channel: 'website',
          status: i === 0 ? 'new' : 'in_progress',
        },
        opts,
        stats
      );
    }

    for (let i = 0; i < scale.notifications; i++) {
      const key = `seed-notif-${i + 1}`;
      await applyRecord(
        db,
        'notifications',
        { key },
        {
          key,
          title: i === 0 ? 'Hệ thống đã sẵn sàng vận hành' : `Cảnh báo tồn kho & đơn hàng #${i + 1}`,
          body: i === 0 ? `Dữ liệu mẫu (${args.industry}) đã được khởi tạo thành công.` : 'Kiểm tra danh sách đơn hàng chờ xác nhận và mức tồn kho tối thiểu.',
          level: i === 0 ? 'info' : 'warning',
          category: 'system',
          read: false,
        },
        opts,
        stats
      );
    }
  }

  return stats;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  loadEnvFile('.env.local');
  loadEnvFile('.env');

  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.error('ERROR: Missing MONGODB_URI in environment or .env.local');
    process.exit(1);
  }

  const dbName = (process.env.MONGODB_DB_NAME || process.env.MONGODB_DB || '').trim() || undefined;
  const authSource = (process.env.MONGODB_AUTH_SOURCE || '').trim() || undefined;
  await mongoose.connect(uri, {
    ...(dbName ? { dbName } : {}),
    ...(authSource ? { authSource } : {}),
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 5,
  });

  try {
    const db = mongoose.connection.db;
    if (!db) throw new Error('MongoDB connection is not initialized.');

    if (args.purgeSeeded) {
      const purgeResults = await runPurge(db, args.modules);
      console.log(`\nTM-Admin Safe Seed Purge completed (db: ${db.databaseName})`);
      for (const row of purgeResults) {
        if (row.deleted > 0) console.log(`  - ${row.collection.padEnd(22)} deleted=${row.deleted}`);
      }
      const total = purgeResults.reduce((s, r) => s + r.deleted, 0);
      console.log(`Total tagged sample documents removed: ${total}\n`);
      return;
    }

    const requestedModules = args.coreOnly
      ? ['core']
      : args.modules && args.modules.length > 0
        ? args.modules
        : ALL_MODULES;

    const orderedModules = resolveModuleOrder(requestedModules, args.includeDependencies);
    const pack = INDUSTRIES[args.industry];
    const scale = SCALE_PROFILES[args.scale];
    const rng = createSeededRng(args.randomSeed);

    console.log(
      `\nTM-Admin Seeder — db=${db.databaseName} | industry=${args.industry} | scale=${args.scale} | mode=${args.mode} | seed=${args.randomSeed}`
    );
    console.log(`Modules (${orderedModules.length}): ${orderedModules.join(', ')}\n`);

    let provisionedAccounts = [];
    for (const mod of orderedModules) {
      if (mod === 'core') {
        const res = await seedCoreAndBootstrapAccount(db, args, pack);
        provisionedAccounts = res.provisionedAccounts;
        console.log(
          `  [core]         inserted=${res.stats.inserted} updated=${res.stats.updated} skipped=${res.stats.skipped}`
        );
      } else {
        const st = await runModule(db, mod, args, pack, scale, rng);
        console.log(
          `  [${mod.padEnd(11)}]  inserted=${st.inserted} updated=${st.updated} skipped=${st.skipped}`
        );
      }
    }

    if (provisionedAccounts.length > 0) {
      console.log('\n============================================================');
      console.log(' Provisioned / Updated Bootstrap Accounts');
      console.log('============================================================');
      for (const acc of provisionedAccounts) {
        console.log(
          `  [${acc.role.toUpperCase()}] ${acc.reset ? '(password reset)' : acc.generated ? '(auto-generated password)' : '(from env/CLI)'}`
        );
        console.log(`    Email:    ${acc.email}`);
        console.log(`    Username: ${acc.username}`);
        console.log(`    Role:     ${acc.role}`);
        console.log(`    Password: ${acc.password}`);
      }
      console.log('  Note: Store these passwords safely and rotate them after first login.');
      console.log('============================================================\n');
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
