import 'server-only';
import type { SeedIndustryPack } from './industryData';

/**
 * Computes a valid GS1 EAN-13 barcode (12-digit body + modulo-10 check digit).
 * Compatible with POS and CodeScannerModal 1D barcode scanning.
 */
export function buildValidEan13(seedNumber: number, index: number, variantIndex = 0): string {
  const prefix = '893'; // Vietnam GS1 country prefix
  const seedPart = String(Math.abs(Math.floor(seedNumber)) % 1000).padStart(3, '0');
  const itemPart = String((Math.max(1, index) % 10000)).padStart(4, '0');
  const varPart = String(variantIndex % 100).padStart(2, '0');
  const body12 = `${prefix}${seedPart}${itemPart}${varPart}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body12}${check}`;
}

export interface SeedAttributeTemplate {
  title: string;
  slug: string;
  type: 'item' | 'content' | 'category';
  values: string[];
  sort: number;
}

export interface SeedOptionTemplate {
  title: string;
  code: string;
  ui_type: 'text' | 'color' | 'image' | 'dropdown' | 'radio' | 'checkbox';
  values: Array<{ label: string; value: string; meta: string }>;
}

export const SEED_ATTRIBUTES: readonly SeedAttributeTemplate[] = [
  {
    title: 'Chất liệu',
    slug: 'material',
    type: 'item',
    values: ['Cotton', 'Polyester', 'Silk', 'Leather', 'Nhôm CNC', 'Gỗ tự nhiên'],
    sort: 1,
  },
  {
    title: 'Thời lượng đọc',
    slug: 'reading-time',
    type: 'content',
    values: ['2 phút', '5 phút', '10 phút', '15 phút'],
    sort: 2,
  },
  {
    title: 'Độ khó',
    slug: 'difficulty',
    type: 'content',
    values: ['Cơ bản', 'Trung bình', 'Nâng cao'],
    sort: 3,
  },
  {
    title: 'Sắc thái nội dung',
    slug: 'mood',
    type: 'content',
    values: ['Tích cực', 'Chuyên sâu', 'Thực tiễn', 'Gợi mở'],
    sort: 4,
  },
];

export const SEED_OPTIONS: readonly SeedOptionTemplate[] = [
  {
    title: 'Màu sắc',
    code: 'color',
    ui_type: 'color',
    values: [
      { label: 'Đỏ', value: 'red', meta: '#DC2626' },
      { label: 'Xanh dương', value: 'blue', meta: '#2563EB' },
      { label: 'Xanh lá', value: 'green', meta: '#16A34A' },
      { label: 'Đen', value: 'black', meta: '#111827' },
      { label: 'Trắng', value: 'white', meta: '#F8FAFC' },
      { label: 'Bạc', value: 'silver', meta: '#94A3B8' },
      { label: 'Vàng đồng', value: 'gold', meta: '#D97706' },
      { label: 'Xám than', value: 'charcoal', meta: '#334155' },
      { label: 'Xanh Navy', value: 'navy', meta: '#1E3A8A' },
    ],
  },
  {
    title: 'Kích cỡ',
    code: 'size',
    ui_type: 'text',
    values: [
      { label: 'S', value: 's', meta: '' },
      { label: 'M', value: 'm', meta: '' },
      { label: 'L', value: 'l', meta: '' },
      { label: 'XL', value: 'xl', meta: '' },
      { label: 'XXL', value: 'xxl', meta: '' },
      { label: '39', value: '39', meta: '' },
      { label: '40', value: '40', meta: '' },
      { label: '41', value: '41', meta: '' },
      { label: '42', value: '42', meta: '' },
    ],
  },
  {
    title: 'Switch bàn phím',
    code: 'switch',
    ui_type: 'text',
    values: [
      { label: 'Blue (Clicky)', value: 'blue', meta: '' },
      { label: 'Red (Linear)', value: 'red', meta: '' },
      { label: 'Brown (Tactile)', value: 'brown', meta: '' },
    ],
  },
  {
    title: 'Bậc giá phân phối',
    code: 'pricing',
    ui_type: 'dropdown',
    values: [
      { label: 'Giá lẻ', value: 'retail', meta: '100%' },
      { label: 'Giá sỉ', value: 'wholesale', meta: '90%' },
      { label: 'Giá đại lý', value: 'agency', meta: '80%' },
      { label: 'Giá dự án', value: 'project', meta: '75%' },
    ],
  },
];

export const CURATED_DEMO_IMAGES: ReadonlyArray<{
  key: string;
  url: string;
  folder: 'products' | 'posts' | 'banners' | 'general';
  nameVi: string;
  nameEn: string;
  tags: string[];
}> = [
  // Phones, tablets & wearables
  { key: 'smartphone', url: 'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Điện thoại thông minh trên bàn gỗ', nameEn: 'Flagship Smartphone on Desk', tags: ['smartphone', 'mobile', 'phone', 'dien-thoai'] },
  { key: 'smartphone-2', url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Cận cảnh màn hình điện thoại thông minh', nameEn: 'Smartphone Screen Close-up', tags: ['smartphone', 'mobile', 'phone'] },
  { key: 'smartphone-3', url: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Điện thoại thông minh nền sáng tối giản', nameEn: 'Smartphone Minimal Front View', tags: ['smartphone', 'mobile', 'phone'] },
  { key: 'tablet', url: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Máy tính bảng kèm bút cảm ứng', nameEn: 'Tablet with Stylus', tags: ['tablet', 'may-tinh-bang'] },
  { key: 'smartwatch', url: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đồng hồ thông minh dây đen', nameEn: 'Smartwatch Black Band', tags: ['smartwatch', 'wearable', 'dong-ho'] },
  { key: 'smartwatch-2', url: 'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đồng hồ thông minh hiển thị ứng dụng', nameEn: 'Smartwatch App Grid', tags: ['smartwatch', 'wearable', 'dong-ho'] },
  // Audio
  { key: 'headphones', url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Tai nghe chống ồn không dây', nameEn: 'Wireless Noise-Canceling Headphones', tags: ['headphones', 'audio', 'tai-nghe'] },
  { key: 'headphones-2', url: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Tai nghe ANC đen nhám tối giản', nameEn: 'Matte Black ANC Headphones', tags: ['headphones', 'audio', 'tai-nghe'] },
  { key: 'headphones-3', url: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Tai nghe chụp tai ốp gỗ cao cấp', nameEn: 'Premium Wood Over-Ear Headphones', tags: ['headphones', 'audio', 'tai-nghe'] },
  { key: 'speaker', url: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Loa Bluetooth di động Hi-Fi', nameEn: 'Portable Bluetooth Speaker', tags: ['speaker', 'audio', 'loa'] },
  // Workspace, IT & office electronics
  { key: 'keyboard', url: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bàn phím cơ keycap nhiều màu', nameEn: 'Custom Mechanical Keyboard', tags: ['keyboard', 'ban-phim'] },
  { key: 'keyboard-2', url: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bàn phím không dây trắng tối giản', nameEn: 'Minimal White Wireless Keyboard', tags: ['keyboard', 'ban-phim'] },
  { key: 'mouse', url: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Chuột công thái học không dây', nameEn: 'Wireless Ergonomic Mouse', tags: ['mouse', 'chuot'] },
  { key: 'monitor', url: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Màn hình 4K thiết kế tối giản', nameEn: 'Minimal 4K Display', tags: ['monitor', 'man-hinh'] },
  { key: 'monitor-2', url: 'https://images.unsplash.com/photo-1547119957-637f8679db1e?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Màn hình kép USB-C cho làm việc', nameEn: 'Dual USB-C Monitor Setup', tags: ['monitor', 'man-hinh'] },
  { key: 'printer', url: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Máy in văn phòng & Tem nhãn', nameEn: 'Office & Label Printer', tags: ['printer', 'may-in'] },
  { key: 'electronics-desk', url: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bộ thiết bị công nghệ làm việc nhóm', nameEn: 'Team Tech Workstation Bundle', tags: ['electronics', 'cong-nghe'] },
  // Smart home & IoT
  { key: 'smart-lock', url: 'https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Khóa cửa thông minh điều khiển qua app', nameEn: 'App-Controlled Smart Door Lock', tags: ['smartlock', 'security', 'iot'] },
  { key: 'robot-vac', url: 'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Robot hút bụi tự động thông minh', nameEn: 'Smart Robot Vacuum', tags: ['robot', 'vacuum', 'iot'] },
  // Furniture & home
  { key: 'chair', url: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Ghế văn phòng công thái học màu be', nameEn: 'Beige Ergonomic Office Chair', tags: ['chair', 'furniture', 'ghe'] },
  { key: 'chair-2', url: 'https://images.unsplash.com/photo-1505843490538-5133c6c7d0e1?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Ghế làm việc trắng hiện đại', nameEn: 'White Modern Desk Chair', tags: ['chair', 'furniture', 'ghe'] },
  { key: 'desk', url: 'https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bàn làm việc gỗ tối giản', nameEn: 'Minimal Wooden Desk', tags: ['desk', 'furniture', 'ban-lam-viec'] },
  { key: 'desk-2', url: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Góc bàn làm việc sáng hiện đại', nameEn: 'Bright Modern Studio Desk', tags: ['desk', 'furniture', 'ban-lam-viec'] },
  { key: 'desk-standing', url: 'https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bàn gỗ làm việc kèm đèn tối giản', nameEn: 'Wooden Desk with Warm Lamp', tags: ['desk', 'furniture', 'ban-lam-viec'] },
  { key: 'lamp', url: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đèn bàn LED hiện đại đen nhám', nameEn: 'Matte Black LED Desk Lamp', tags: ['lamp', 'lighting', 'den-ban'] },
  { key: 'lamp-2', url: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đèn thả trang trí trắng tối giản', nameEn: 'Minimal White Pendant Lamp', tags: ['lamp', 'lighting', 'den'] },
  { key: 'kitchen', url: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đồ gia dụng & Nhà bếp hiện đại', nameEn: 'Modern Home & Kitchen Gear', tags: ['kitchen', 'gia-dung'] },
  // Fashion, footwear & bags
  { key: 'tshirt', url: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Áo thun cotton trắng tối giản', nameEn: 'Minimal White Cotton T-Shirt', tags: ['tshirt', 'cotton', 'ao-thun'] },
  { key: 'shirt-linen', url: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Áo sơ mi Linen xanh dáng suông', nameEn: 'Relaxed Blue Linen Shirt', tags: ['shirt', 'linen', 'ao-so-mi'] },
  { key: 'menswear', url: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Trang phục nam công sở thanh lịch', nameEn: 'Tailored Menswear Suit', tags: ['menswear', 'thoi-trang-nam'] },
  { key: 'blazer', url: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Áo khoác Blazer công sở lịch lãm', nameEn: 'Tailored Office Blazer', tags: ['blazer', 'tailoring'] },
  { key: 'trousers', url: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Quần tây ống đứng kaki thanh lịch', nameEn: 'Tailored Chino Trousers', tags: ['trousers', 'quan-nam', 'quan-tay'] },
  { key: 'dress', url: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Váy & Đầm nữ thanh lịch màu đỏ', nameEn: 'Elegant Red Evening Dress', tags: ['dress', 'womenswear', 'vay-dam'] },
  { key: 'fashion-acc', url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Đồng hồ & Phụ kiện thời trang tối giản', nameEn: 'Minimal Watch & Accessories', tags: ['accessories', 'phu-kien-thoi-trang'] },
  { key: 'jacket', url: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Áo khoác da cổ điển', nameEn: 'Classic Leather Jacket', tags: ['jacket', 'outerwear', 'ao-khoac'] },
  { key: 'sneaker', url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Giày chạy bộ thể thao màu đỏ', nameEn: 'Red Running Sneaker', tags: ['sneaker', 'running', 'chay-bo'] },
  { key: 'sneaker-2', url: 'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Giày thể thao chạy bộ trắng cam', nameEn: 'White & Orange Running Sneaker', tags: ['sneaker', 'running', 'chay-bo'] },
  { key: 'sneaker-tan', url: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Giày sneaker da cổ điển màu nâu', nameEn: 'Classic Tan Leather Sneaker', tags: ['sneaker', 'footwear'] },
  { key: 'backpack', url: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Balo laptop chống nước màu xanh đen', nameEn: 'Navy Waterproof Laptop Backpack', tags: ['backpack', 'bags', 'balo'] },
  { key: 'backpack-2', url: 'https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Balo du lịch & laptop màu nâu đất', nameEn: 'Terracotta Commuter Backpack', tags: ['backpack', 'bags', 'balo'] },
  { key: 'handbag', url: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Túi xách da đen khóa kim loại', nameEn: 'Black Leather Handbag', tags: ['bag', 'leather', 'tui-xach'] },
  // Sports & outdoor
  { key: 'camping', url: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Lều & Dụng cụ cắm trại ngoài trời', nameEn: 'Camping Tent & Outdoor Gear', tags: ['camping', 'outdoor', 'cam-trai'] },
  // Food, coffee & tea
  { key: 'coffee', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Cà phê đặc sản latte art', nameEn: 'Specialty Latte Art Coffee', tags: ['coffee', 'ca-phe'] },
  { key: 'coffee-brew', url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Tách cà phê Espresso rang mộc', nameEn: 'Fresh Brewed Espresso Cup', tags: ['coffee', 'espresso', 'ca-phe'] },
  { key: 'coffee-beans', url: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Hạt cà phê rang xay đặc sản', nameEn: 'Roasted Coffee Beans Close-up', tags: ['coffee', 'beans', 'arabica', 'robusta'] },
  { key: 'coffee-bag', url: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Túi cà phê hạt rang mộc đóng gói', nameEn: 'Whole Bean Coffee Pouch', tags: ['coffee', 'packaging', 'arabica'] },
  { key: 'coffee-black', url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Cà phê đen Pour Over thủ công', nameEn: 'Hand-Poured Black Coffee', tags: ['coffee', 'pourover', 'v60'] },
  { key: 'mug', url: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Ly gốm sứ trắng tối giản', nameEn: 'Minimal White Ceramic Mug', tags: ['mug', 'tumbler', 'ceramic'] },
  { key: 'matcha', url: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Trà Matcha Uji latte xanh ngọc', nameEn: 'Ceremonial Matcha Latte', tags: ['matcha', 'tea'] },
  { key: 'tea', url: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Trà chanh & Ô Long giải khát', nameEn: 'Artisan Iced Tea Glass', tags: ['tea', 'oolong'] },
  { key: 'gift-box', url: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Hộp quà tặng thắt nơ cao cấp', nameEn: 'Ribbon Gift Box Packaging', tags: ['giftbox', 'gift'] },
  // Beauty, toys, stationery, auto, pet
  { key: 'skincare', url: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bộ dưỡng da thảo mộc', nameEn: 'Botanical Skincare Set', tags: ['skincare', 'beauty', 'cham-soc-da'] },
  { key: 'serum', url: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Sữa dưỡng & Serum cấp ẩm dịu nhẹ', nameEn: 'Hydrating Lotion & Serum', tags: ['serum', 'skincare', 'beauty'] },
  { key: 'toy', url: 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Bộ lắp ghép sáng tạo STEM', nameEn: 'Creative STEM Building Blocks', tags: ['toys', 'stem', 'do-choi'] },
  { key: 'notebook', url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Sổ tay & Sách giấy kem tối giản', nameEn: 'Open Journal & Stationery', tags: ['stationery', 'books', 'sach'] },
  { key: 'auto', url: 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Xe ô tô & Phụ kiện chăm sóc sơn', nameEn: 'Car & Exterior Care', tags: ['automotive', 'car', 'o-to'] },
  { key: 'pet', url: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=800&q=75', folder: 'products', nameVi: 'Thú cưng & Phụ kiện chăm sóc', nameEn: 'Pet Care Essentials', tags: ['pet', 'thu-cung'] },
  // Editorial posts
  { key: 'post-ai', url: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Xu hướng AI trong thương mại', nameEn: 'AI Trends in Commerce', tags: ['ai', 'blog'] },
  { key: 'post-workspace', url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Không gian văn phòng hiện đại', nameEn: 'Modern Office Space', tags: ['workspace', 'blog'] },
  { key: 'post-warehouse', url: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Vận hành kho hàng đa chi nhánh', nameEn: 'Multi-Warehouse Operations', tags: ['logistics', 'warehouse'] },
  { key: 'post-report', url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Báo cáo phân tích thị trường', nameEn: 'Market Analytics Report', tags: ['report', 'analytics'] },
  { key: 'post-event', url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Hội thảo & Sự kiện doanh nghiệp', nameEn: 'Corporate Events & Summits', tags: ['event', 'workshop'] },
  { key: 'post-guide', url: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=75', folder: 'posts', nameVi: 'Cẩm nang & Hướng dẫn sử dụng', nameEn: 'Guides & Tutorials', tags: ['tutorial', 'guide'] },
  // Banners
  { key: 'banner-hero', url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=75', folder: 'banners', nameVi: 'Banner Bộ sưu tập Mới', nameEn: 'New Collection Hero Banner', tags: ['banner', 'hero', 'retail'] },
  { key: 'banner-tech', url: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1200&q=75', folder: 'banners', nameVi: 'Banner Thiết bị Công nghệ', nameEn: 'Technology Showcase Banner', tags: ['banner', 'showcase'] },
  { key: 'banner-office', url: 'https://images.unsplash.com/photo-1497215842964-222b430dc094?auto=format&fit=crop&w=1200&q=75', folder: 'banners', nameVi: 'Banner Không gian Doanh nghiệp', nameEn: 'Enterprise Workspace Banner', tags: ['banner', 'b2b'] },
  // Lightweight portraits for customer avatars
  { key: 'avatar-1', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=75', folder: 'general', nameVi: 'Ảnh đại diện khách hàng nam 01', nameEn: 'Customer Avatar Male 01', tags: ['avatar', 'portrait', 'male'] },
  { key: 'avatar-2', url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=75', folder: 'general', nameVi: 'Ảnh đại diện khách hàng nữ 01', nameEn: 'Customer Avatar Female 01', tags: ['avatar', 'portrait', 'female'] },
  { key: 'avatar-3', url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=75', folder: 'general', nameVi: 'Ảnh đại diện khách hàng nam 02', nameEn: 'Customer Avatar Male 02', tags: ['avatar', 'portrait', 'male'] },
  { key: 'avatar-4', url: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=256&q=75', folder: 'general', nameVi: 'Ảnh đại diện khách hàng nữ 02', nameEn: 'Customer Avatar Female 02', tags: ['avatar', 'portrait', 'female'] },
];

export const SHOWCASE_STAFF_POOL = [
  { code: 'STF-001', fullName: 'Trần Quốc Bảo', department: 'Vận hành & Kho', position: 'Trưởng kho tổng', phone: '0909 111 222', salary: 18500000, role: 'warehouse' },
  { code: 'STF-002', fullName: 'Nguyễn Thu Hà', department: 'Vận hành & Kho', position: 'Quản lý kho Hà Nội', phone: '0912 333 444', salary: 16500000, role: 'warehouse' },
  { code: 'STF-003', fullName: 'Lê Minh Khang', department: 'Kinh doanh', position: 'Cửa hàng trưởng Đà Nẵng', phone: '0935 555 666', salary: 17000000, role: 'sales_staff' },
  { code: 'STF-004', fullName: 'Phạm Hoàng Yến', department: 'Kinh doanh', position: 'Trưởng nhóm bán hàng B2B', phone: '0908 222 333', salary: 21000000, role: 'manager' },
  { code: 'STF-005', fullName: 'Võ Đức Thịnh', department: 'Kinh doanh', position: 'Chuyên viên tư vấn', phone: '0918 444 555', salary: 12500000, role: 'staff' },
  { code: 'STF-006', fullName: 'Đỗ Thanh Mai', department: 'Kế toán & Tài chính', position: 'Kế toán trưởng', phone: '0938 666 777', salary: 24000000, role: 'accountant' },
  { code: 'STF-007', fullName: 'Bùi Quang Huy', department: 'Giao vận & Lắp đặt', position: 'Tài xế xe tải 1.5T', phone: '0977 888 999', salary: 13500000, role: 'staff' },
  { code: 'STF-008', fullName: 'Huỳnh Ngọc Lan', department: 'Nội dung & SEO', position: 'Biên tập viên chính', phone: '0903 123 456', salary: 15500000, role: 'content_editor' },
  { code: 'STF-009', fullName: 'Đặng Gia Minh', department: 'Sản phẩm', position: 'Quản lý danh mục SKU', phone: '0914 234 567', salary: 19500000, role: 'product_manager' },
  { code: 'STF-010', fullName: 'Ngô Bảo Trâm', department: 'Nhân sự', position: 'Chuyên viên C&B', phone: '0966 345 678', salary: 16000000, role: 'hr_manager' },
  { code: 'STF-011', fullName: 'Phan Tuấn Kiệt', department: 'Giao vận & Lắp đặt', position: 'Kỹ thuật viên lắp đặt', phone: '0944 456 789', salary: 13000000, role: 'staff' },
  { code: 'STF-012', fullName: 'Trương Mỹ Linh', department: 'Nội dung & SEO', position: 'Chuyên viên Content Writer', phone: '0902 567 890', salary: 11500000, role: 'content_writer' },
  { code: 'STF-013', fullName: 'Lý Văn Tài', department: 'Giao vận & Lắp đặt', position: 'Tài xế giao nhanh nội thành', phone: '0933 678 901', salary: 12000000, role: 'staff' },
  { code: 'STF-014', fullName: 'Hoàng Kim Ngân', department: 'Kinh doanh', position: 'Chăm sóc khách hàng VIP', phone: '0981 789 012', salary: 14000000, role: 'staff' },
] as const;

export const SHOWCASE_EXTENDED_CUSTOMERS = [
  { name: 'Công ty TNHH Kiến trúc & Nội thất An Gia', phone: '028 3822 1010', email: 'purchasing@angia.demo.local', segment: 'wholesale' as const, address: '42 Nguyễn Thị Minh Khai, Quận 1, TP.HCM' },
  { name: 'Nguyễn Hải Đăng', phone: '0901 234 501', email: 'haidang@demo.local', segment: 'vip' as const, address: '18 Võ Thị Sáu, Quận 3, TP.HCM' },
  { name: 'Tập đoàn Công nghệ Bình Minh', phone: '024 3777 2020', email: 'tender@binhminh.demo.local', segment: 'wholesale' as const, address: 'KĐT Mỹ Đình, Nam Từ Liêm, Hà Nội' },
  { name: 'Trần Bảo Ngọc', phone: '0912 345 602', email: 'baongoc@demo.local', segment: 'retail' as const, address: '91 Trần Hưng Đạo, Hoàn Kiếm, Hà Nội' },
  { name: 'Phạm Việt Hoàng', phone: '0934 567 803', email: 'viethoang@demo.local', segment: 'vip' as const, address: '205 Nguyễn Văn Linh, Hải Châu, Đà Nẵng' },
  { name: 'Chuỗi Cà phê Sương Mai', phone: '028 3999 3030', email: 'ops@suongmai.demo.local', segment: 'wholesale' as const, address: '140 Phan Xích Long, Phú Nhuận, TP.HCM' },
  { name: 'Đinh Thảo Vy', phone: '0978 901 204', email: 'thaovy@demo.local', segment: 'retail' as const, address: '66 Cách Mạng Tháng 8, Cần Thơ' },
  { name: 'Vũ Quốc Tuấn', phone: '0988 112 205', email: 'quoctuan@demo.local', segment: 'vip' as const, address: '33 Lê Lợi, TP. Vinh, Nghệ An' },
  { name: 'Công ty CP Giáo dục Sáng Tạo', phone: '024 3555 4040', email: 'procurement@edust.demo.local', segment: 'wholesale' as const, address: '12 Xuân Thủy, Cầu Giấy, Hà Nội' },
] as const;

export const SHOWCASE_STATIC_PAGES = (brandName: string, hotline: string, address: string, legalName: string) => [
  {
    title: { vi: `Giới thiệu về ${brandName}`, en: `About ${brandName}` },
    slug: { vi: 'gioi-thieu', en: 'about-us' },
    body: {
      vi: `<p>${brandName} (${legalName}) vận hành nền tảng thương mại điện tử đa ngành, quản trị kho đa chi nhánh và hệ thống CMS song ngữ hiện đại.</p><p>Với mạng lưới 3 chi nhánh tại TP.HCM, Hà Nội và Đà Nẵng cùng quy trình giao vận chuẩn hóa, chúng tôi đồng hành cùng cả khách hàng cá nhân lẫn đối tác doanh nghiệp B2B.</p>`,
      en: `<p>${brandName} operates a multi-category commerce platform with omnichannel fulfillment and bilingual CMS management.</p><p>Backed by three branches in HCMC, Hanoi, and Da Nang, we serve both retail buyers and enterprise B2B partners.</p>`,
    },
    seoTitle: { vi: `Giới thiệu — ${brandName}`, en: `About Us — ${brandName}` },
    seoDescription: { vi: `Thông tin doanh nghiệp và hệ thống chi nhánh ${brandName}.`, en: `Company profile and branch network for ${brandName}.` },
    seoKeywords: ['gioi-thieu', 'tm-admin', 'thuong-mai-da-kenh'],
    template: 'standard',
  },
  {
    title: { vi: 'Chính sách bảo hành & Đổi trả', en: 'Warranty & Returns Policy' },
    slug: { vi: 'chinh-sach-bao-hanh', en: 'warranty-and-returns' },
    body: {
      vi: '<p>Hỗ trợ đổi mới trong 15 ngày cho lỗi nhà sản xuất và bảo hành chính hãng minh bạch qua mã sản phẩm/IMEI.</p><ul><li>Đổi trả nhanh tại 3 chi nhánh toàn quốc.</li><li>Tra cứu bảo hành trực tuyến theo số điện thoại hoặc IMEI.</li></ul>',
      en: '<p>15-day defect replacement and transparent official warranty coverage across all SKUs.</p><ul><li>Fast exchange at three nationwide branches.</li><li>Online warranty lookup by phone number or IMEI.</li></ul>',
    },
    seoTitle: { vi: `Chính sách bảo hành — ${brandName}`, en: `Warranty Policy — ${brandName}` },
    seoDescription: { vi: 'Quy định bảo hành và đổi trả sản phẩm.', en: 'Warranty coverage and return procedure.' },
    seoKeywords: ['bao-hanh', 'doi-tra', 'imei'],
    template: 'policy',
  },
  {
    title: { vi: 'Liên hệ & Hệ thống chi nhánh', en: 'Contact & Branch Network' },
    slug: { vi: 'lien-he', en: 'contact' },
    body: {
      vi: `<p>Hotline: <strong>${hotline}</strong> — Trụ sở chính: ${address}. Có mặt tại TP.HCM, Hà Nội và Đà Nẵng.</p><p>Giờ làm việc: Thứ 2 – Thứ 7 (08:00 – 18:00). Hỗ trợ báo giá dự án và xuất hóa đơn VAT điện tử trong 24 giờ.</p>`,
      en: `<p>Hotline: <strong>${hotline}</strong> — HQ: ${address}. Branches in HCMC, Hanoi, and Da Nang.</p><p>Hours: Mon – Sat (08:00 – 18:00). Project quotes and electronic VAT invoices issued within 24 hours.</p>`,
    },
    seoTitle: { vi: `Liên hệ — ${brandName}`, en: `Contact — ${brandName}` },
    seoDescription: { vi: 'Địa chỉ showroom, kho hàng và kênh hỗ trợ.', en: 'Showroom addresses and customer support.' },
    seoKeywords: ['lien-he', 'chi-nhanh', 'hotline'],
    template: 'contact',
  },
  {
    title: { vi: 'Chính sách bảo mật thông tin', en: 'Privacy Policy' },
    slug: { vi: 'chinh-sach-bao-mat', en: 'privacy-policy' },
    body: {
      vi: '<p>Cam kết bảo vệ dữ liệu cá nhân của khách hàng, minh bạch mục đích xử lý và tuân thủ chuẩn an toàn thông tin.</p><p>Mọi thông tin giao dịch đều được mã hóa truyền tải TLS và phân quyền truy cập nghiêm ngặt.</p>',
      en: '<p>We protect customer personal data with strict access controls and transparent processing policies.</p><p>All transaction records are encrypted in transit and guarded by role-based access control.</p>',
    },
    seoTitle: { vi: `Chính sách bảo mật — ${brandName}`, en: `Privacy Policy — ${brandName}` },
    seoDescription: { vi: 'Cam kết bảo mật dữ liệu khách hàng.', en: 'Customer data privacy commitments.' },
    seoKeywords: ['bao-mat', 'quyen-rieng-tu', 'privacy'],
    template: 'policy',
  },
  {
    title: { vi: 'Điều khoản sử dụng dịch vụ', en: 'Terms of Service' },
    slug: { vi: 'dieu-khoan-su-dung', en: 'terms-of-service' },
    body: {
      vi: '<p>Quy định quyền và nghĩa vụ của người mua, đại lý và nhà cung cấp khi giao dịch trên hệ thống.</p><p>Các mức giá bán lẻ, bán sỉ và dự án được áp dụng tự động theo nhóm khách hàng và thời gian hiệu lực của báo giá.</p>',
      en: '<p>Rights and responsibilities for buyers, resellers, and suppliers using the commerce platform.</p><p>Retail, wholesale, and project pricing tiers apply automatically per segment and quote validity.</p>',
    },
    seoTitle: { vi: `Điều khoản dịch vụ — ${brandName}`, en: `Terms of Service — ${brandName}` },
    seoDescription: { vi: 'Điều khoản giao dịch và sử dụng website.', en: 'Terms governing website and B2B usage.' },
    seoKeywords: ['dieu-khoan', 'terms', 'b2b'],
    template: 'policy',
  },
  {
    title: { vi: 'Chính sách vận chuyển & Lắp đặt', en: 'Shipping & Installation Policy' },
    slug: { vi: 'chinh-sach-van-chuyen', en: 'shipping-policy' },
    body: {
      vi: '<p>Giao nhanh qua GHN/GHTK/Viettel Post hoặc đội xe nội bộ hỗ trợ lắp đặt tận nơi cho đơn dự án B2B.</p><p>Miễn phí vận chuyển toàn quốc cho đơn hàng đạt giá trị tối thiểu theo chương trình khuyến mãi đang áp dụng.</p>',
      en: '<p>Express courier delivery or scheduled in-house trucks with on-site installation for project orders.</p><p>Free nationwide shipping applies automatically for qualifying order totals.</p>',
    },
    seoTitle: { vi: `Chính sách vận chuyển — ${brandName}`, en: `Shipping Policy — ${brandName}` },
    seoDescription: { vi: 'Biểu phí giao hàng và điều phối lắp đặt.', en: 'Shipping fees and installation dispatch.' },
    seoKeywords: ['van-chuyen', 'giao-hang', 'lap-dat'],
    template: 'policy',
  },
  {
    title: { vi: 'Câu hỏi thường gặp (FAQ)', en: 'Frequently Asked Questions' },
    slug: { vi: 'cau-hoi-thuong-gap', en: 'faq' },
    body: {
      vi: '<p>Giải đáp nhanh về đặt hàng sỉ, xuất hóa đơn VAT, theo dõi vận đơn và chính sách đại lý.</p><p>Khách hàng doanh nghiệp có thể yêu cầu báo giá nhanh và theo dõi lịch sử giao hàng trực tiếp trên cổng thông tin.</p>',
      en: '<p>Quick answers covering wholesale pricing, VAT invoices, parcel tracking, and reseller programs.</p><p>Enterprise accounts can request quotes and monitor fulfillment status directly in the portal.</p>',
    },
    seoTitle: { vi: `FAQ — ${brandName}`, en: `FAQ — ${brandName}` },
    seoDescription: { vi: 'Tổng hợp câu hỏi thường gặp từ khách hàng.', en: 'Common customer questions and answers.' },
    seoKeywords: ['faq', 'ho-tro', 'cau-hoi-thuong-gap'],
    template: 'standard',
  },
];

export const SHOWCASE_REDIRECTS = [
  { fromPath: '/old-shop', toPath: '/san-pham', statusCode: 301 as const, matchType: 'exact' as const, hits: 142, note: 'Di chuyển trang cửa hàng cũ sang URL chuẩn.' },
  { fromPath: '/blog', toPath: '/tin-tuc', statusCode: 301 as const, matchType: 'prefix' as const, hits: 98, note: 'Chuẩn hóa chuyên mục tin tức tiếng Việt.' },
  { fromPath: '/about', toPath: '/gioi-thieu', statusCode: 301 as const, matchType: 'exact' as const, hits: 64, note: 'Chuyển hướng đường dẫn giới thiệu cũ.' },
  { fromPath: '/contact-us', toPath: '/lien-he', statusCode: 301 as const, matchType: 'exact' as const, hits: 51, note: 'Chuẩn hóa trang liên hệ.' },
  { fromPath: '/bao-hanh', toPath: '/chinh-sach-bao-hanh', statusCode: 301 as const, matchType: 'exact' as const, hits: 39, note: 'Rút gọn cũ về trang chính sách bảo hành.' },
  { fromPath: '/privacy', toPath: '/chinh-sach-bao-mat', statusCode: 302 as const, matchType: 'exact' as const, hits: 27, note: 'Tạm chuyển hướng sang trang bảo mật tiếng Việt.' },
  { fromPath: '/terms', toPath: '/dieu-khoan-su-dung', statusCode: 302 as const, matchType: 'exact' as const, hits: 22, note: 'Tạm chuyển hướng sang điều khoản tiếng Việt.' },
  { fromPath: '/khuyen-mai-tet', toPath: '/san-pham?tag=discount', statusCode: 302 as const, matchType: 'exact' as const, hits: 118, note: 'Chiến dịch mùa vụ chuyển về trang ưu đãi.' },
  { fromPath: '/danh-muc/dien-tu', toPath: '/san-pham/dien-tu', statusCode: 301 as const, matchType: 'exact' as const, hits: 73, note: 'Tối ưu cấu trúc slug danh mục điện tử.' },
  { fromPath: '/danh-muc/thoi-trang', toPath: '/san-pham/thoi-trang', statusCode: 301 as const, matchType: 'exact' as const, hits: 45, note: 'Tối ưu cấu trúc slug danh mục thời trang.' },
  { fromPath: '/huong-dan', toPath: '/tin-tuc/huong-dan', statusCode: 301 as const, matchType: 'exact' as const, hits: 84, note: 'Gom chuyên mục hướng dẫn vào tin tức.' },
  { fromPath: '/ho-tro', toPath: '/cau-hoi-thuong-gap', statusCode: 302 as const, matchType: 'exact' as const, hits: 31, note: 'Điều hướng trang hỗ trợ về FAQ.' },
];

export const SHOWCASE_MULTI_CATEGORY_PACK: SeedIndustryPack = {
  brandName: 'TM Admin',
  legalName: 'Công ty TNHH Giải pháp TM Admin',
  website: 'https://tm-admin.local',
  email: 'contact@tm-admin.local',
  hotline: '1900 6886',
  address: '214 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh',
  categories: [
    // Product categories (1–3 levels: keeps all 10 existing Level-1 roots intact + adds Level 2 & Level 3 branches)
    { type: 'product', vi: 'Điện tử & Công nghệ', en: 'Electronics', slugVi: 'dien-tu', slugEn: 'electronics', imageKey: 'electronics-desk' },
    { type: 'product', vi: 'Điện thoại & Máy tính bảng', en: 'Phones & Tablets', slugVi: 'dien-thoai-tablet', slugEn: 'phones-tablets', parentSlugVi: 'dien-tu', imageKey: 'smartphone' },
    { type: 'product', vi: 'Smartphone cao cấp', en: 'Flagship Smartphones', slugVi: 'smartphone-cao-cap', slugEn: 'flagship-smartphones', parentSlugVi: 'dien-thoai-tablet', imageKey: 'smartphone-2' },
    { type: 'product', vi: 'Máy tính bảng', en: 'Tablets', slugVi: 'may-tinh-bang', slugEn: 'tablets', parentSlugVi: 'dien-thoai-tablet', imageKey: 'tablet' },
    { type: 'product', vi: 'Âm thanh & Tai nghe', en: 'Audio & Headphones', slugVi: 'am-thanh-tai-nghe', slugEn: 'audio-headphones', parentSlugVi: 'dien-tu', imageKey: 'headphones' },
    { type: 'product', vi: 'Tai nghe không dây', en: 'Wireless Headphones', slugVi: 'tai-nghe-khong-day', slugEn: 'wireless-headphones', parentSlugVi: 'am-thanh-tai-nghe', imageKey: 'headphones-2' },
    { type: 'product', vi: 'Loa Bluetooth', en: 'Bluetooth Speakers', slugVi: 'loa-bluetooth', slugEn: 'bluetooth-speakers', parentSlugVi: 'am-thanh-tai-nghe', imageKey: 'speaker' },
    { type: 'product', vi: 'Thiết bị đeo tay', en: 'Wearables', slugVi: 'thiet-bi-deo-tay', slugEn: 'wearables', parentSlugVi: 'dien-tu', imageKey: 'smartwatch' },

    { type: 'product', vi: 'Thời trang', en: 'Clothing', slugVi: 'thoi-trang', slugEn: 'clothing', imageKey: 'menswear' },
    { type: 'product', vi: 'Thời trang nam', en: 'Menswear', slugVi: 'thoi-trang-nam', slugEn: 'menswear', parentSlugVi: 'thoi-trang', imageKey: 'blazer' },
    { type: 'product', vi: 'Áo nam', en: 'Men Tops', slugVi: 'ao-nam', slugEn: 'men-tops', parentSlugVi: 'thoi-trang-nam', imageKey: 'tshirt' },
    { type: 'product', vi: 'Quần nam', en: 'Men Bottoms', slugVi: 'quan-nam', slugEn: 'men-bottoms', parentSlugVi: 'thoi-trang-nam', imageKey: 'trousers' },
    { type: 'product', vi: 'Thời trang nữ', en: 'Womenswear', slugVi: 'thoi-trang-nu', slugEn: 'womenswear', parentSlugVi: 'thoi-trang', imageKey: 'dress' },
    { type: 'product', vi: 'Váy & Đầm', en: 'Dresses & Skirts', slugVi: 'vay-dam', slugEn: 'dresses-skirts', parentSlugVi: 'thoi-trang-nu', imageKey: 'dress' },
    { type: 'product', vi: 'Phụ kiện thời trang', en: 'Fashion Accessories', slugVi: 'phu-kien-thoi-trang', slugEn: 'fashion-accessories', parentSlugVi: 'thoi-trang', imageKey: 'fashion-acc' },

    { type: 'product', vi: 'Nhà cửa & Đời sống', en: 'Home & Garden', slugVi: 'nha-cua-doi-song', slugEn: 'home-garden', imageKey: 'desk' },
    { type: 'product', vi: 'Nội thất văn phòng', en: 'Office Furniture', slugVi: 'noi-that-van-phong', slugEn: 'office-furniture', parentSlugVi: 'nha-cua-doi-song', imageKey: 'desk-standing' },
    { type: 'product', vi: 'Ghế công thái học', en: 'Ergonomic Chairs', slugVi: 'ghe-cong-thai-hoc', slugEn: 'ergonomic-chairs', parentSlugVi: 'noi-that-van-phong', imageKey: 'chair' },
    { type: 'product', vi: 'Bàn làm việc', en: 'Work Desks', slugVi: 'ban-lam-viec', slugEn: 'work-desks', parentSlugVi: 'noi-that-van-phong', imageKey: 'desk-2' },
    { type: 'product', vi: 'Gia dụng & Nhà bếp', en: 'Home & Kitchen', slugVi: 'gia-dung-bep', slugEn: 'home-kitchen', parentSlugVi: 'nha-cua-doi-song', imageKey: 'kitchen' },

    { type: 'product', vi: 'Thể thao & Dã ngoại', en: 'Sports & Outdoors', slugVi: 'the-thao-da-ngoai', slugEn: 'sports-outdoors', imageKey: 'sneaker' },
    { type: 'product', vi: 'Chạy bộ & Fitness', en: 'Running & Fitness', slugVi: 'chay-bo-fitness', slugEn: 'running-fitness', parentSlugVi: 'the-thao-da-ngoai', imageKey: 'sneaker-2' },
    { type: 'product', vi: 'Cắm trại & Outdoor', en: 'Camping & Outdoor', slugVi: 'cam-trai-outdoor', slugEn: 'camping-outdoor', parentSlugVi: 'the-thao-da-ngoai', imageKey: 'camping' },

    { type: 'product', vi: 'Sức khỏe & Sắc đẹp', en: 'Beauty & Health', slugVi: 'suc-khoe-sac-dep', slugEn: 'beauty-health', imageKey: 'skincare' },
    { type: 'product', vi: 'Chăm sóc da', en: 'Skincare', slugVi: 'cham-soc-da', slugEn: 'skincare', parentSlugVi: 'suc-khoe-sac-dep', imageKey: 'skincare' },
    { type: 'product', vi: 'Serum & Dưỡng ẩm', en: 'Serums & Moisturizers', slugVi: 'serum-duong-am', slugEn: 'serums-moisturizers', parentSlugVi: 'cham-soc-da', imageKey: 'serum' },

    { type: 'product', vi: 'Đồ chơi & Trò chơi', en: 'Toys & Games', slugVi: 'do-choi-tro-choi', slugEn: 'toys-games', imageKey: 'toy' },
    { type: 'product', vi: 'Thực phẩm & Đồ uống', en: 'Food & Beverages', slugVi: 'thuc-pham-do-uong', slugEn: 'food-beverages', imageKey: 'coffee-beans' },
    { type: 'product', vi: 'Sách & Văn phòng phẩm', en: 'Books & Stationery', slugVi: 'sach-van-phong-pham', slugEn: 'books-stationery', imageKey: 'notebook' },
    { type: 'product', vi: 'Ô tô & Xe máy', en: 'Automotive', slugVi: 'o-to-xe-may', slugEn: 'automotive', imageKey: 'auto' },
    { type: 'product', vi: 'Đồ dùng thú cưng', en: 'Pet Supplies', slugVi: 'do-dung-thu-cung', slugEn: 'pet-supplies', imageKey: 'pet' },

    // Content/news categories (1–3 levels: keeps all 6 existing Level-1 roots intact + adds Level 2 & Level 3 branches)
    { type: 'post', vi: 'Tin tức chung', en: 'General News', slugVi: 'tin-tuc-chung', slugEn: 'general-news', imageKey: 'post-workspace' },
    { type: 'post', vi: 'Tin thị trường', en: 'Market News', slugVi: 'tin-thi-truong', slugEn: 'market-news', parentSlugVi: 'tin-tuc-chung', imageKey: 'post-report' },
    { type: 'post', vi: 'Báo cáo ngành', en: 'Industry Reports', slugVi: 'bao-cao-nganh', slugEn: 'industry-reports', parentSlugVi: 'tin-thi-truong', imageKey: 'post-report' },
    { type: 'post', vi: 'Sự kiện & Thông báo', en: 'Events & Notices', slugVi: 'su-kien-thong-bao', slugEn: 'events-notices', parentSlugVi: 'tin-tuc-chung', imageKey: 'post-event' },

    { type: 'post', vi: 'Hướng dẫn', en: 'Tutorials', slugVi: 'huong-dan', slugEn: 'tutorials', imageKey: 'post-guide' },
    { type: 'post', vi: 'Hướng dẫn sử dụng', en: 'User Guides', slugVi: 'huong-dan-su-dung-sp', slugEn: 'product-user-guides', parentSlugVi: 'huong-dan', imageKey: 'post-guide' },
    { type: 'post', vi: 'Mẹo tối ưu hiệu suất', en: 'Optimization Tips', slugVi: 'meo-toi-uu-hieu-suat', slugEn: 'optimization-tips', parentSlugVi: 'huong-dan-su-dung-sp', imageKey: 'post-workspace' },
    { type: 'post', vi: 'Câu hỏi thường gặp', en: 'FAQ', slugVi: 'cau-hoi-thuong-gap', slugEn: 'faq', parentSlugVi: 'huong-dan', imageKey: 'post-guide' },

    { type: 'post', vi: 'Xu hướng AI', en: 'AI Trends', slugVi: 'xu-huong-ai', slugEn: 'ai-trends', imageKey: 'post-ai' },
    { type: 'post', vi: 'AI trong vận hành', en: 'AI in Operations', slugVi: 'ai-trong-van-hanh', slugEn: 'ai-in-operations', parentSlugVi: 'xu-huong-ai', imageKey: 'post-ai' },
    { type: 'post', vi: 'Tự động hóa bán hàng', en: 'Sales Automation', slugVi: 'tu-dong-hoa-ban-hang', slugEn: 'sales-automation', parentSlugVi: 'ai-trong-van-hanh', imageKey: 'post-report' },

    { type: 'post', vi: 'Đồ chơi công nghệ', en: 'Gadgets', slugVi: 'do-choi-cong-nghe', slugEn: 'gadgets', imageKey: 'desk-2' },

    { type: 'post', vi: 'Đánh giá sản phẩm', en: 'Product Reviews', slugVi: 'danh-gia-san-pham', slugEn: 'product-reviews', imageKey: 'headphones-2' },
    { type: 'post', vi: 'So sánh chi tiết', en: 'Comparisons', slugVi: 'so-sanh-chi-tiet', slugEn: 'comparisons', parentSlugVi: 'danh-gia-san-pham', imageKey: 'smartphone-2' },
    { type: 'post', vi: 'Trên tay nhanh', en: 'Hands-on', slugVi: 'tren-tay-nhanh', slugEn: 'hands-on', parentSlugVi: 'danh-gia-san-pham', imageKey: 'smartwatch' },

    { type: 'post', vi: 'Nghiên cứu điển hình', en: 'Case Studies', slugVi: 'nghien-cuu-dien-hinh', slugEn: 'case-studies', imageKey: 'post-warehouse' },
  ],
  products: [
    {
      skuPrefix: 'TECH-SP', uom: 'Chiếc', categorySlugVi: 'dien-tu', categoryNameVi: 'Điện tử & Công nghệ',
      vi: 'Điện thoại thông minh Nova X1 Pro', en: 'Nova X1 Pro Smartphone',
      slugVi: 'dien-thoai-nova-x1-pro', slugEn: 'nova-x1-pro-smartphone',
      descVi: '<p>Màn hình OLED 120Hz, chip thế hệ mới, hỗ trợ quản lý bảo hành điện tử theo IMEI.</p>',
      descEn: '<p>120Hz OLED flagship smartphone with IMEI serial warranty tracking.</p>',
      price: 18990000, compareAtPrice: 20990000, costPrice: 14500000, tags: ['imei', 'flagship', 'eco-friendly'],
      imageKey: 'smartphone', galleryKeys: ['smartphone-2', 'smartphone-3'],
    },
    {
      skuPrefix: 'AUDIO', uom: 'Chiếc', categorySlugVi: 'dien-tu', categoryNameVi: 'Điện tử & Công nghệ',
      vi: 'Tai nghe chống ồn không dây ANC Pro', en: 'Wireless Noise-Canceling Headphones',
      slugVi: 'tai-nghe-chong-on-khong-day', slugEn: 'wireless-noise-canceling-headphones',
      descVi: '<p>Chống ồn chủ động đa chế độ, thời lượng pin 40 giờ, sạc nhanh USB-C.</p>',
      descEn: '<p>Adaptive active noise cancellation with 40-hour battery life.</p>',
      price: 4990000, compareAtPrice: 5790000, costPrice: 3250000, tags: ['new-arrival', 'audio', 'variant'],
      imageKey: 'headphones', galleryKeys: ['headphones-2', 'headphones-3'],
    },
    {
      skuPrefix: 'FURN', uom: 'Chiếc', categorySlugVi: 'nha-cua-doi-song', categoryNameVi: 'Nhà cửa & Đời sống',
      vi: 'Ghế văn phòng công thái học Aero', en: 'Ergonomic Office Chair',
      slugVi: 'ghe-van-phong-cong-thai-hoc', slugEn: 'ergonomic-office-chair',
      descVi: '<p>Tựa lưng phân vùng thoáng khí, hỗ trợ cột sống chuẩn làm việc 8 giờ.</p>',
      descEn: '<p>Breathable mesh lumbar ergonomic chair built for all-day comfort.</p>',
      price: 5490000, compareAtPrice: 6490000, costPrice: 3600000, tags: ['discount', 'furniture', 'variant'],
      imageKey: 'chair', galleryKeys: ['chair-2'],
    },
    {
      skuPrefix: 'WEAR', uom: 'Chiếc', categorySlugVi: 'dien-tu', categoryNameVi: 'Điện tử & Công nghệ',
      vi: 'Đồng hồ thông minh FitPulse GPS', en: 'FitPulse GPS Smartwatch',
      slugVi: 'dong-ho-thong-minh-fitpulse-gps', slugEn: 'fitpulse-gps-smartwatch',
      descVi: '<p>Theo dõi nhịp tim, SpO2, kháng nước 5ATM và quản lý serial theo từng máy.</p>',
      descEn: '<p>Heart rate, SpO2 tracking, 5ATM water resistance, IMEI tracked.</p>',
      price: 3890000, compareAtPrice: 4490000, costPrice: 2600000, tags: ['imei', 'wearable', 'variant'],
      imageKey: 'smartwatch', galleryKeys: ['smartwatch-2'],
    },
    {
      skuPrefix: 'APRL-TS', uom: 'Chiếc', categorySlugVi: 'thoi-trang', categoryNameVi: 'Thời trang',
      vi: 'Áo thun Cotton hữu cơ tối giản', en: 'Organic Cotton Minimal Tee',
      slugVi: 'ao-thun-cotton-huu-co', slugEn: 'organic-cotton-minimal-tee',
      descVi: '<p>Chất vải cotton 100% thấm hút thoáng mát, form chuẩn hiện đại.</p>',
      descEn: '<p>100% breathable organic cotton everyday t-shirt.</p>',
      price: 320000, compareAtPrice: 390000, costPrice: 175000, tags: ['cotton', 'variant'],
      imageKey: 'tshirt',
    },
    {
      skuPrefix: 'APRL-JK', uom: 'Chiếc', categorySlugVi: 'thoi-trang', categoryNameVi: 'Thời trang',
      vi: 'Áo khoác da cổ điển Heritage', en: 'Classic Heritage Leather Jacket',
      slugVi: 'ao-khoac-da-co-dien', slugEn: 'classic-heritage-leather-jacket',
      descVi: '<p>Thiết kế vượt thời gian, đường may tỉ mỉ, lớp lót lụa mềm mại.</p>',
      descEn: '<p>Timeless silhouette crafted with durable finish and smooth lining.</p>',
      price: 2890000, compareAtPrice: 3490000, costPrice: 1820000, tags: ['outerwear', 'variant'],
      imageKey: 'jacket',
    },
    {
      skuPrefix: 'KEYB', uom: 'Chiếc', categorySlugVi: 'dien-tu', categoryNameVi: 'Điện tử & Công nghệ',
      vi: 'Bàn phím cơ không dây CNC 75%', en: 'Wireless Mechanical Keyboard 75%',
      slugVi: 'ban-phim-co-khong-day-75', slugEn: 'wireless-mechanical-keyboard-75',
      descVi: '<p>Tùy chọn switch Blue, Red, Brown; hot-swap 5-pin và kết nối 3 chế độ.</p>',
      descEn: '<p>Tri-mode hot-swap mechanical keyboard with Blue/Red/Brown switches.</p>',
      price: 2390000, compareAtPrice: 2790000, costPrice: 1550000, tags: ['keyboard', 'variant'],
      imageKey: 'keyboard', galleryKeys: ['keyboard-2'],
    },
    {
      skuPrefix: 'SPRT-SN', uom: 'Đôi', categorySlugVi: 'the-thao-da-ngoai', categoryNameVi: 'Thể thao & Dã ngoại',
      vi: 'Giày chạy bộ đệm khí Velocity', en: 'Velocity Air Running Sneaker',
      slugVi: 'giay-chay-bo-velocity', slugEn: 'velocity-air-running-sneaker',
      descVi: '<p>Đế EVA siêu nhẹ giảm chấn tốt, thân vải lưới thoáng khí nhiều kích cỡ.</p>',
      descEn: '<p>Lightweight cushioned runner engineered for daily distance training.</p>',
      price: 1690000, compareAtPrice: 1990000, costPrice: 980000, tags: ['sports', 'variant'],
      imageKey: 'sneaker', galleryKeys: ['sneaker-2'],
    },
    {
      skuPrefix: 'BAGS-BP', uom: 'Chiếc', categorySlugVi: 'the-thao-da-ngoai', categoryNameVi: 'Thể thao & Dã ngoại',
      vi: 'Balo laptop chống nước Urban 24L', en: 'Urban 24L Waterproof Laptop Backpack',
      slugVi: 'balo-laptop-chong-nuoc-24l', slugEn: 'urban-24l-waterproof-backpack',
      descVi: '<p>Ngăn chống sốc laptop 16 inch, vải trượt nước bền bỉ khi di chuyển.</p>',
      descEn: '<p>Water-repellent commuter pack with padded 16-inch laptop sleeve.</p>',
      price: 990000, compareAtPrice: 1250000, costPrice: 590000, tags: ['travel', 'variant'],
      imageKey: 'backpack', galleryKeys: ['backpack-2'],
    },
    {
      skuPrefix: 'DISP', uom: 'Chiếc', categorySlugVi: 'dien-tu', categoryNameVi: 'Điện tử & Công nghệ',
      vi: 'Màn hình 27" 4K IPS chuẩn màu USB-C', en: '27" 4K IPS USB-C Display',
      slugVi: 'man-hinh-27-4k-ips-usbc', slugEn: '27-4k-ips-usbc-display',
      descVi: '<p>Sắc nét chuẩn đồ họa 99% sRGB, truyền hình ảnh và sạc 90W qua một cáp.</p>',
      descEn: '<p>Color-accurate 4K monitor with single-cable 90W USB-C docking.</p>',
      price: 9290000, compareAtPrice: 10500000, costPrice: 6950000, tags: ['monitor', 'project'],
      imageKey: 'monitor', galleryKeys: ['monitor-2'],
    },
    {
      skuPrefix: 'HOME-DK', uom: 'Bộ', categorySlugVi: 'nha-cua-doi-song', categoryNameVi: 'Nhà cửa & Đời sống',
      vi: 'Bàn làm việc gỗ sồi tự nhiên 140cm', en: 'Solid Oak Studio Desk 140cm',
      slugVi: 'ban-lam-viec-go-soi-140cm', slugEn: 'solid-oak-studio-desk-140cm',
      descVi: '<p>Mặt bàn gỗ xử lý chống ẩm, khung thép sơn tĩnh điện chắc chắn.</p>',
      descEn: '<p>Moisture-sealed oak desktop paired with powder-coated steel frame.</p>',
      price: 4290000, compareAtPrice: 4890000, costPrice: 2850000, tags: ['desk', 'project'],
      imageKey: 'desk', galleryKeys: ['desk-2', 'desk-standing'],
    },
    {
      skuPrefix: 'HOME-LP', uom: 'Chiếc', categorySlugVi: 'nha-cua-doi-song', categoryNameVi: 'Nhà cửa & Đời sống',
      vi: 'Đèn bàn LED chống cận cảm ứng', en: 'Touch LED Desk Lamp',
      slugVi: 'den-ban-led-chong-can', slugEn: 'touch-led-desk-lamp',
      descVi: '<p>3 mức nhiệt độ màu, chỉ số hoàn màu CRI &gt; 95 bảo vệ thị lực.</p>',
      descEn: '<p>Three color temperatures with flicker-free CRI 95+ illumination.</p>',
      price: 690000, compareAtPrice: 850000, costPrice: 390000, tags: ['lighting', 'eco-friendly'],
      imageKey: 'lamp', galleryKeys: ['lamp-2'],
    },
    {
      skuPrefix: 'FOOD-CF', uom: 'Gói', categorySlugVi: 'thuc-pham-do-uong', categoryNameVi: 'Thực phẩm & Đồ uống',
      vi: 'Cà phê hạt Arabica rang mộc 500g', en: 'Single-Origin Arabica Beans 500g',
      slugVi: 'ca-phe-arabica-rang-moc-500g', slugEn: 'single-origin-arabica-beans-500g',
      descVi: '<p>Hương caramel dịu nhẹ, hậu vị ngọt thanh phù hợp pha máy và Pour Over.</p>',
      descEn: '<p>Medium-roast highland Arabica with sweet caramel finish.</p>',
      price: 285000, compareAtPrice: 320000, costPrice: 165000, tags: ['coffee', 'organic'],
      imageKey: 'coffee-beans', galleryKeys: ['coffee-bag', 'coffee-brew'],
    },
    {
      skuPrefix: 'BETY-SK', uom: 'Bộ', categorySlugVi: 'suc-khoe-sac-dep', categoryNameVi: 'Sức khỏe & Sắc đẹp',
      vi: 'Bộ dưỡng da thảo mộc phục hồi 3 bước', en: '3-Step Botanical Skincare Set',
      slugVi: 'bo-duong-da-thao-moc-3-buoc', slugEn: '3-step-botanical-skincare-set',
      descVi: '<p>Chiết xuất thiên nhiên dịu nhẹ, không cồn, cấp ẩm sâu cả ngày.</p>',
      descEn: '<p>Alcohol-free botanical cleanser, toner, and barrier moisturizer.</p>',
      price: 890000, compareAtPrice: 1090000, costPrice: 510000, tags: ['beauty', 'skincare'],
      imageKey: 'skincare', galleryKeys: ['serum'],
    },
    {
      skuPrefix: 'TOYS-ST', uom: 'Hộp', categorySlugVi: 'do-choi-tro-choi', categoryNameVi: 'Đồ chơi & Trò chơi',
      vi: 'Bộ lắp ghép robot STEM sáng tạo', en: 'Creative STEM Robotics Kit',
      slugVi: 'bo-lap-ghep-robot-stem', slugEn: 'creative-stem-robotics-kit',
      descVi: '<p>320 chi tiết an toàn ABS giúp bé phát triển tư duy logic và cơ khí.</p>',
      descEn: '<p>320 child-safe ABS pieces encouraging engineering creativity.</p>',
      price: 650000, compareAtPrice: 790000, costPrice: 380000, tags: ['stem', 'gift'],
      imageKey: 'toy',
    },
    {
      skuPrefix: 'BOOK-NB', uom: 'Bộ', categorySlugVi: 'sach-van-phong-pham', categoryNameVi: 'Sách & Văn phòng phẩm',
      vi: 'Sổ tay bìa da A5 kèm bút ký kim loại', en: 'A5 Leather Journal & Metal Pen',
      slugVi: 'so-tay-bia-da-a5-but-ky', slugEn: 'a5-leather-journal-metal-pen',
      descVi: '<p>Giấy kem 100gsm chống thấm mực, đóng hộp quà tặng sang trọng.</p>',
      descEn: '<p>Fountain-pen friendly 100gsm pages paired with weighted pen.</p>',
      price: 390000, compareAtPrice: 460000, costPrice: 210000, tags: ['stationery', 'gift'],
      imageKey: 'notebook',
    },
    {
      skuPrefix: 'AUTO-CR', uom: 'Bộ', categorySlugVi: 'o-to-xe-may', categoryNameVi: 'Ô tô & Xe máy',
      vi: 'Bộ chăm sóc & Phủ bóng nhanh ô tô', en: 'Quick-Gloss Car Care Kit',
      slugVi: 'bo-cham-soc-o-to-phu-bong', slugEn: 'quick-gloss-car-care-kit',
      descVi: '<p>Làm sạch bụi bẩn, bảo vệ lớp sơn chống bám nước và tia UV.</p>',
      descEn: '<p>Hydrophobic exterior detailer, microfiber towels, and glass cleaner.</p>',
      price: 540000, compareAtPrice: 650000, costPrice: 310000, tags: ['automotive', 'care'],
      imageKey: 'auto',
    },
    {
      skuPrefix: 'PETS-CS', uom: 'Bộ', categorySlugVi: 'do-dung-thu-cung', categoryNameVi: 'Đồ dùng thú cưng',
      vi: 'Bộ bát ăn chống sặc & Đồ chơi thú cưng', en: 'Slow-Feed Bowl & Pet Toy Bundle',
      slugVi: 'bo-bat-an-chong-sac-thu-cung', slugEn: 'slow-feed-bowl-pet-toy-bundle',
      descVi: '<p>Chất liệu inox 304 dễ vệ sinh, an toàn tuyệt đối cho chó mèo.</p>',
      descEn: '<p>Food-grade stainless bowl bundle designed for healthy pacing.</p>',
      price: 340000, compareAtPrice: 420000, costPrice: 185000, tags: ['pet', 'bundle'],
      imageKey: 'pet',
    },
  ],
  suppliers: [
    { code: 'SUP-001', name: 'Công ty TNHH Phân phối Đa ngành Miền Nam', contactName: 'Phạm Hữu Nghĩa', phone: '028 3899 1001', email: 'b2b@miennam.demo.local', taxCode: '0314223001', address: 'KCN Tân Bình, TP.HCM', debtBalance: 24500000, note: 'Nhà cung cấp thiết bị điện tử & phụ kiện.' },
    { code: 'SUP-002', name: 'Xưởng May & Thời trang Quốc Việt', contactName: 'Lê Hoàng Nam', phone: '024 3788 2002', email: 'order@quocviet.demo.local', taxCode: '0108776002', address: 'Gia Lâm, Hà Nội', debtBalance: 8200000, note: 'Cung ứng áo thun, áo khoác, balo OEM.' },
    { code: 'SUP-003', name: 'Tổng kho Nội thất & Đời sống Á Đông', contactName: 'Võ Thị Thanh Tâm', phone: '0236 399 3003', email: 'supply@adong.demo.local', taxCode: '0401998003', address: 'Hải Châu, Đà Nẵng', debtBalance: 0, note: 'Ghế công thái học, bàn gỗ và đèn LED.' },
    { code: 'SUP-004', name: 'Hợp tác xã Đặc sản & Tiêu dùng Xanh', contactName: 'Nguyễn Văn Tùng', phone: '0263 388 4004', email: 'sales@tieudungxanh.demo.local', taxCode: '5801223004', address: 'TP. Đà Lạt, Lâm Đồng', debtBalance: 3600000, note: 'Cà phê hạt, mỹ phẩm thảo mộc và đồ dùng xanh.' },
  ],
  posts: [
    {
      titleVi: 'Chiến lược vận hành đa kênh từ cửa hàng đến kho trung tâm',
      titleEn: 'Omnichannel Fulfillment Strategy Across Multi-Branch Warehouses',
      slugVi: 'chien-luoc-van-hanh-da-kenh-da-kho', slugEn: 'omnichannel-fulfillment-multi-warehouse',
      excerptVi: 'Cách đồng bộ tồn kho thời gian thực giữa HCM, Hà Nội và Đà Nẵng giúp giảm 35% hủy đơn.',
      excerptEn: 'Real-time stock sync across three branches cuts order cancellations by 35%.',
      bodyVi: '<p>Quản lý tập trung tồn kho đa chi nhánh giúp điều phối đơn hàng gần khách nhất, tối ưu chi phí vận chuyển và nâng cao trải nghiệm.</p>',
      bodyEn: '<p>Centralized multi-branch inventory routing lowers shipping costs and improves SLA speed.</p>',
      category: 'Nghiên cứu điển hình', tags: ['logistics', 'case-study'],
      imageKey: 'post-warehouse',
    },
    {
      titleVi: 'Ứng dụng AI dự báo nhu cầu nhập hàng và tối ưu tồn kho an toàn',
      titleEn: 'Using AI Demand Forecasting to Optimize Safety Stock',
      slugVi: 'ung-dung-ai-du-bao-ton-kho-an-toan', slugEn: 'ai-demand-forecasting-safety-stock',
      excerptVi: 'Phân tích lịch sử bán hàng 30–90 ngày để tự động gợi ý kế hoạch đặt PO.',
      excerptEn: 'Analyze 30–90 day sales velocity to automate purchase order replenishment.',
      bodyVi: '<p>Dự báo chính xác giúp giảm đọng vốn trên mã bán chậm và tránh đứt hàng ở nhóm sản phẩm chủ lực.</p>',
      bodyEn: '<p>Smart demand planning reduces dead stock while keeping bestsellers available.</p>',
      category: 'Xu hướng AI', tags: ['ai', 'inventory'],
      imageKey: 'post-ai', galleryKeys: ['post-report'],
    },
    {
      titleVi: 'Hướng dẫn thiết lập biến thể sản phẩm, mã màu và giá bậc thang',
      titleEn: 'Guide to Product Variants, Color Swatches, and Tiered Pricing',
      slugVi: 'huong-dan-thiet-lap-bien-the-va-gia-bac-thang', slugEn: 'guide-product-variants-tiered-pricing',
      excerptVi: 'Quy chuẩn SKU, mã vạch EAN-13 và bảng giá bán lẻ/sỉ/đại lý trên cùng một sản phẩm.',
      excerptEn: 'Standardize SKUs, EAN-13 barcodes, and retail/wholesale/agency pricing tiers.',
      bodyVi: '<p>Cấu trúc thuộc tính và tùy chọn tái sử dụng giúp thêm hàng trăm biến thể nhanh chóng mà không rời rạc dữ liệu.</p>',
      bodyEn: '<p>Reusable option templates let merchandisers scale variant catalogs cleanly.</p>',
      category: 'Hướng dẫn', tags: ['variants', 'tutorial'],
      imageKey: 'post-guide',
    },
    {
      titleVi: 'Đánh giá nhanh tai nghe chống ồn không dây và đồng hồ GPS thế hệ mới',
      titleEn: 'Hands-On Review: Next-Gen ANC Headphones & GPS Smartwatch',
      slugVi: 'danh-gia-tai-nghe-anc-va-dong-ho-gps', slugEn: 'review-anc-headphones-gps-smartwatch',
      excerptVi: 'Trải nghiệm pin, chất âm và độ chính xác theo dõi vận động thực tế trong 14 ngày.',
      excerptEn: '14-day battery, soundstage, and workout tracking benchmark.',
      bodyVi: '<p>Cả hai thiết bị đều tối ưu trọng lượng, hỗ trợ sạc nhanh và tương thích quản lý bảo hành điện tử.</p>',
      bodyEn: '<p>Lightweight comfort paired with fast charging and serial-backed warranty tracking.</p>',
      category: 'Đánh giá sản phẩm', tags: ['gadgets', 'review'],
      imageKey: 'headphones-2', galleryKeys: ['smartwatch'],
    },
    {
      titleVi: 'Top phụ kiện góc làm việc tối giản đáng đầu tư năm 2026',
      titleEn: 'Top Minimal Desk Setup Gadgets Worth Investing In',
      slugVi: 'top-phu-kien-goc-lam-viec-toi-gian-2026', slugEn: 'top-minimal-desk-setup-gadgets-2026',
      excerptVi: 'Kết hợp màn hình 4K USB-C, bàn phím cơ 75% và đèn LED CRI 95+ cho năng suất tối đa.',
      excerptEn: 'Pair a 4K USB-C display, 75% keyboard, and CRI 95+ lamp for focus.',
      bodyVi: '<p>Góc làm việc gọn gàng giúp giảm xao nhãng và duy trì năng lượng bền vững suốt cả ngày.</p>',
      bodyEn: '<p>Clutter-free ergonomics improve deep focus throughout long workdays.</p>',
      category: 'Đồ chơi công nghệ', tags: ['workspace', 'gadgets'],
      imageKey: 'desk-2', galleryKeys: ['monitor-2', 'keyboard'],
    },
    {
      titleVi: 'Bản tin vận hành: Cập nhật quy trình giao hàng nội bộ cho đơn dự án',
      titleEn: 'Operations Update: Scheduled In-House Dispatch for Project Orders',
      slugVi: 'cap-nhat-quy-trinh-giao-hang-du-an', slugEn: 'operations-update-project-dispatch',
      excerptVi: 'Gom điểm giao theo tuyến, phân công tài xế & kỹ thuật lắp đặt và nghiệm thu hình ảnh.',
      excerptEn: 'Batch stops by route, assign installers, and capture proof-of-delivery logs.',
      bodyVi: '<p>Mỗi chuyến xe hiển thị rõ thứ tự điểm dừng, khung giờ và nhật ký trạng thái thời gian thực.</p>',
      bodyEn: '<p>Every delivery trip tracks stop order, time slots, and real-time handoff logs.</p>',
      category: 'Tin tức chung', tags: ['dispatch', 'news'],
      imageKey: 'post-warehouse',
    },
  ],
  inquirySubject: 'Yêu cầu báo giá dự án trang bị đa hạng mục cho văn phòng 120 nhân sự',
  inquiryMessage: 'Đơn vị cần tư vấn gói cung cấp thiết bị điện tử, nội thất và lịch giao lắp theo từng giai đoạn.',
};
