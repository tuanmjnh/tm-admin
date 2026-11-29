export default [
  {
    title: { en: 'Header Menu', vi: 'Menu Chính' },
    slug: { en: 'header-menu', vi: 'header-menu' },
    position: 'header',
    isActive: true,
    sort: 1,
    settings: {
      autoAddPages: false,
      showTitle: false,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'Home', vi: 'Trang chủ' }, type: 'url', url: { en: '/', vi: '/' }, icon: 'i-lucide-house', sort: 1 },
      {
        title: { en: 'Products', vi: 'Sản phẩm' },
        type: 'url',
        url: { en: '/products', vi: '/san-pham' },
        icon: 'i-lucide-package',
        sort: 2,
        children: [
          { title: { en: 'Electronics', vi: 'Điện tử' }, type: 'item_category', refId: 'electronics', sort: 1 },
          { title: { en: 'Fashion', vi: 'Thời trang' }, type: 'item_category', refId: 'clothing', sort: 2 },
          { title: { en: 'Home & Garden', vi: 'Nhà cửa' }, type: 'item_category', refId: 'home-garden', sort: 3 },
          { title: { en: 'Sports & Outdoors', vi: 'Thể thao' }, type: 'item_category', refId: 'sports-outdoors', sort: 4 },
          { title: { en: 'Beauty & Health', vi: 'Sức khỏe' }, type: 'item_category', refId: 'beauty-health', sort: 5 },
          { title: { en: 'Toys & Games', vi: 'Đồ chơi' }, type: 'item_category', refId: 'toys-games', sort: 6 },
          { title: { en: 'Food & Beverages', vi: 'Thực phẩm' }, type: 'item_category', refId: 'food-beverages', sort: 7 },
          { title: { en: 'Books & Stationery', vi: 'Sách & Văn phòng phẩm' }, type: 'item_category', refId: 'books-stationery', sort: 8 },
          { title: { en: 'Automotive', vi: 'Ô tô & Xe máy' }, type: 'item_category', refId: 'automotive', sort: 9 },
          { title: { en: 'Pet Supplies', vi: 'Thú cưng' }, type: 'item_category', refId: 'pet-supplies', sort: 10 }
        ]
      },
      {
        title: { en: 'News', vi: 'Tin tức' },
        type: 'url',
        url: { en: '/news', vi: '/tin-tuc' },
        icon: 'i-lucide-newspaper',
        sort: 3,
        children: [
          { title: { en: 'Latest News', vi: 'Tin mới nhất' }, type: 'url', url: { en: '/news', vi: '/tin-tuc' }, sort: 1 },
          { title: { en: 'AI Trends', vi: 'Xu hướng AI' }, type: 'post_category', refId: 'ai-trends', sort: 2 },
          { title: { en: 'Gadgets', vi: 'Đồ chơi công nghệ' }, type: 'post_category', refId: 'gadgets', sort: 3 },
          { title: { en: 'Reviews', vi: 'Đánh giá' }, type: 'post_category', refId: 'product-reviews', sort: 4 },
          { title: { en: 'Tutorials', vi: 'Hướng dẫn' }, type: 'post_category', refId: 'tutorials', sort: 5 },
          { title: { en: 'Case Studies', vi: 'Nghiên cứu điển hình' }, type: 'post_category', refId: 'case-studies', sort: 6 }
        ]
      },
      { title: { en: 'About Us', vi: 'Giới thiệu' }, type: 'page', refId: 'about-us', icon: 'i-lucide-info', sort: 4 },
      { title: { en: 'Contact Us', vi: 'Liên hệ' }, type: 'page', refId: 'contact-us', icon: 'i-lucide-phone', sort: 5 }
    ]
  },
  {
    title: { en: 'Product Categories', vi: 'Danh mục Sản phẩm' },
    slug: { en: 'product-categories', vi: 'product-categories' },
    position: 'category-product',
    isActive: true,
    sort: 2,
    settings: {
      autoAddPages: false,
      showTitle: false,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'Electronics', vi: 'Điện tử' }, type: 'item_category', refId: 'electronics', sort: 1 },
      { title: { en: 'Clothing', vi: 'Thời trang' }, type: 'item_category', refId: 'clothing', sort: 2 },
      { title: { en: 'Home & Garden', vi: 'Nhà cửa & Đời sống' }, type: 'item_category', refId: 'home-garden', sort: 3 },
      { title: { en: 'Sports & Outdoors', vi: 'Thể thao & Dã ngoại' }, type: 'item_category', refId: 'sports-outdoors', sort: 4 },
      { title: { en: 'Beauty & Health', vi: 'Sức khỏe & Sắc đẹp' }, type: 'item_category', refId: 'beauty-health', sort: 5 },
      { title: { en: 'Toys & Games', vi: 'Đồ chơi & Trò chơi' }, type: 'item_category', refId: 'toys-games', sort: 6 },
      { title: { en: 'Food & Beverages', vi: 'Thực phẩm & Đồ uống' }, type: 'item_category', refId: 'food-beverages', sort: 7 },
      { title: { en: 'Books & Stationery', vi: 'Sách & Văn phòng phẩm' }, type: 'item_category', refId: 'books-stationery', sort: 8 },
      { title: { en: 'Automotive', vi: 'Ô tô & Xe máy' }, type: 'item_category', refId: 'automotive', sort: 9 },
      { title: { en: 'Pet Supplies', vi: 'Đồ dùng thú cưng' }, type: 'item_category', refId: 'pet-supplies', sort: 10 }
    ]
  },
  {
    title: { en: 'Post Categories', vi: 'Danh mục Bài viết' },
    slug: { en: 'post-categories', vi: 'post-categories' },
    position: 'category-post',
    isActive: true,
    sort: 3,
    settings: {
      autoAddPages: false,
      showTitle: false,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'General News', vi: 'Tin tức chung' }, type: 'post_category', refId: 'general-news', sort: 1 },
      { title: { en: 'Tutorials', vi: 'Hướng dẫn' }, type: 'post_category', refId: 'tutorials', sort: 2 },
      { title: { en: 'AI Trends', vi: 'Xu hướng AI' }, type: 'post_category', refId: 'ai-trends', sort: 3 },
      { title: { en: 'Gadgets', vi: 'Đồ chơi công nghệ' }, type: 'post_category', refId: 'gadgets', sort: 4 },
      { title: { en: 'Product Reviews', vi: 'Đánh giá sản phẩm' }, type: 'post_category', refId: 'product-reviews', sort: 5 },
      { title: { en: 'Case Studies', vi: 'Nghiên cứu điển hình' }, type: 'post_category', refId: 'case-studies', sort: 6 }
    ]
  },
  {
    title: { en: 'Top Products', vi: 'Sản phẩm nổi bật' },
    slug: { en: 'footer-products', vi: 'footer-products' },
    position: 'footer',
    isActive: true,
    sort: 4,
    settings: {
      autoAddPages: false,
      showTitle: true,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'Electronics', vi: 'Điện tử & Công nghệ' }, type: 'item_category', refId: 'electronics', sort: 1 },
      { title: { en: 'Smart Home', vi: 'Nhà thông minh' }, type: 'item_category', refId: 'home-garden', sort: 2 },
      { title: { en: 'Fashion & Apparel', vi: 'Thời trang & May mặc' }, type: 'item_category', refId: 'clothing', sort: 3 },
      { title: { en: 'Sports & Fitness', vi: 'Thể thao & Sức khỏe' }, type: 'item_category', refId: 'sports-outdoors', sort: 4 },
      { title: { en: 'Beauty & Skincare', vi: 'Làm đẹp & Chăm sóc da' }, type: 'item_category', refId: 'beauty-health', sort: 5 }
    ]
  },
  {
    title: { en: 'Trending News', vi: 'Xu hướng Tin tức' },
    slug: { en: 'footer-news', vi: 'footer-news' },
    position: 'footer',
    isActive: true,
    sort: 5,
    settings: {
      autoAddPages: false,
      showTitle: true,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'AI & Future', vi: 'AI & Tương lai' }, type: 'post_category', refId: 'ai-trends', sort: 1 },
      { title: { en: 'Tech Reviews', vi: 'Đánh giá Công nghệ' }, type: 'post_category', refId: 'product-reviews', sort: 2 },
      { title: { en: 'Coding Tutorials', vi: 'Hướng dẫn Lập trình' }, type: 'post_category', refId: 'tutorials', sort: 3 },
      { title: { en: 'Success Stories', vi: 'Câu chuyện Thành công' }, type: 'post_category', refId: 'case-studies', sort: 4 },
      { title: { en: 'Gadgets', vi: 'Đồ chơi công nghệ' }, type: 'post_category', refId: 'gadgets', sort: 5 }
    ]
  },
  {
    title: { en: 'Resources', vi: 'Tài nguyên' },
    slug: { en: 'footer-resources', vi: 'footer-resources' },
    position: 'footer',
    isActive: true,
    sort: 6,
    settings: {
      autoAddPages: false,
      showTitle: true,
      defaultVisible: true,
      permissionType: 'public'
    },
    items: [
      { title: { en: 'Privacy Policy', vi: 'Chính sách bảo mật' }, type: 'page', refId: 'privacy-policy', sort: 1 },
      { title: { en: 'Terms of Service', vi: 'Điều khoản dịch vụ' }, type: 'page', refId: 'terms', sort: 2 },
      { title: { en: 'Buyer\'s Guides', vi: 'Hướng dẫn mua hàng' }, type: 'page', refId: 'buyers-guides', sort: 3 },
      { title: { en: 'Support Center', vi: 'Trung tâm hỗ trợ' }, type: 'page', refId: 'support', sort: 4 },
      { title: { en: 'Return Policy', vi: 'Chính sách đổi trả' }, type: 'page', refId: 'returns', sort: 5 }
    ]
  },
  {
    title: { en: 'Customer Sidebar', vi: 'Menu Khách hàng' },
    slug: { en: 'customer-sidebar', vi: 'customer-sidebar' },
    position: 'sidebar-customer',
    isActive: true,
    sort: 7,
    settings: {
      autoAddPages: false,
      showTitle: false,
      defaultVisible: true,
      permissionType: 'auth_roles',
      defaultRoles: ['Customer'], // Will start empty, logic in seeder can map 'Customer' role? Or just 'auth' type
      allowedNameRoutes: [
        'content-keywords',
        'system-data',
        'system-roles',
        'products-attributes',
        'content-attributes',
        'content-categories',
        'products-categories',
        'products-options'
      ]
    },
    items: [
      { title: { en: 'Dashboard', vi: 'Tổng quan' }, type: 'url', url: { en: '/customer', vi: '/customer' }, icon: 'i-lucide-layout-dashboard', sort: 1 },
      { title: { en: 'My Orders', vi: 'Đơn hàng của tôi' }, type: 'url', url: { en: '/customer/orders', vi: '/customer/orders' }, icon: 'i-lucide-shopping-bag', sort: 2 },
      { title: { en: 'Quotations', vi: 'Báo giá' }, type: 'url', url: { en: '/customer/quotations', vi: '/customer/quotations' }, icon: 'i-lucide-file-text', sort: 3 },
      { title: { en: 'Browse Items', vi: 'Mua sắm' }, type: 'url', url: { en: '/customer/items', vi: '/customer/items' }, icon: 'i-lucide-package', sort: 4 },
      { title: { en: 'My Cart', vi: 'Giỏ hàng' }, type: 'url', url: { en: '/customer/cart', vi: '/customer/cart' }, icon: 'i-lucide-shopping-cart', sort: 5 },
      { title: { en: 'Order Detail', vi: 'Chi tiết đơn hàng' }, type: 'url', url: { en: '/customer/orders/[id]', vi: '/customer/orders/[id]' }, icon: 'i-lucide-receipt', isVisible: false, sort: 6 },
      { title: { en: 'Quotation Detail', vi: 'Chi tiết báo giá' }, type: 'url', url: { en: '/customer/quotations/[id]', vi: '/customer/quotations/[id]' }, icon: 'i-lucide-file-text', isVisible: false, sort: 7 },
      { title: { en: 'Request Quotation', vi: 'Yêu cầu báo giá' }, type: 'url', url: { en: '/customer/quotations/create', vi: '/customer/quotations/create' }, icon: 'i-lucide-plus', isVisible: false, sort: 8 }
    ]
  },
  {
    title: { en: 'Supplier Sidebar', vi: 'Menu Nhà cung cấp' },
    slug: { en: 'supplier-sidebar', vi: 'supplier-sidebar' },
    position: 'sidebar-supplier',
    isActive: true,
    sort: 8,
    settings: {
      autoAddPages: false,
      showTitle: false,
      defaultVisible: true,
      permissionType: 'auth_roles',
      defaultRoles: ['Supplier'],
      allowedNameRoutes: [
        'inventory-suppliers',
        'content-keywords',
        'system-data',
        'system-roles',
        'products-attributes',
        'content-attributes',
        'content-categories',
        'products-categories',
        'products-options'
      ]
    },
    items: [
      { title: { en: 'Dashboard', vi: 'Tổng quan' }, type: 'url', url: { en: '/supplier', vi: '/supplier' }, icon: 'i-lucide-layout-dashboard', sort: 1 },
      { title: { en: 'My Items', vi: 'Mặt hàng' }, type: 'url', url: { en: '/supplier/items', vi: '/supplier/items' }, icon: 'i-lucide-package', sort: 2 },
      { title: { en: 'Settings', vi: 'Cài đặt' }, type: 'url', url: { en: '/supplier/settings', vi: '/supplier/settings' }, icon: 'i-lucide-settings', sort: 3 }
    ]
  },
  {
    title: { en: 'Featured Products', vi: 'Sản phẩm tiêu biểu' },
    slug: { en: 'featured-products', vi: 'featured-products' },
    position: 'custom',
    isActive: true,
    sort: 9,
    items: [
      { title: { en: 'iPhone 15 Pro', vi: 'iPhone 15 Pro' }, type: 'item', refId: 'iphone-15-pro', sort: 1 },
      { title: { en: 'Smart Watch Series 5', vi: 'Đồng hồ thông minh Series 5' }, type: 'item', refId: 'smart-watch-series-5', sort: 2 },
      { title: { en: 'Mechanical Keyboard RGB', vi: 'Bàn phím cơ RGB' }, type: 'item', refId: 'mechanical-keyboard-rgb', sort: 3 }
    ]
  }
]
