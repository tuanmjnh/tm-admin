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

export const SHOWCASE_STATIC_PAGES = (brandName: string, _hotline: string, _address: string, _legalName: string) => [
  {
    title: { vi: `Giới thiệu về ${brandName}`, en: `About ${brandName}` },
    slug: { vi: 'gioi-thieu', en: 'about-us' },
    body: {
      vi: '<p><strong>Cập nhật:</strong> 2026-12-28 · <strong>Phiên bản:</strong> 2.0 · <strong>Đơn vị vận hành:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. Về {{BRAND_NAME}}</h2>'
        + '<p><strong>{{BRAND_NAME}}</strong> (thuộc <strong>{{COMPANY_NAME}}</strong>) là nền tảng thương mại đa kênh tích hợp quản trị đơn hàng, báo giá dự án B2B, kho vận đa chi nhánh, tài chính và hệ thống nội dung (CMS) song ngữ Việt – Anh. Chúng tôi đồng hành cùng cả khách hàng cá nhân lẫn doanh nghiệp, đại lý và nhà thầu trong toàn bộ vòng đời mua sắm – vận hành – hậu mãi.</p>'
        + '<h2>2. Tầm nhìn, Sứ mệnh &amp; Giá trị cốt lõi</h2>'
        + '<ul>'
        + '<li><strong>Tầm nhìn:</strong> Trở thành đối tác cung ứng và thương mại đa ngành đáng tin cậy với quy trình minh bạch, số hóa đồng bộ từ kho hàng đến tay người dùng.</li>'
        + '<li><strong>Sứ mệnh:</strong> Giúp khách hàng cá nhân mua sắm dễ dàng, chính hãng và giúp doanh nghiệp tối ưu thời gian báo giá, đặt hàng sỉ, xuất hóa đơn VAT điện tử và theo dõi giao nhận.</li>'
        + '<li><strong>Giá trị cốt lõi:</strong> <em>Minh bạch thông tin</em> · <em>Sản phẩm chính hãng</em> · <em>Vận hành tốc độ</em> · <em>Đồng hành dài hạn</em>.</li>'
        + '</ul>'
        + '<h2>3. Lĩnh vực hoạt động &amp; Năng lực cung ứng</h2>'
        + '<ul>'
        + '<li><strong>Phân phối đa ngành hàng:</strong> Điện tử &amp; công nghệ, nội thất văn phòng, gia dụng &amp; nhà bếp, thời trang, thể thao &amp; dã ngoại, sức khỏe &amp; sắc đẹp, văn phòng phẩm và thiết bị chuyên dụng.</li>'
        + '<li><strong>Bán lẻ &amp; B2B dự án:</strong> Hỗ trợ chính sách giá linh hoạt cho khách lẻ, khách sỉ, đại lý và gói thầu dự án kèm báo giá chuẩn hóa và hợp đồng minh bạch.</li>'
        + '<li><strong>Quản trị kho &amp; vận đơn đa kênh:</strong> Theo dõi tồn kho thời gian thực theo từng chi nhánh và biến thể SKU/mã vạch, hỗ trợ giao hàng từng phần và lắp đặt tận nơi.</li>'
        + '<li><strong>Cổng khách hàng &amp; Nhà cung cấp trực tuyến:</strong> Tra cứu đơn hàng, báo giá, hóa đơn VAT, lịch sử giao nhận, bảo hành và công nợ trực tiếp trên hệ thống.</li>'
        + '</ul>'
        + '<h2>4. Quy trình phục vụ chuẩn hóa</h2>'
        + '<ol>'
        + '<li><strong>Tư vấn &amp; Báo giá:</strong> Tiếp nhận nhu cầu lẻ hoặc B2B, gửi báo giá chi tiết kèm thời hạn hiệu lực và thuế VAT rõ ràng.</li>'
        + '<li><strong>Xác nhận &amp; Thanh toán:</strong> Khóa tồn kho, xác nhận thông tin xuất hóa đơn VAT điện tử và phương thức thanh toán phù hợp.</li>'
        + '<li><strong>Điều phối Giao nhận &amp; Lắp đặt:</strong> Giao nhanh qua đối tác vận chuyển toàn quốc hoặc đội xe nội bộ hỗ trợ lắp đặt, nghiệm thu tận nơi.</li>'
        + '<li><strong>Hậu mãi &amp; Bảo hành:</strong> Hỗ trợ đổi mới lỗi nhà sản xuất trong 15 ngày, bảo hành minh bạch qua mã sản phẩm/IMEI và chăm sóc định kỳ.</li>'
        + '</ol>'
        + '<h2>5. Hệ thống chi nhánh &amp; Mạng lưới phục vụ</h2>'
        + '<ul>'
        + '<li><strong>Trụ sở chính:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Khu vực hoạt động:</strong> Hệ thống showroom và kho trung chuyển tại TP. Hồ Chí Minh, Hà Nội và Đà Nẵng, phục vụ giao hàng toàn quốc.</li>'
        + '<li><strong>Giờ làm việc:</strong> Thứ 2 – Thứ 7 (08:00 – 18:00), nghỉ Chủ nhật và ngày lễ theo quy định.</li>'
        + '</ul>'
        + '<h2>6. Cam kết chất lượng &amp; Tuân thủ</h2>'
        + '<p>Chúng tôi cam kết cung cấp hàng hóa đúng nguồn gốc xuất xứ, chứng từ kế toán đầy đủ và bảo vệ dữ liệu cá nhân theo <strong>Nghị định 13/2023/NĐ-CP</strong>. Tham khảo thêm các trang chính sách của chúng tôi: <a href="/chinh-sach-bao-hanh">Chính sách bảo hành &amp; Đổi trả</a>, <a href="/chinh-sach-van-chuyen">Chính sách vận chuyển &amp; Lắp đặt</a>, <a href="/privacy">Chính sách bảo mật</a> và <a href="/terms">Điều khoản sử dụng</a>.</p>'
        + '<h2>7. Thông tin pháp nhân &amp; Liên hệ</h2>'
        + '<ul>'
        + '<li><strong>Thương hiệu:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Đơn vị pháp nhân:</strong> {{COMPANY_NAME}} (MST: {{TAX_CODE}})</li>'
        + '<li><strong>Địa chỉ:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
      en: '<p><strong>Updated:</strong> 2026-12-28 · <strong>Version:</strong> 2.0 · <strong>Legal Entity:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. About {{BRAND_NAME}}</h2>'
        + '<p><strong>{{BRAND_NAME}}</strong> (operated by <strong>{{COMPANY_NAME}}</strong>) is an omnichannel commerce platform uniting order management, B2B project quotations, multi-branch inventory, finance, and a bilingual Vietnamese–English CMS. We support both retail shoppers and enterprise, reseller, and contractor partners throughout the entire purchasing, fulfillment, and after-sales lifecycle.</p>'
        + '<h2>2. Vision, Mission &amp; Core Values</h2>'
        + '<ul>'
        + '<li><strong>Vision:</strong> To become a trusted multi-category supply and commerce partner powered by transparent, digitally synchronized warehouse-to-door operations.</li>'
        + '<li><strong>Mission:</strong> To make retail shopping effortless and authentic while helping businesses streamline quotations, wholesale orders, e-VAT invoicing, and fulfillment tracking.</li>'
        + '<li><strong>Core Values:</strong> <em>Transparency</em> · <em>Authentic Products</em> · <em>Operational Speed</em> · <em>Long-Term Partnership</em>.</li>'
        + '</ul>'
        + '<h2>3. Capabilities &amp; Offerings</h2>'
        + '<ul>'
        + '<li><strong>Multi-category catalog:</strong> Electronics &amp; tech, office furniture, home &amp; kitchen, fashion, sports &amp; outdoors, beauty &amp; health, stationery, and specialized equipment.</li>'
        + '<li><strong>Retail &amp; B2B projects:</strong> Tiered pricing for retail, wholesale, reseller, and tender project accounts with standardized quotations and clear contracts.</li>'
        + '<li><strong>Multi-warehouse fulfillment:</strong> Real-time stock tracking by branch and SKU/barcode variant, supporting partial shipments and on-site installation.</li>'
        + '<li><strong>Customer &amp; Supplier Portals:</strong> Self-service access to orders, quotes, VAT invoices, shipping status, warranty records, and account balances.</li>'
        + '</ul>'
        + '<h2>4. Standardized Service Workflow</h2>'
        + '<ol>'
        + '<li><strong>Consultation &amp; Quotation:</strong> Collect retail or B2B specifications and issue itemized quotes with validity windows and VAT details.</li>'
        + '<li><strong>Confirmation &amp; Billing:</strong> Reserve stock, confirm electronic VAT invoice information, and select the agreed payment method.</li>'
        + '<li><strong>Dispatch &amp; Installation:</strong> Ship nationwide via courier partners or deploy in-house fleets for on-site installation and handover.</li>'
        + '<li><strong>After-Sales &amp; Warranty:</strong> Provide 15-day defect replacement, transparent product/IMEI warranty tracking, and ongoing support.</li>'
        + '</ol>'
        + '<h2>5. Branch Network &amp; Coverage</h2>'
        + '<ul>'
        + '<li><strong>Headquarters:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Coverage:</strong> Showrooms and fulfillment hubs in Ho Chi Minh City, Hanoi, and Da Nang with nationwide delivery.</li>'
        + '<li><strong>Business Hours:</strong> Monday – Saturday (08:00 – 18:00), closed Sundays and public holidays.</li>'
        + '</ul>'
        + '<h2>6. Quality &amp; Compliance Commitments</h2>'
        + '<p>We guarantee authentic product provenance, compliant accounting records, and personal data protection aligned with <strong>Vietnam Decree 13/2023/ND-CP</strong>. Explore our policies: <a href="/chinh-sach-bao-hanh">Warranty &amp; Returns</a>, <a href="/chinh-sach-van-chuyen">Shipping &amp; Installation</a>, <a href="/privacy">Privacy Policy</a>, and <a href="/terms">Terms of Service</a>.</p>'
        + '<h2>7. Corporate &amp; Contact Information</h2>'
        + '<ul>'
        + '<li><strong>Brand:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Legal Entity:</strong> {{COMPANY_NAME}} (Tax ID: {{TAX_CODE}})</li>'
        + '<li><strong>Address:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
    },
    seoTitle: { vi: `Giới thiệu — ${brandName}`, en: `About Us — ${brandName}` },
    seoDescription: { vi: `Hồ sơ năng lực, quy trình phục vụ, hệ thống chi nhánh và thông tin pháp nhân của ${brandName}.`, en: `Company profile, service workflow, branch network, and legal details for ${brandName}.` },
    seoKeywords: ['gioi-thieu', 'about-us', 'thuong-mai-da-kenh', 'b2b'],
    template: 'standard',
  },
  {
    title: { vi: 'Chính sách bảo hành & Đổi trả', en: 'Warranty & Returns Policy' },
    slug: { vi: 'chinh-sach-bao-hanh', en: 'warranty-and-returns' },
    body: {
      vi: '<p><strong>Ngày hiệu lực:</strong> 2026-12-28 · <strong>Phiên bản:</strong> 2.0 · <strong>Đơn vị áp dụng:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. Phạm vi &amp; Nguyên tắc áp dụng</h2>'
        + '<p>Chính sách này áp dụng cho toàn bộ sản phẩm được phân phối bởi <strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) qua cửa hàng, website bán hàng, đơn hàng sỉ và hợp đồng dự án B2B (trừ trường hợp hợp đồng ký riêng có quy định cụ thể hơn).</p>'
        + '<h2>2. Bảng tóm tắt chính sách đổi mới &amp; trả hàng</h2>'
        + '<table><thead><tr><th>Trường hợp</th><th>Thời hạn</th><th>Phí xử lý / Vận chuyển</th></tr></thead><tbody>'
        + '<tr><td>Lỗi kỹ thuật từ nhà sản xuất</td><td>Đổi mới trong <strong>15 ngày</strong> kể từ ngày nhận hàng</td><td>Miễn phí 100% (bao gồm vận chuyển 2 chiều)</td></tr>'
        + '<tr><td>Giao nhầm mẫu mã, thiếu phụ kiện, hư hại khi vận chuyển</td><td>Thông báo trong <strong>48 giờ</strong> kèm ảnh/video đồng kiểm</td><td>Miễn phí đổi bổ sung hoặc gửi lại ngay</td></tr>'
        + '<tr><td>Đổi theo nhu cầu (đổi màu, kích cỡ, model)</td><td>Trong <strong>7 ngày</strong> (chưa sử dụng, nguyên seal/tem hộp)</td><td>Khách hàng thanh toán phí vận chuyển và chênh lệch giá (nếu có)</td></tr>'
        + '<tr><td>Hàng đặt riêng, gia công hoặc dự án B2B</td><td>Theo biên bản nghiệm thu và hợp đồng dự án</td><td>Theo thỏa thuận tại hợp đồng</td></tr>'
        + '</tbody></table>'
        + '<h2>3. Thời hạn &amp; Hình thức bảo hành</h2>'
        + '<ul>'
        + '<li><strong>Thiết bị điện tử &amp; công nghệ:</strong> Bảo hành chính hãng 12–24 tháng theo số Serial / IMEI và phiếu/hóa đơn điện tử.</li>'
        + '<li><strong>Nội thất văn phòng &amp; gia dụng:</strong> Bảo hành kết cấu và linh kiện từ 12–36 tháng theo từng dòng sản phẩm (hiển thị rõ trên trang sản phẩm và báo giá).</li>'
        + '<li><strong>Phụ kiện &amp; vật tư tiêu hao:</strong> Bảo hành 3–12 tháng đối với lỗi kỹ thuật sản xuất.</li>'
        + '<li><strong>Hình thức bảo hành:</strong> Tiếp nhận tại hệ thống chi nhánh, gửi trung tâm bảo hành ủy quyền của hãng, hoặc hỗ trợ kỹ thuật tận nơi cho đơn dự án đủ điều kiện.</li>'
        + '</ul>'
        + '<h2>4. Điều kiện tiếp nhận đổi trả &amp; bảo hành</h2>'
        + '<ul>'
        + '<li>Sản phẩm còn trong thời hạn đổi trả hoặc bảo hành theo hóa đơn, mã đơn hàng, số điện thoại mua hàng hoặc mã IMEI/Serial.</li>'
        + '<li>Còn nguyên tem bảo hành, tem niêm phong (đối với đổi trả) và đầy đủ hộp, phụ kiện đi kèm khi yêu cầu đổi mới.</li>'
        + '<li>Đối với khách hàng doanh nghiệp đã xuất hóa đơn VAT, cần cung cấp biên bản xác nhận trả hàng/điều chỉnh hóa đơn theo hướng dẫn của bộ phận kế toán.</li>'
        + '</ul>'
        + '<h2>5. Trường hợp từ chối bảo hành miễn phí</h2>'
        + '<ul>'
        + '<li>Hư hỏng do rơi vỡ, va đập, móp méo, cháy nổ, thiên tai, sét đánh hoặc vào nước/chất lỏng.</li>'
        + '<li>Sử dụng sai điện áp, lắp đặt sai hướng dẫn kỹ thuật hoặc dùng linh kiện không tương thích.</li>'
        + '<li>Tự ý tháo mở, sửa chữa, thay đổi phần cứng/phần mềm tại đơn vị không được ủy quyền.</li>'
        + '<li>Rách/mất tem bảo hành, mờ hoặc không đối chiếu được số Serial/IMEI.</li>'
        + '<li>Hao mòn tự nhiên trong quá trình sử dụng (pin chai theo chu kỳ, trầy xước ngoại quan, đệm/vải xuống màu).</li>'
        + '</ul>'
        + '<p><em>Lưu ý:</em> Đối với trường hợp ngoài phạm vi bảo hành miễn phí, chúng tôi vẫn hỗ trợ tiếp nhận sửa chữa dịch vụ có báo giá trước để khách hàng quyết định.</p>'
        + '<h2>6. Quy trình 5 bước yêu cầu bảo hành / đổi trả</h2>'
        + '<ol>'
        + '<li><strong>Liên hệ tiếp nhận:</strong> Gửi yêu cầu qua hotline <strong>{{CONTACT_PHONE}}</strong>, email <strong>{{CONTACT_EMAIL}}</strong> hoặc mang trực tiếp đến chi nhánh gần nhất.</li>'
        + '<li><strong>Xác minh thông tin:</strong> Cung cấp mã đơn hàng, số điện thoại hoặc IMEI/Serial kèm mô tả lỗi (ảnh/video nếu gửi từ xa).</li>'
        + '<li><strong>Bàn giao sản phẩm:</strong> Đóng gói an toàn khi gửi chuyển phát hoặc bàn giao trực tiếp tại quầy kỹ thuật; nhận phiếu/mã tiếp nhận bảo hành.</li>'
        + '<li><strong>Kiểm tra &amp; Xử lý:</strong> Kỹ thuật viên thẩm định lỗi, thực hiện đổi mới, sửa chữa hoặc chuyển hãng bảo hành ủy quyền.</li>'
        + '<li><strong>Hoàn trả / Hoàn tiền:</strong> Bàn giao sản phẩm đã xử lý xong hoặc thực hiện hoàn tiền theo thỏa thuận.</li>'
        + '</ol>'
        + '<h2>7. Thời gian xử lý &amp; Chính sách hoàn tiền</h2>'
        + '<ul>'
        + '<li><strong>Sản phẩm có sẵn đổi mới:</strong> Xử lý trong vòng <strong>1–3 ngày làm việc</strong> sau khi xác nhận lỗi.</li>'
        + '<li><strong>Bảo hành sửa chữa / gửi hãng:</strong> Dự kiến <strong>7–21 ngày làm việc</strong> (không tính ngày lễ/cuối tuần); bộ phận CSKH sẽ chủ động cập nhật tiến độ.</li>'
        + '<li><strong>Hoàn tiền:</strong> Thực hiện qua chuyển khoản ngân hàng hoặc hoàn về phương thức thanh toán ban đầu trong vòng <strong>3–7 ngày làm việc</strong> sau khi hoàn tất thu hồi hàng và chứng từ.</li>'
        + '</ul>'
        + '<h2>8. Bảo mật dữ liệu cá nhân khi gửi bảo hành</h2>'
        + '<p>Đối với thiết bị có lưu trữ dữ liệu (điện thoại, máy tính bảng, thiết bị nhớ…), quý khách vui lòng sao lưu và đăng xuất tài khoản cá nhân trước khi bàn giao. Xem thêm <a href="/privacy">Chính sách bảo mật thông tin</a>.</p>'
        + '<h2>9. Liên hệ Trung tâm Bảo hành &amp; CSKH</h2>'
        + '<ul>'
        + '<li><strong>Thương hiệu:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Đơn vị pháp nhân:</strong> {{COMPANY_NAME}} (MST: {{TAX_CODE}})</li>'
        + '<li><strong>Địa chỉ tiếp nhận:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
      en: '<p><strong>Effective Date:</strong> 2026-12-28 · <strong>Version:</strong> 2.0 · <strong>Legal Entity:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. Scope &amp; Principles</h2>'
        + '<p>This policy covers all products sold by <strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) across retail stores, the online storefront, wholesale orders, and B2B project contracts (unless superseded by specific signed contract terms).</p>'
        + '<h2>2. Exchange &amp; Return Summary</h2>'
        + '<table><thead><tr><th>Scenario</th><th>Window</th><th>Handling &amp; Shipping Fee</th></tr></thead><tbody>'
        + '<tr><td>Manufacturer defect</td><td>Replacement within <strong>15 days</strong> of receipt</td><td>100% free (including two-way shipping)</td></tr>'
        + '<tr><td>Wrong item, missing parts, or transit damage</td><td>Report within <strong>48 hours</strong> with inspection photos/video</td><td>Free replacement or immediate reshipment</td></tr>'
        + '<tr><td>Change of preference (color, size, model)</td><td>Within <strong>7 days</strong> (unused, intact seal &amp; packaging)</td><td>Customer covers shipping and any price difference</td></tr>'
        + '<tr><td>Custom-built or B2B project orders</td><td>Per handover acceptance record and contract</td><td>Governed by signed agreement</td></tr>'
        + '</tbody></table>'
        + '<h2>3. Warranty Duration &amp; Coverage Types</h2>'
        + '<ul>'
        + '<li><strong>Electronics &amp; tech:</strong> 12–24 months official warranty tracked by Serial / IMEI and electronic invoice.</li>'
        + '<li><strong>Office furniture &amp; home appliances:</strong> 12–36 months structural/component warranty depending on product line (stated on product pages and quotes).</li>'
        + '<li><strong>Accessories &amp; consumables:</strong> 3–12 months for manufacturing defects.</li>'
        + '<li><strong>Service modes:</strong> Branch drop-off, authorized manufacturer service centers, or on-site technical support for eligible B2B project orders.</li>'
        + '</ul>'
        + '<h2>4. Eligibility Requirements</h2>'
        + '<ul>'
        + '<li>Within the valid return/warranty period verifiable by invoice, order code, buyer phone number, or Serial/IMEI.</li>'
        + '<li>Intact warranty seals and complete original box/accessories for replacement requests.</li>'
        + '<li>For B2B orders with issued VAT invoices, an adjustment/return protocol is required per accounting guidelines.</li>'
        + '</ul>'
        + '<h2>5. Exclusions from Free Warranty</h2>'
        + '<ul>'
        + '<li>Physical damage from drops, impacts, fire, lightning, natural disasters, or liquid ingress.</li>'
        + '<li>Incorrect voltage, improper installation, or incompatible third-party parts.</li>'
        + '<li>Unauthorized disassembly, repair, or hardware/firmware modification.</li>'
        + '<li>Missing, torn, or illegible warranty seals or Serial/IMEI numbers.</li>'
        + '<li>Normal wear and tear (battery aging, cosmetic scratches, upholstery fading).</li>'
        + '</ul>'
        + '<p><em>Note:</em> Out-of-warranty items remain eligible for paid repair service with a written quote approved before work begins.</p>'
        + '<h2>6. 5-Step Warranty / Return Process</h2>'
        + '<ol>'
        + '<li><strong>Submit a request:</strong> Call <strong>{{CONTACT_PHONE}}</strong>, email <strong>{{CONTACT_EMAIL}}</strong>, or visit the nearest branch.</li>'
        + '<li><strong>Verify eligibility:</strong> Provide order code, phone number, or Serial/IMEI along with issue details (photos/video for remote claims).</li>'
        + '<li><strong>Hand over item:</strong> Ship safely packed or drop off in person to receive a warranty tracking slip.</li>'
        + '<li><strong>Inspection &amp; resolution:</strong> Technicians diagnose the issue and process replacement, repair, or manufacturer escalation.</li>'
        + '<li><strong>Return or refund:</strong> Collect the serviced item or receive the approved refund.</li>'
        + '</ol>'
        + '<h2>7. Turnaround Time &amp; Refunds</h2>'
        + '<ul>'
        + '<li><strong>In-stock replacement:</strong> Completed within <strong>1–3 business days</strong> after defect verification.</li>'
        + '<li><strong>Repair / manufacturer claim:</strong> Estimated <strong>7–21 business days</strong> (excluding weekends/holidays) with proactive status updates.</li>'
        + '<li><strong>Refunds:</strong> Issued via bank transfer or original payment method within <strong>3–7 business days</strong> after returned goods and documents are confirmed.</li>'
        + '</ul>'
        + '<h2>8. Data Safety Before Service</h2>'
        + '<p>For storage-capable devices (phones, tablets, drives), please back up data and sign out of personal accounts before submission. See our <a href="/privacy">Privacy Policy</a>.</p>'
        + '<h2>9. Warranty &amp; Support Contact</h2>'
        + '<ul>'
        + '<li><strong>Brand:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Legal Entity:</strong> {{COMPANY_NAME}} (Tax ID: {{TAX_CODE}})</li>'
        + '<li><strong>Service Address:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
    },
    seoTitle: { vi: `Chính sách bảo hành & Đổi trả — ${brandName}`, en: `Warranty & Returns Policy — ${brandName}` },
    seoDescription: { vi: 'Quy định đổi mới 15 ngày, thời hạn bảo hành theo IMEI/Serial, điều kiện và quy trình hoàn tiền.', en: '15-day defect replacement, IMEI/Serial warranty terms, eligibility, and refund procedure.' },
    seoKeywords: ['bao-hanh', 'doi-tra', 'hoan-tien', 'imei'],
    template: 'policy',
  },
  {
    title: { vi: 'Liên hệ & Hệ thống chi nhánh', en: 'Contact & Branch Network' },
    slug: { vi: 'lien-he', en: 'contact' },
    body: {
      vi: '<p><strong>Cập nhật:</strong> 2026-12-28 · Đội ngũ <strong>{{BRAND_NAME}}</strong> luôn sẵn sàng hỗ trợ khách hàng cá nhân, đối tác B2B và nhà cung cấp.</p>'
        + '<h2>1. Thông tin pháp nhân &amp; Trụ sở chính</h2>'
        + '<ul>'
        + '<li><strong>Thương hiệu:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Đơn vị pháp nhân:</strong> {{COMPANY_NAME}}</li>'
        + '<li><strong>Mã số thuế:</strong> {{TAX_CODE}}</li>'
        + '<li><strong>Địa chỉ trụ sở:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Hotline hỗ trợ:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Email chung:</strong> {{CONTACT_EMAIL}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>'
        + '<h2>2. Kênh liên hệ theo nhu cầu</h2>'
        + '<table><thead><tr><th>Bộ phận / Nhu cầu</th><th>Kênh ưu tiên</th><th>Cam kết phản hồi</th></tr></thead><tbody>'
        + '<tr><td>Tư vấn sản phẩm &amp; đặt hàng lẻ</td><td>Hotline <strong>{{CONTACT_PHONE}}</strong> hoặc biểu mẫu liên hệ trực tuyến</td><td>Trong 1–2 giờ làm việc</td></tr>'
        + '<tr><td>Kinh doanh B2B, đại lý &amp; báo giá dự án</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (kèm danh mục &amp; số lượng)</td><td>Báo giá trong 24 giờ làm việc</td></tr>'
        + '<tr><td>Kế toán &amp; hóa đơn VAT điện tử</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (ghi rõ mã đơn hàng &amp; MST)</td><td>Xuất/điều chỉnh trong 24 giờ làm việc</td></tr>'
        + '<tr><td>Bảo hành, đổi trả &amp; khiếu nại giao vận</td><td>Hotline <strong>{{CONTACT_PHONE}}</strong> / email kèm ảnh &amp; mã vận đơn</td><td>Tiếp nhận trong 4 giờ làm việc</td></tr>'
        + '<tr><td>Hợp tác cung ứng &amp; nhà cung cấp</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (tiêu đề: Hồ sơ nhà cung cấp)</td><td>Trong 2–3 ngày làm việc</td></tr>'
        + '</tbody></table>'
        + '<h2>3. Giờ làm việc</h2>'
        + '<ul>'
        + '<li><strong>Thứ 2 – Thứ 7:</strong> 08:00 – 18:00 (trực điện thoại &amp; tiếp nhận tại showroom).</li>'
        + '<li><strong>Chủ nhật &amp; Ngày lễ:</strong> Tạm nghỉ quầy trực tiếp; các yêu cầu gửi qua email hoặc cổng trực tuyến sẽ được ưu tiên xử lý ngay đầu ngày làm việc kế tiếp.</li>'
        + '</ul>'
        + '<h2>4. Mạng lưới chi nhánh &amp; Kho vận</h2>'
        + '<ul>'
        + '<li><strong>Trụ sở chính &amp; Trung tâm điều vận:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Phủ sóng 3 miền:</strong> Hệ thống văn phòng, showroom và kho trung chuyển tại <strong>TP. Hồ Chí Minh</strong>, <strong>Hà Nội</strong> và <strong>Đà Nẵng</strong> giúp tối ưu thời gian giao hàng và hỗ trợ lắp đặt toàn quốc.</li>'
        + '<li>Quý khách vui lòng đặt lịch trước qua hotline <strong>{{CONTACT_PHONE}}</strong> khi cần đến xem mẫu số lượng lớn hoặc nhận hàng trực tiếp tại kho.</li>'
        + '</ul>'
        + '<h2>5. Thông tin nên chuẩn bị để được hỗ trợ nhanh hơn</h2>'
        + '<ul>'
        + '<li><strong>Đơn hàng / Giao vận:</strong> Mã đơn hàng, số điện thoại đặt hàng hoặc mã vận đơn.</li>'
        + '<li><strong>Xuất hóa đơn VAT:</strong> Tên đơn vị, mã số thuế, địa chỉ đăng ký kinh doanh và email nhận hóa đơn điện tử.</li>'
        + '<li><strong>Bảo hành / Khiếu nại:</strong> Số Serial/IMEI, mô tả tình trạng và hình ảnh/video rõ nét khi mở kiện.</li>'
        + '</ul>'
        + '<h2>6. Liên kết hữu ích</h2>'
        + '<ul>'
        + '<li><a href="/cau-hoi-thuong-gap">Câu hỏi thường gặp (FAQ)</a></li>'
        + '<li><a href="/chinh-sach-van-chuyen">Chính sách vận chuyển &amp; Lắp đặt</a></li>'
        + '<li><a href="/chinh-sach-bao-hanh">Chính sách bảo hành &amp; Đổi trả</a></li>'
        + '<li><a href="/privacy">Chính sách bảo mật thông tin</a> · <a href="/terms">Điều khoản sử dụng</a></li>'
        + '</ul>',
      en: '<p><strong>Updated:</strong> 2026-12-28 · The <strong>{{BRAND_NAME}}</strong> team is ready to support retail customers, B2B partners, and suppliers.</p>'
        + '<h2>1. Legal Entity &amp; Headquarters</h2>'
        + '<ul>'
        + '<li><strong>Brand:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Legal Entity:</strong> {{COMPANY_NAME}}</li>'
        + '<li><strong>Tax ID:</strong> {{TAX_CODE}}</li>'
        + '<li><strong>Headquarters:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Support Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>General Email:</strong> {{CONTACT_EMAIL}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>'
        + '<h2>2. Contact Channels by Inquiry Type</h2>'
        + '<table><thead><tr><th>Department / Topic</th><th>Preferred Channel</th><th>Response Target</th></tr></thead><tbody>'
        + '<tr><td>Product advice &amp; retail orders</td><td>Hotline <strong>{{CONTACT_PHONE}}</strong> or online contact form</td><td>Within 1–2 business hours</td></tr>'
        + '<tr><td>B2B sales, resellers &amp; project quotes</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (with SKU list &amp; quantities)</td><td>Quote within 24 business hours</td></tr>'
        + '<tr><td>Accounting &amp; electronic VAT invoices</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (include order ID &amp; tax ID)</td><td>Issued/adjusted within 24 business hours</td></tr>'
        + '<tr><td>Warranty, returns &amp; shipping claims</td><td>Hotline <strong>{{CONTACT_PHONE}}</strong> / email with photos &amp; tracking ID</td><td>Acknowledged within 4 business hours</td></tr>'
        + '<tr><td>Supplier onboarding &amp; partnerships</td><td>Email <strong>{{CONTACT_EMAIL}}</strong> (subject: Supplier Profile)</td><td>Within 2–3 business days</td></tr>'
        + '</tbody></table>'
        + '<h2>3. Business Hours</h2>'
        + '<ul>'
        + '<li><strong>Monday – Saturday:</strong> 08:00 – 18:00 (hotline and showroom counter).</li>'
        + '<li><strong>Sundays &amp; Public Holidays:</strong> Counters closed; messages submitted via email or the portal are prioritized first thing on the next business day.</li>'
        + '</ul>'
        + '<h2>4. Branch Network &amp; Fulfillment Hubs</h2>'
        + '<ul>'
        + '<li><strong>HQ &amp; Dispatch Center:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Nationwide Coverage:</strong> Offices, showrooms, and hubs across <strong>Ho Chi Minh City</strong>, <strong>Hanoi</strong>, and <strong>Da Nang</strong> for faster shipping and on-site installation.</li>'
        + '<li>Please schedule ahead via <strong>{{CONTACT_PHONE}}</strong> for bulk sample viewings or direct warehouse pickups.</li>'
        + '</ul>'
        + '<h2>5. Helpful Details to Prepare</h2>'
        + '<ul>'
        + '<li><strong>Orders / Shipping:</strong> Order code, checkout phone number, or tracking number.</li>'
        + '<li><strong>VAT Invoicing:</strong> Company name, tax ID, registered address, and e-invoice recipient email.</li>'
        + '<li><strong>Warranty / Claims:</strong> Serial/IMEI number, issue summary, and clear unboxing photos or video.</li>'
        + '</ul>'
        + '<h2>6. Quick Links</h2>'
        + '<ul>'
        + '<li><a href="/cau-hoi-thuong-gap">Frequently Asked Questions (FAQ)</a></li>'
        + '<li><a href="/chinh-sach-van-chuyen">Shipping &amp; Installation Policy</a></li>'
        + '<li><a href="/chinh-sach-bao-hanh">Warranty &amp; Returns Policy</a></li>'
        + '<li><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a></li>'
        + '</ul>',
    },
    seoTitle: { vi: `Liên hệ & Chi nhánh — ${brandName}`, en: `Contact & Branches — ${brandName}` },
    seoDescription: { vi: 'Hotline, email báo giá B2B, hóa đơn VAT, giờ làm việc và hệ thống chi nhánh.', en: 'Hotline, B2B quote email, VAT billing, business hours, and branch locations.' },
    seoKeywords: ['lien-he', 'chi-nhanh', 'hotline', 'bao-gia-b2b'],
    template: 'contact',
  },
  {
    title: { vi: 'Chính sách bảo mật thông tin', en: 'Privacy Policy' },
    slug: { vi: 'chinh-sach-bao-mat', en: 'privacy-policy' },
    body: {
      vi: '<p><strong>Ngày hiệu lực:</strong> 2026-12-28 · <strong>Phiên bản:</strong> 2.0 · <strong>Đơn vị vận hành:</strong> {{COMPANY_NAME}}</p><h2>1. Tổng quan &amp; Phạm vi áp dụng</h2><p><strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) cam kết bảo vệ quyền riêng tư và dữ liệu cá nhân của khách hàng, đối tác, nhà cung cấp và người dùng trên toàn bộ Không gian quản trị, Cổng Khách hàng, Cổng Nhà cung cấp, Website bán hàng và các API liên quan, phù hợp với <strong>Nghị định 13/2023/NĐ-CP</strong> và chuẩn bảo mật quốc tế.</p><h2>2. Thông tin chúng tôi thu thập</h2><h3>2.1 Tài khoản &amp; Xác thực</h3><ul><li>Họ tên, email, số điện thoại, vai trò phân quyền (<code>root</code>, <code>admin</code>, <code>staff</code>, <code>customer</code>, <code>supplier</code>) và mã đối tác liên kết.</li><li>Đăng nhập Google (OAuth 2.0): chỉ yêu cầu quyền tối thiểu (<code>openid</code>, <code>email</code>, <code>profile</code>) để xác minh danh tính.</li><li>Mật khẩu cục bộ luôn được băm bằng thuật toán <code>scrypt</code> có muối ngẫu nhiên.</li></ul><h3>2.2 Dữ liệu giao dịch, vận hành &amp; kỹ thuật</h3><ul><li>Đơn hàng, báo giá, hóa đơn điện tử VAT, thông tin giao nhận/lắp đặt, công nợ nhà cung cấp và yêu cầu bảo hành/tư vấn.</li><li>Tùy chọn giao diện lưu cục bộ (<code>localStorage</code>); AI cục bộ trên trình duyệt (Chrome Built-in AI) xử lý trực tiếp trên thiết bị.</li><li>Nhật ký kỹ thuật và kiểm toán (<code>X-Request-Id</code>, rate limiting, <code>AuditLog</code>).</li></ul><h2>3. Mục đích sử dụng</h2><ol><li>Xác thực người dùng và thực thi kiểm soát truy cập theo vai trò (RBAC).</li><li>Thực hiện đơn hàng, báo giá, xuất hóa đơn, thanh toán, điều phối giao hàng/lắp đặt và bảo hành.</li><li>Duy trì an toàn hệ thống, ngăn chặn gian lận và tuân thủ nghĩa vụ kế toán, thuế.</li><li>Gửi thông báo giao dịch (email hoặc Web Push) khi quản trị viên cấu hình rõ ràng.</li></ol><h2>4. Chính sách dữ liệu Google API Services (Limited Use)</h2><p>Việc sử dụng thông tin nhận từ Google APIs tuân thủ nghiêm ngặt <strong>Google API Services User Data Policy</strong>: chúng tôi không bán dữ liệu người dùng Google, không dùng cho quảng cáo mục tiêu hay huấn luyện AI; token OAuth được mã hóa server-side bằng <code>AES-256-GCM</code>.</p><h2>5. Cookie &amp; Chia sẻ dữ liệu</h2><ul><li>Chỉ sử dụng cookie phiên thiết yếu (<code>HttpOnly</code>, <code>SameSite</code>, <code>Secure</code>); không cài cookie theo dõi quảng cáo bên thứ ba.</li><li>Chỉ chia sẻ dữ liệu tối thiểu cần thiết với hạ tầng kỹ thuật được ủy quyền (MongoDB, Cloudinary/S3, SMTP), đối tác vận chuyển/thanh toán, hoặc cơ quan nhà nước theo yêu cầu pháp luật.</li></ul><h2>6. Lưu trữ &amp; Biện pháp bảo mật</h2><p>Chứng từ kế toán và hóa đơn được lưu theo thời hạn pháp luật (5–10 năm). Hệ thống áp dụng mã hóa đường truyền TLS/HTTPS, mã hóa khóa bí mật <code>AES-256-GCM</code>, tách biệt Client/Server, thu hồi phiên fail-closed, kiểm tra schema Zod và sanitize HTML chống XSS.</p><h2>7. Quyền của chủ thể dữ liệu</h2><p>Bạn có quyền được biết, truy cập, chỉnh sửa, yêu cầu xuất bản sao, xóa dữ liệu hoặc rút lại sự đồng ý bằng cách liên hệ <strong>{{CONTACT_EMAIL}}</strong> (phản hồi trong vòng 15 ngày làm việc).</p><h2>8. Quyền riêng tư trẻ em &amp; Cập nhật</h2><p>Nền tảng không hướng đến trẻ em dưới 16 tuổi. Mọi cập nhật sẽ được công bố trực tiếp tại trang này kèm ngày hiệu lực mới.</p><h2>9. Liên hệ pháp nhân</h2><ul><li>Thương hiệu: {{BRAND_NAME}}</li><li>Đơn vị pháp nhân: {{COMPANY_NAME}} (MST: {{TAX_CODE}})</li><li>Địa chỉ: {{COMPANY_ADDRESS}}</li><li>Email: {{CONTACT_EMAIL}} · Hotline: {{CONTACT_PHONE}}</li><li>Website: {{WEBSITE}}</li></ul><p>Xem thêm <a href="/terms">Điều khoản sử dụng dịch vụ</a>.</p>',
      en: '<p><strong>Effective Date:</strong> 2026-12-28 · <strong>Version:</strong> 2.0 · <strong>Legal Entity:</strong> {{COMPANY_NAME}}</p><h2>1. Overview &amp; Scope</h2><p><strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) is committed to protecting personal data for customers, partners, suppliers, and users across the Admin Workspace, Customer Portal, Supplier Portal, public storefront, and APIs, aligned with <strong>Vietnam Decree 13/2023/ND-CP</strong> and international privacy standards.</p><h2>2. Information We Collect</h2><h3>2.1 Account &amp; Authentication</h3><ul><li>Name, email, phone, assigned role (<code>root</code>, <code>admin</code>, <code>staff</code>, <code>customer</code>, <code>supplier</code>), and linked entity code.</li><li>Google Sign-In (OAuth 2.0): minimal scopes (<code>openid</code>, <code>email</code>, <code>profile</code>) strictly for identity verification.</li><li>Local passwords are always hashed with salted <code>scrypt</code>.</li></ul><h3>2.2 Transactions, Preferences &amp; Logs</h3><ul><li>Orders, quotations, VAT invoices, shipping/installation details, supplier payables, and warranty/support records.</li><li>UI preferences stored in <code>localStorage</code>; Chrome Built-in AI runs on-device without external upload.</li><li>Technical &amp; security logs (<code>X-Request-Id</code>, IP rate limiting, <code>AuditLog</code>).</li></ul><h2>3. Purposes of Processing</h2><ol><li>Authenticate users and enforce Role-Based Access Control (RBAC).</li><li>Fulfill orders, quotations, VAT invoicing, payments, shipping/installation, and warranties.</li><li>Maintain system security, prevent fraud, and satisfy tax/accounting obligations.</li><li>Send transactional email or Web Push notifications when explicitly configured.</li></ol><h2>4. Google API Services User Data Policy (Limited Use)</h2><p>Our use of Google API user data adheres strictly to the <strong>Google API Services User Data Policy</strong>, including Limited Use requirements: we never sell Google user data, never use it for ads or AI training, and encrypt tokens server-side using <code>AES-256-GCM</code>.</p><h2>5. Cookies &amp; Data Sharing</h2><ul><li>Only essential session cookies (<code>HttpOnly</code>, <code>SameSite</code>, <code>Secure</code>); no third-party ad tracking cookies.</li><li>Data is shared strictly on a need-to-know basis with authorized infrastructure providers (MongoDB, Cloudinary/S3, SMTP), shipping/payment partners, or competent legal authorities.</li></ul><h2>6. Retention &amp; Security</h2><p>Financial/tax documents are retained per statutory rules (5–10 years). Controls include TLS/HTTPS, <code>AES-256-GCM</code> secret encryption, strict Client/Server isolation, fail-closed session revocation, Zod validation, and HTML sanitization against XSS.</p><h2>7. Your Rights</h2><p>You may request access, correction, export, deletion, or consent withdrawal via <strong>{{CONTACT_EMAIL}}</strong> (response within 15 business days).</p><h2>8. Children &amp; Updates</h2><p>The Platform is not intended for children under 16. Revisions are published here with an updated Effective Date.</p><h2>9. Contact</h2><ul><li>Brand: {{BRAND_NAME}}</li><li>Legal Entity: {{COMPANY_NAME}} (Tax ID: {{TAX_CODE}})</li><li>Address: {{COMPANY_ADDRESS}}</li><li>Email: {{CONTACT_EMAIL}} · Phone: {{CONTACT_PHONE}}</li><li>Website: {{WEBSITE}}</li></ul><p>See also our <a href="/terms">Terms of Service</a>.</p>',
    },
    seoTitle: { vi: 'Chính sách bảo mật — {{BRAND_NAME}}', en: 'Privacy Policy — {{BRAND_NAME}}' },
    seoDescription: { vi: 'Cam kết bảo mật dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP) và chính sách Google OAuth của {{BRAND_NAME}}.', en: 'Comprehensive personal data privacy policy and Google OAuth Limited Use disclosure for {{BRAND_NAME}}.' },
    seoKeywords: ['bao-mat', 'quyen-rieng-tu', 'privacy', 'oauth', 'nghi-dinh-13'],
    template: 'policy',
  },
  {
    title: { vi: 'Điều khoản sử dụng dịch vụ', en: 'Terms of Service' },
    slug: { vi: 'dieu-khoan-su-dung', en: 'terms-of-service' },
    body: {
      vi: '<p><strong>Ngày hiệu lực:</strong> 2026-12-28 · <strong>Phiên bản:</strong> 2.0 · <strong>Đơn vị vận hành:</strong> {{COMPANY_NAME}}</p><h2>1. Chấp nhận điều khoản &amp; Phạm vi</h2><p>Khi truy cập hoặc giao dịch qua hệ thống của <strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) — bao gồm Không gian quản trị, Cổng Khách hàng, Cổng Nhà cung cấp, Website bán hàng và API — bạn đồng ý tuân thủ các Điều khoản này cùng <a href="/privacy">Chính sách bảo mật thông tin</a>.</p><h2>2. Tài khoản &amp; Phân quyền RBAC</h2><ul><li>Tài khoản nhân sự, khách hàng và nhà cung cấp được cấp phát bởi quản trị viên có thẩm quyền.</li><li>Người dùng chịu trách nhiệm bảo mật mật khẩu, phiên đăng nhập và tài khoản Google liên kết.</li><li>Quyền truy cập được tách biệt nghiêm ngặt theo vai trò (RBAC); nghiêm cấm vượt rào phân quyền hoặc chia sẻ tài khoản trái phép.</li></ul><h2>3. Báo giá, Giá bán, Đặt hàng &amp; Hóa đơn VAT</h2><ul><li>Mức giá bán lẻ, bán sỉ, đại lý và dự án B2B áp dụng theo nhóm khách hàng và thời hạn báo giá.</li><li>Đơn hàng có hiệu lực khi được hệ thống hoặc nhân sự phụ trách xác nhận.</li><li>Thông tin xuất hóa đơn điện tử VAT cần chính xác tại thời điểm xác nhận; thanh toán thực hiện theo thỏa thuận (chuyển khoản, COD, công nợ B2B hoặc cổng thanh toán).</li></ul><h2>4. Giao nhận, Lắp đặt &amp; Bảo hành</h2><p>Đơn hàng có thể giao toàn bộ hoặc <strong>giao từng phần</strong> qua đối tác vận chuyển (GHN, GHTK, Viettel Post…) hoặc <strong>đội xe nội bộ / tự thuê xe</strong> kèm lắp đặt. Khách hàng kiểm nhận số lượng, tình trạng hàng khi bàn giao; đổi trả và bảo hành theo chính sách từng sản phẩm hoặc hợp đồng dự án.</p><h2>5. Quy tắc sử dụng hợp lệ</h2><ol><li>Không sử dụng hệ thống cho mục đích trái pháp luật hoặc gian lận.</li><li>Không dò quét lỗ hổng, DDoS, cào dữ liệu trái phép hoặc vượt giới hạn tần suất (rate limiting).</li><li>Không tải lên mã độc, nội dung vi phạm bản quyền hoặc làm sai lệch chứng từ, nhật ký kiểm toán.</li></ol><h2>6. Tích hợp bên thứ ba &amp; AI</h2><p>Dịch vụ tích hợp (Google OAuth, MongoDB, Cloudinary/S3, SMTP, vận chuyển, thanh toán) tuân theo điều khoản của nhà cung cấp tương ứng. Nội dung do công cụ AI đám mây hoặc Chrome Built-in AI gợi ý cần được người dùng kiểm duyệt trước khi xuất bản chính thức.</p><h2>7. Sở hữu trí tuệ</h2><p>Dữ liệu kinh doanh, danh mục, media và nội dung của bạn thuộc quyền sở hữu của bạn. Mã nguồn nền tảng (trừ khi có thỏa thuận khác) áp dụng <strong>Apache License 2.0</strong>; nhãn hiệu và tài sản thương hiệu thuộc {{BRAND_NAME}} / {{COMPANY_NAME}}.</p><h2>8. Tính sẵn sàng &amp; Giới hạn trách nhiệm</h2><p>Hệ thống có thể tạm gián đoạn khi bảo trì, sự cố hạ tầng đám mây hoặc bất khả kháng. Trong phạm vi tối đa pháp luật cho phép, {{COMPANY_NAME}} không chịu trách nhiệm cho thiệt hại gián tiếp hoặc mất lợi nhuận ngoài giá trị thực tế của giao dịch liên quan.</p><h2>9. Tạm khóa, Luật điều chỉnh &amp; Tranh chấp</h2><p>Chúng tôi có quyền tạm khóa tài khoản vi phạm nghiêm trọng hoặc đe dọa an ninh. Điều khoản chịu sự điều chỉnh của <strong>pháp luật Việt Nam</strong>; tranh chấp ưu tiên thương lượng trong 30 ngày trước khi đưa ra Tòa án nhân dân có thẩm quyền (hoặc trọng tài theo hợp đồng B2B).</p><h2>10. Liên hệ pháp lý</h2><ul><li>Thương hiệu: {{BRAND_NAME}}</li><li>Đơn vị pháp nhân: {{COMPANY_NAME}} (MST: {{TAX_CODE}})</li><li>Địa chỉ: {{COMPANY_ADDRESS}}</li><li>Email: {{CONTACT_EMAIL}} · Hotline: {{CONTACT_PHONE}}</li><li>Website: {{WEBSITE}}</li></ul>',
      en: '<p><strong>Effective Date:</strong> 2026-12-28 · <strong>Version:</strong> 2.0 · <strong>Legal Entity:</strong> {{COMPANY_NAME}}</p><h2>1. Acceptance &amp; Scope</h2><p>By accessing or transacting on <strong>{{BRAND_NAME}}</strong> ({{COMPANY_NAME}}) — including the Admin Workspace, Customer Portal, Supplier Portal, storefront, and APIs — you agree to these Terms alongside our <a href="/privacy">Privacy Policy</a>.</p><h2>2. Accounts &amp; RBAC Security</h2><ul><li>Workspace, customer, and supplier accounts are provisioned by authorized administrators.</li><li>Users must safeguard login credentials, active sessions, and linked Google accounts.</li><li>Access is strictly enforced via Role-Based Access Control (RBAC); bypassing permissions or unauthorized credential sharing is prohibited.</li></ul><h2>3. Quotations, Pricing, Orders &amp; VAT</h2><ul><li>Retail, wholesale, reseller, and B2B project pricing apply per segment and quotation validity.</li><li>Orders become binding upon system or authorized confirmation.</li><li>Accurate VAT billing details must be supplied upon confirmation; payments follow agreed methods (transfer, COD, B2B credit, or gateway).</li></ul><h2>4. Shipping, Installation &amp; Warranty</h2><p>Orders may ship in full or via <strong>partial shipments</strong> through carriers (GHN, GHTK, Viettel Post, etc.) or <strong>in-house/chartered vehicles</strong> with optional installation. Inspect goods upon delivery; returns and warranties follow product policies or signed agreements.</p><h2>5. Acceptable Use</h2><ol><li>No unlawful, fraudulent, or unauthorized commercial activity.</li><li>No vulnerability scanning, DDoS, unauthorized scraping, or bypassing rate limits.</li><li>No malware, IP-infringing uploads, or falsifying orders, stock, or audit logs.</li></ol><h2>6. Third-Party Services &amp; AI</h2><p>Integrated services (Google OAuth, MongoDB, Cloudinary/S3, SMTP, carriers, gateways) remain governed by their own terms. AI-assisted output (cloud or Chrome Built-in AI) must be reviewed by users before official publishing or use.</p><h2>7. Intellectual Property</h2><p>You retain full ownership of your business records, catalogs, media, and content. Unless agreed otherwise, platform source code is licensed under <strong>Apache License 2.0</strong>; trademarks remain the property of {{BRAND_NAME}} / {{COMPANY_NAME}}.</p><h2>8. Availability &amp; Limitation of Liability</h2><p>Service may pause for maintenance, upstream outages, or force majeure. To the maximum extent permitted by law, {{COMPANY_NAME}} is not liable for indirect or consequential damages beyond the amount paid for the relevant transaction.</p><h2>9. Suspension, Governing Law &amp; Disputes</h2><p>Accounts violating these Terms or threatening security may be suspended. These Terms are governed by the <strong>laws of Vietnam</strong>; disputes undergo 30-day negotiation before competent People&#39;s Courts (or contractually agreed arbitration).</p><h2>10. Legal Contact</h2><ul><li>Brand: {{BRAND_NAME}}</li><li>Legal Entity: {{COMPANY_NAME}} (Tax ID: {{TAX_CODE}})</li><li>Address: {{COMPANY_ADDRESS}}</li><li>Email: {{CONTACT_EMAIL}} · Phone: {{CONTACT_PHONE}}</li><li>Website: {{WEBSITE}}</li></ul>',
    },
    seoTitle: { vi: 'Điều khoản dịch vụ — {{BRAND_NAME}}', en: 'Terms of Service — {{BRAND_NAME}}' },
    seoDescription: { vi: 'Điều khoản giao dịch, bảo hành, sử dụng nền tảng và trách nhiệm pháp lý của {{BRAND_NAME}}.', en: 'Terms governing transactions, B2B pricing, shipping, warranty, and platform usage for {{BRAND_NAME}}.' },
    seoKeywords: ['dieu-khoan', 'terms', 'b2b', 'bao-hanh'],
    template: 'policy',
  },
  {
    title: { vi: 'Chính sách vận chuyển & Lắp đặt', en: 'Shipping & Installation Policy' },
    slug: { vi: 'chinh-sach-van-chuyen', en: 'shipping-policy' },
    body: {
      vi: '<p><strong>Ngày hiệu lực:</strong> 2026-12-28 · <strong>Phiên bản:</strong> 2.0 · <strong>Đơn vị vận hành:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. Phạm vi &amp; Phương thức giao hàng</h2>'
        + '<p><strong>{{BRAND_NAME}}</strong> hỗ trợ giao hàng toàn quốc thông qua 2 hình thức chính nhằm tối ưu chi phí và tiến độ cho từng loại đơn hàng:</p>'
        + '<ul>'
        + '<li><strong>Đối tác chuyển phát nhanh:</strong> Giao kiện tiêu chuẩn toàn quốc qua GHN, GHTK, Viettel Post hoặc đơn vị vận chuyển phù hợp với địa chỉ nhận.</li>'
        + '<li><strong>Đội xe nội bộ / xe thuê ngoài:</strong> Áp dụng cho hàng cồng kềnh, dễ vỡ, đơn sỉ số lượng lớn hoặc dự án B2B có nhu cầu bốc xếp và lắp đặt tận nơi.</li>'
        + '</ul>'
        + '<h2>2. Giao hàng toàn bộ &amp; Giao hàng từng phần</h2>'
        + '<p>Đối với đơn hàng nhiều hạng mục, phân bổ từ nhiều kho hoặc đơn dự án có tiến độ khác nhau, hệ thống hỗ trợ <strong>giao hàng từng phần</strong>. Mỗi đợt giao sẽ có mã vận đơn, danh sách số lượng bàn giao và chứng từ riêng để khách hàng dễ dàng đối soát trên cổng thông tin hoặc email thông báo.</p>'
        + '<h2>3. Thời gian giao hàng dự kiến</h2>'
        + '<table><thead><tr><th>Khu vực / Loại đơn hàng</th><th>Thời gian dự kiến</th><th>Ghi chú</th></tr></thead><tbody>'
        + '<tr><td>Nội thành TP.HCM, Hà Nội, Đà Nẵng</td><td><strong>1–2 ngày làm việc</strong></td><td>Hỗ trợ giao nhanh trong ngày khi đặt trước 14:00 (hàng sẵn kho)</td></tr>'
        + '<tr><td>Liên tỉnh (trung tâm tỉnh/thành)</td><td><strong>2–5 ngày làm việc</strong></td><td>Tùy tuyến chuyển phát của hãng vận chuyển</td></tr>'
        + '<tr><td>Tuyến huyện, vùng sâu, hải đảo</td><td><strong>4–7 ngày làm việc</strong></td><td>Có thể kéo dài hơn do điều kiện thời tiết/giao thông</td></tr>'
        + '<tr><td>Hàng cồng kềnh / Lắp đặt dự án B2B</td><td>Theo lịch hẹn riêng</td><td>Bộ phận điều vận liên hệ chốt khung giờ trước khi xuất kho</td></tr>'
        + '</tbody></table>'
        + '<h2>4. Phí vận chuyển &amp; Chính sách miễn phí</h2>'
        + '<ul>'
        + '<li>Phí vận chuyển được tính dựa trên khu vực nhận hàng, trọng lượng thực tế hoặc trọng lượng quy đổi theo thể tích (<code>Dài × Rộng × Cao / 5000</code> hoặc theo quy chuẩn hãng).</li>'
        + '<li><strong>Miễn phí vận chuyển:</strong> Áp dụng tự động cho đơn hàng đạt giá trị tối thiểu theo chương trình ưu đãi đang chạy hoặc thỏa thuận báo giá B2B.</li>'
        + '<li><strong>Phụ phí (nếu phát sinh):</strong> Hàng quá khổ, địa điểm cấm tải giờ cao điểm hoặc khiêng bộ nhiều tầng không có thang máy sẽ luôn được thông báo và xác nhận trước với khách hàng.</li>'
        + '</ul>'
        + '<h2>5. Quy trình giao nhận &amp; Đồng kiểm</h2>'
        + '<ol>'
        + '<li>Kiểm tra tình trạng thùng/kiện bên ngoài (không rách, ướt, móp méo nghiêm trọng hoặc mất niêm phong).</li>'
        + '<li>Đối chiếu số lượng kiện, mã sản phẩm và phụ kiện đi kèm theo phiếu giao hàng.</li>'
        + '<li>Nếu phát hiện bất thường (vỡ, trầy xước, thiếu hàng), vui lòng chụp ảnh/quay video tại chỗ, ghi chú trên biên bản giao hàng và liên hệ ngay hotline <strong>{{CONTACT_PHONE}}</strong> trong vòng <strong>48 giờ</strong> để được xử lý đổi/bổ sung miễn phí.</li>'
        + '</ol>'
        + '<h2>6. Dịch vụ lắp đặt &amp; Bàn giao kỹ thuật</h2>'
        + '<ul>'
        + '<li>Hỗ trợ lắp đặt tận nơi đối với các sản phẩm nội thất văn phòng, thiết bị cồng kềnh hoặc gói dự án theo báo giá đã chốt.</li>'
        + '<li>Khách hàng vui lòng thông báo trước về điều kiện mặt bằng (lối đi, thang máy hàng, nguồn điện, giờ thi công tòa nhà) để đội kỹ thuật chuẩn bị đầy đủ dụng cụ.</li>'
        + '<li>Sau khi hoàn tất, hai bên cùng nghiệm thu vận hành cơ bản và ký biên bản bàn giao.</li>'
        + '</ul>'
        + '<h2>7. Giao lại &amp; Thay đổi địa chỉ giao hàng</h2>'
        + '<ul>'
        + '<li>Mỗi vận đơn được hỗ trợ liên hệ giao tối đa <strong>3 lần</strong> trước khi hoàn về kho.</li>'
        + '<li>Nếu cần đổi địa chỉ, người nhận hoặc hẹn lại ngày giao, vui lòng liên hệ sớm trước khi kiện hàng được bàn giao cho đơn vị vận chuyển để tránh phát sinh phí chuyển tiếp.</li>'
        + '</ul>'
        + '<h2>8. Trường hợp bất khả kháng &amp; Liên hệ điều vận</h2>'
        + '<p>Thời gian giao hàng có thể bị ảnh hưởng bởi thời tiết cực đoan, thiên tai, dịch bệnh hoặc gián đoạn giao thông liên vùng. Chúng tôi sẽ chủ động thông báo lịch mới sớm nhất có thể.</p>'
        + '<ul>'
        + '<li><strong>Thương hiệu:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Đơn vị pháp nhân:</strong> {{COMPANY_NAME}} (MST: {{TAX_CODE}})</li>'
        + '<li><strong>Kho điều vận chính:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
      en: '<p><strong>Effective Date:</strong> 2026-12-28 · <strong>Version:</strong> 2.0 · <strong>Legal Entity:</strong> {{COMPANY_NAME}}</p>'
        + '<h2>1. Coverage &amp; Delivery Methods</h2>'
        + '<p><strong>{{BRAND_NAME}}</strong> delivers nationwide using two primary channels tailored to order size and urgency:</p>'
        + '<ul>'
        + '<li><strong>Express courier partners:</strong> Standard parcels shipped via GHN, GHTK, Viettel Post, or the best-suited carrier for your destination.</li>'
        + '<li><strong>In-house / chartered fleet:</strong> Dedicated transport for bulky, fragile, wholesale, or B2B project orders requiring handling and on-site installation.</li>'
        + '</ul>'
        + '<h2>2. Full &amp; Partial Shipments</h2>'
        + '<p>Multi-item orders sourced across multiple warehouses or phased B2B projects may ship via <strong>partial shipments</strong>. Each batch carries its own tracking code, packing list, and handover record for straightforward reconciliation in the portal and via email.</p>'
        + '<h2>3. Estimated Delivery Lead Times</h2>'
        + '<table><thead><tr><th>Destination / Order Type</th><th>Estimated Window</th><th>Notes</th></tr></thead><tbody>'
        + '<tr><td>Inner HCMC, Hanoi, Da Nang</td><td><strong>1–2 business days</strong></td><td>Same-day express available for in-stock orders placed before 14:00</td></tr>'
        + '<tr><td>Inter-provincial (major cities)</td><td><strong>2–5 business days</strong></td><td>Depends on carrier line-haul schedule</td></tr>'
        + '<tr><td>Rural districts &amp; islands</td><td><strong>4–7 business days</strong></td><td>May vary with weather or ferry/road access</td></tr>'
        + '<tr><td>Bulky cargo / B2B installation</td><td>By scheduled appointment</td><td>Dispatch confirms the delivery slot prior to departure</td></tr>'
        + '</tbody></table>'
        + '<h2>4. Shipping Fees &amp; Free Shipping</h2>'
        + '<ul>'
        + '<li>Fees are calculated based on destination zone and actual or volumetric weight (<code>L × W × H / 5000</code> or carrier standard).</li>'
        + '<li><strong>Free shipping:</strong> Applied automatically when order totals meet active promotional thresholds or agreed B2B quotation terms.</li>'
        + '<li><strong>Additional fees (if any):</strong> Oversized cargo, truck-restricted zones, or multi-floor stair carries without elevator access are always quoted and confirmed in advance.</li>'
        + '</ul>'
        + '<h2>5. Delivery Inspection Procedure</h2>'
        + '<ol>'
        + '<li>Inspect outer packaging for tears, moisture, crushing, or broken seals.</li>'
        + '<li>Verify parcel count, product codes, and included accessories against the packing slip.</li>'
        + '<li>If damage or shortages occur, take clear photos/video on the spot, note the issue on the delivery slip, and contact <strong>{{CONTACT_PHONE}}</strong> within <strong>48 hours</strong> for free resolution.</li>'
        + '</ol>'
        + '<h2>6. On-Site Installation &amp; Handover</h2>'
        + '<ul>'
        + '<li>On-site assembly and installation are available for office furniture, heavy equipment, and quoted project packages.</li>'
        + '<li>Please advise in advance regarding site conditions (corridor width, freight elevator, power supply, building work hours).</li>'
        + '<li>Upon completion, both parties verify operation and sign the handover acceptance form.</li>'
        + '</ul>'
        + '<h2>7. Re-Delivery &amp; Address Changes</h2>'
        + '<ul>'
        + '<li>Carriers attempt delivery up to <strong>3 times</strong> before returning a parcel to the warehouse.</li>'
        + '<li>To update your address, recipient, or delivery window, notify us before the parcel is handed over to the carrier to avoid rerouting charges.</li>'
        + '</ul>'
        + '<h2>8. Force Majeure &amp; Dispatch Contact</h2>'
        + '<p>Lead times may shift due to severe weather, natural disasters, or regional transit disruptions; we will proactively notify you of updated schedules.</p>'
        + '<ul>'
        + '<li><strong>Brand:</strong> {{BRAND_NAME}}</li>'
        + '<li><strong>Legal Entity:</strong> {{COMPANY_NAME}} (Tax ID: {{TAX_CODE}})</li>'
        + '<li><strong>Main Dispatch Hub:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '</ul>',
    },
    seoTitle: { vi: `Chính sách vận chuyển & Lắp đặt — ${brandName}`, en: `Shipping & Installation Policy — ${brandName}` },
    seoDescription: { vi: 'Biểu phí giao hàng, thời gian dự kiến, giao từng phần và quy trình lắp đặt dự án B2B.', en: 'Shipping rates, lead times, partial shipments, inspection, and B2B installation workflow.' },
    seoKeywords: ['van-chuyen', 'giao-hang', 'lap-dat', 'giao-tung-phan'],
    template: 'policy',
  },
  {
    title: { vi: 'Câu hỏi thường gặp (FAQ)', en: 'Frequently Asked Questions' },
    slug: { vi: 'cau-hoi-thuong-gap', en: 'faq' },
    body: {
      vi: '<p><strong>Cập nhật:</strong> 2026-12-28 · Tổng hợp giải đáp nhanh cho khách hàng cá nhân, doanh nghiệp B2B và nhà cung cấp tại <strong>{{BRAND_NAME}}</strong>.</p>'
        + '<h2>1. Đặt hàng, Giá bán &amp; Khách hàng B2B / Đại lý</h2>'
        + '<h3>Tôi muốn đặt mua số lượng lớn hoặc xin báo giá dự án B2B thì làm thế nào?</h3>'
        + '<p>Bạn có thể gửi danh sách mã sản phẩm, số lượng và thông tin đơn vị qua email <strong>{{CONTACT_EMAIL}}</strong> hoặc gọi <strong>{{CONTACT_PHONE}}</strong>. Đội ngũ kinh doanh sẽ phản hồi báo giá chi tiết kèm thuế VAT và tiến độ giao hàng trong vòng 24 giờ làm việc.</p>'
        + '<h3>Báo giá có hiệu lực trong bao lâu?</h3>'
        + '<p>Thời hạn hiệu lực được ghi rõ trực tiếp trên từng báo giá (thông thường từ 7 đến 30 ngày tùy biến động nguồn hàng hoặc chương trình hãng).</p>'
        + '<h3>Khách hàng sỉ và đại lý có được hưởng chiết khấu riêng không?</h3>'
        + '<p>Có. Hệ thống hỗ trợ phân nhóm giá bán lẻ, bán sỉ, khách hàng VIP và dự án. Tài khoản doanh nghiệp được cấp quyền xem giá ưu đãi, lịch sử báo giá và đặt hàng trực tiếp trên Cổng Khách hàng.</p>'
        + '<h2>2. Thanh toán &amp; Hóa đơn điện tử VAT</h2>'
        + '<h3>Hệ thống hỗ trợ những phương thức thanh toán nào?</h3>'
        + '<p>Chúng tôi hỗ trợ chuyển khoản ngân hàng, thanh toán khi nhận hàng (COD) cho đơn đủ điều kiện, thanh toán qua cổng điện tử (nếu được kích hoạt) và công nợ B2B theo hợp đồng đã phê duyệt.</p>'
        + '<h3>Bao lâu thì tôi nhận được hóa đơn VAT điện tử?</h3>'
        + '<p>Hóa đơn VAT điện tử được phát hành và gửi tới email kế toán đã đăng ký trong vòng <strong>24 giờ làm việc</strong> kể từ khi đơn hàng được xác nhận hoàn tất thanh toán/bàn giao.</p>'
        + '<h3>Tôi nhập sai thông tin MST hoặc địa chỉ hóa đơn thì xử lý thế nào?</h3>'
        + '<p>Vui lòng gửi yêu cầu điều chỉnh kèm mã đơn hàng tới <strong>{{CONTACT_EMAIL}}</strong> sớm nhất để bộ phận kế toán hỗ trợ xuất lại hoặc lập biên bản điều chỉnh theo đúng quy định thuế.</p>'
        + '<h2>3. Vận chuyển, Theo dõi vận đơn &amp; Lắp đặt</h2>'
        + '<h3>Tôi có thể theo dõi hành trình đơn hàng ở đâu?</h3>'
        + '<p>Bạn có thể tra cứu trạng thái xử lý và mã vận đơn trực tiếp trong <strong>Cổng Khách hàng</strong> hoặc thông báo email cập nhật. Với đơn hàng nhiều kho, mỗi đợt <strong>giao từng phần</strong> sẽ có mã vận đơn riêng.</p>'
        + '<h3>Tôi có được kiểm tra hàng trước khi thanh toán COD không?</h3>'
        + '<p>Có. Bạn được đồng kiểm ngoại quan, số lượng kiện và mã sản phẩm khi nhận hàng. Xem chi tiết tại <a href="/chinh-sach-van-chuyen">Chính sách vận chuyển &amp; Lắp đặt</a>.</p>'
        + '<h2>4. Bảo hành, Đổi trả &amp; Hoàn tiền</h2>'
        + '<h3>Sản phẩm bị lỗi kỹ thuật sau khi nhận thì xử lý ra sao?</h3>'
        + '<p>Chúng tôi hỗ trợ <strong>đổi mới miễn phí trong 15 ngày</strong> đối với lỗi từ nhà sản xuất và bảo hành chính hãng theo Serial/IMEI. Xem đầy đủ điều kiện và quy trình tại <a href="/chinh-sach-bao-hanh">Chính sách bảo hành &amp; Đổi trả</a>.</p>'
        + '<h3>Hoàn tiền mất bao lâu?</h3>'
        + '<p>Khoản hoàn tiền được xử lý qua chuyển khoản hoặc phương thức thanh toán gốc trong vòng <strong>3–7 ngày làm việc</strong> sau khi xác nhận thu hồi sản phẩm và chứng từ liên quan.</p>'
        + '<h2>5. Tài khoản, Bảo mật &amp; Quyền riêng tư</h2>'
        + '<h3>Tôi có thể đăng nhập bằng tài khoản Google không?</h3>'
        + '<p>Có, nếu quản trị viên đã kích hoạt Google OAuth cho hệ thống. Chúng tôi chỉ yêu cầu quyền cơ bản (<code>openid</code>, <code>email</code>, <code>profile</code>) để xác thực danh tính và tuyệt đối không bán dữ liệu người dùng.</p>'
        + '<h3>Làm sao để yêu cầu chỉnh sửa hoặc xóa dữ liệu cá nhân?</h3>'
        + '<p>Gửi yêu cầu tới <strong>{{CONTACT_EMAIL}}</strong>; chúng tôi sẽ phản hồi trong vòng 15 ngày làm việc theo đúng <strong>Nghị định 13/2023/NĐ-CP</strong>. Chi tiết xem tại <a href="/privacy">Chính sách bảo mật</a>.</p>'
        + '<h2>6. Hợp tác Nhà cung cấp</h2>'
        + '<h3>Nhà cung cấp theo dõi đơn đặt mua (PO) và công nợ bằng cách nào?</h3>'
        + '<p>Đối tác cung ứng được cấp tài khoản truy cập <strong>Cổng Nhà cung cấp</strong> để xác nhận đơn mua hàng, cập nhật tiến độ giao hàng và đối soát công nợ minh bạch theo thời gian thực.</p>'
        + '<h2>7. Vẫn cần hỗ trợ thêm?</h2>'
        + '<ul>'
        + '<li><strong>Thương hiệu:</strong> {{BRAND_NAME}} ({{COMPANY_NAME}})</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Địa chỉ:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '<li>Xem thêm: <a href="/lien-he">Liên hệ &amp; Chi nhánh</a> · <a href="/terms">Điều khoản sử dụng</a></li>'
        + '</ul>',
      en: '<p><strong>Updated:</strong> 2026-12-28 · Quick answers for retail buyers, B2B accounts, and suppliers working with <strong>{{BRAND_NAME}}</strong>.</p>'
        + '<h2>1. Ordering, Pricing &amp; B2B / Reseller Accounts</h2>'
        + '<h3>How do I request bulk pricing or a B2B project quote?</h3>'
        + '<p>Send your SKU list, quantities, and company details to <strong>{{CONTACT_EMAIL}}</strong> or call <strong>{{CONTACT_PHONE}}</strong>. Our sales team responds with an itemized quote, VAT breakdown, and lead time within 24 business hours.</p>'
        + '<h3>How long are quotations valid?</h3>'
        + '<p>Validity is printed on each quote (typically 7 to 30 days depending on supply conditions and active promotions).</p>'
        + '<h3>Do wholesale and reseller partners get tiered pricing?</h3>'
        + '<p>Yes. The platform supports retail, wholesale, VIP, and project pricing tiers. Approved business accounts can view negotiated prices, quote history, and order records directly inside the Customer Portal.</p>'
        + '<h2>2. Payments &amp; Electronic VAT Invoices</h2>'
        + '<h3>Which payment methods are supported?</h3>'
        + '<p>Bank transfer, cash on delivery (COD) for eligible orders, online payment gateways (when enabled), and B2B credit terms under signed agreements.</p>'
        + '<h3>When will I receive my electronic VAT invoice?</h3>'
        + '<p>Electronic VAT invoices are issued and emailed to your billing address within <strong>24 business hours</strong> after payment or handover confirmation.</p>'
        + '<h3>What if my tax ID or billing address needs correction?</h3>'
        + '<p>Email your order code and updated details to <strong>{{CONTACT_EMAIL}}</strong> as soon as possible so our accounting team can issue an adjustment per tax rules.</p>'
        + '<h2>3. Shipping, Tracking &amp; Installation</h2>'
        + '<h3>Where can I track my shipment?</h3>'
        + '<p>Track fulfillment status and courier numbers in the <strong>Customer Portal</strong> or via email notifications. For multi-warehouse orders, each <strong>partial shipment</strong> provides its own tracking code.</p>'
        + '<h3>Can I inspect my parcel before paying COD?</h3>'
        + '<p>Yes. You may inspect outer packaging, parcel count, and SKUs upon arrival. See <a href="/chinh-sach-van-chuyen">Shipping &amp; Installation Policy</a> for details.</p>'
        + '<h2>4. Warranty, Returns &amp; Refunds</h2>'
        + '<h3>What if my item arrives defective?</h3>'
        + '<p>We offer <strong>free 15-day replacement</strong> for manufacturer defects and official Serial/IMEI warranty coverage. Read the full policy at <a href="/chinh-sach-bao-hanh">Warranty &amp; Returns Policy</a>.</p>'
        + '<h3>How long do refunds take?</h3>'
        + '<p>Refunds are processed via bank transfer or your original payment method within <strong>3–7 business days</strong> after returned items and documentation are verified.</p>'
        + '<h2>5. Accounts, Security &amp; Privacy</h2>'
        + '<h3>Can I sign in with Google?</h3>'
        + '<p>Yes, when enabled by your administrator. We request only minimal identity scopes (<code>openid</code>, <code>email</code>, <code>profile</code>) and never sell user data.</p>'
        + '<h3>How do I request data access, correction, or deletion?</h3>'
        + '<p>Contact <strong>{{CONTACT_EMAIL}}</strong>; we respond within 15 business days under <strong>Vietnam Decree 13/2023/ND-CP</strong>. See our <a href="/privacy">Privacy Policy</a>.</p>'
        + '<h2>6. Supplier Partnerships</h2>'
        + '<h3>How do suppliers manage purchase orders (POs) and balances?</h3>'
        + '<p>Approved suppliers receive access to the <strong>Supplier Portal</strong> to confirm POs, share delivery updates, and reconcile payables in real time.</p>'
        + '<h2>7. Still Need Help?</h2>'
        + '<ul>'
        + '<li><strong>Brand:</strong> {{BRAND_NAME}} ({{COMPANY_NAME}})</li>'
        + '<li><strong>Email:</strong> {{CONTACT_EMAIL}} · <strong>Hotline:</strong> {{CONTACT_PHONE}}</li>'
        + '<li><strong>Address:</strong> {{COMPANY_ADDRESS}}</li>'
        + '<li><strong>Website:</strong> {{WEBSITE}}</li>'
        + '<li>See also: <a href="/lien-he">Contact &amp; Branches</a> · <a href="/terms">Terms of Service</a></li>'
        + '</ul>',
    },
    seoTitle: { vi: `Câu hỏi thường gặp (FAQ) — ${brandName}`, en: `FAQ — ${brandName}` },
    seoDescription: { vi: 'Giải đáp chi tiết về đặt hàng B2B, thanh toán, hóa đơn VAT, vận chuyển, bảo hành và tài khoản.', en: 'Answers on B2B orders, payments, VAT invoicing, shipping, warranty, and portal accounts.' },
    seoKeywords: ['faq', 'ho-tro', 'cau-hoi-thuong-gap', 'b2b', 'hoa-don-vat'],
    template: 'standard',
  },
];

export const SHOWCASE_REDIRECTS = [
  { fromPath: '/old-shop', toPath: '/san-pham', statusCode: 301 as const, matchType: 'exact' as const, hits: 142, note: 'Di chuyển trang cửa hàng cũ sang URL chuẩn.' },
  { fromPath: '/blog', toPath: '/tin-tuc', statusCode: 301 as const, matchType: 'prefix' as const, hits: 98, note: 'Chuẩn hóa chuyên mục tin tức tiếng Việt.' },
  { fromPath: '/about', toPath: '/gioi-thieu', statusCode: 301 as const, matchType: 'exact' as const, hits: 64, note: 'Chuyển hướng đường dẫn giới thiệu cũ.' },
  { fromPath: '/contact-us', toPath: '/lien-he', statusCode: 301 as const, matchType: 'exact' as const, hits: 51, note: 'Chuẩn hóa trang liên hệ.' },
  { fromPath: '/bao-hanh', toPath: '/chinh-sach-bao-hanh', statusCode: 301 as const, matchType: 'exact' as const, hits: 39, note: 'Rút gọn cũ về trang chính sách bảo hành.' },
  { fromPath: '/chinh-sach-rieng-tu', toPath: '/chinh-sach-bao-mat', statusCode: 301 as const, matchType: 'exact' as const, hits: 27, note: 'Chuẩn hóa đường dẫn chính sách bảo mật cũ.' },
  { fromPath: '/dieu-khoan-dich-vu', toPath: '/dieu-khoan-su-dung', statusCode: 301 as const, matchType: 'exact' as const, hits: 22, note: 'Chuẩn hóa đường dẫn điều khoản dịch vụ cũ.' },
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
