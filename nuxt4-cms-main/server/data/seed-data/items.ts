const manualItems = [
  {
    'title': {
      'en': 'iPhone 15 Pro',
      'vi': 'iPhone 15 Pro'
    },
    'slug': {
      'en': 'iphone-15-pro',
      'vi': 'iphone-15-pro'
    },
    'description': {
      'en': '<p>The latest iPhone with A17 Pro chip and titanium design.</p>',
      'vi': '<p>iPhone mới nhất với chip A17 Pro và thiết kế titan.</p>'
    },
    'shortDesc': {
      'en': 'Next-generation iPhone with titanium design.',
      'vi': 'iPhone thế hệ tiếp theo với thiết kế titan.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 999,
    'salePrice': 949,
    'uom': 'pcs',
    'sku': 'IPHONE-15-PRO',
    'hasImei': true,
    'categories': ['electronics'],
    'thumbnail': 'https://images.unsplash.com/photo-1696446701796-da61225697cc?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'iPhone 15 Pro', 'vi': 'iPhone 15 Pro' },
        'excerpt': { 'en': 'iPhone 15 Pro', 'vi': 'iPhone 15 Pro' },
        'badge': { 'en': 'iPhone 15 Pro', 'vi': 'iPhone 15 Pro' },
        'url': 'https://images.unsplash.com/photo-1696446701796-da61225697cc?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      }
    ],
    'stock': 100,
    'manageStock': true,
    'views': 5600,
    'sales': 450,
    'display': {
      'flags': ['hot', 'featured'],
      'priority': 10,
      'showOnHome': true
    },
    'seo': {
      'title': { 'en': 'iPhone 15 Pro - Titanium Design', 'vi': 'iPhone 15 Pro - Thiết kế Titan' },
      'description': { 'en': 'The latest iPhone with A17 Pro chip and titanium design.', 'vi': 'iPhone mới nhất với chip A17 Pro và thiết kế titan.' },
      'keywords': { 'en': ['iphone 15 pro', 'apple', 'titanium smartphone'], 'vi': ['iphone 15 pro', 'apple', 'điện thoại titanium'] },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Wireless Noise-Canceling Headphones',
      'vi': 'Tai nghe chống ồn không dây'
    },
    'slug': {
      'en': 'wireless-headphones-noise-canceling',
      'vi': 'tai-nghe-khong-day-chong-on'
    },
    'description': {
      'en': '<p>Experience immersive sound with our premium noise-canceling headphones.</p><ul><li>40-hour battery life</li><li>Active Noise Cancellation</li><li>Comfortable ear cushions</li></ul><p>Perfect for travel and work.</p>',
      'vi': '<p>Trải nghiệm âm thanh sống động với tai nghe chống ồn cao cấp của chúng tôi.</p><ul><li>Thời lượng pin 40 giờ</li><li>Chống ồn chủ động</li><li>Đệm tai êm ái</li></ul><p>Hoàn hảo cho du lịch và công việc.</p>'
    },
    'shortDesc': {
      'en': 'Premium wireless headphones with ANC.',
      'vi': 'Tai nghe không dây cao cấp với ANC.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 299,
    'prices': [
      { 'k': 'agency', 'v': 239 },
      { 'k': 'wholesale', 'v': 269 },
      { 'k': 'retail', 'v': 299 }
    ],
    'salePrice': 249,
    'uom': 'pcs',
    'sku': 'AUDIO-001',
    'supplierPrices': [],
    'categories': [
      'electronics'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'excerpt': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'badge': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'url': 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      },
      {
        'title': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'excerpt': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'badge': { 'en': 'Wireless Noise-Canceling Headphones', 'vi': 'Wireless Noise-Canceling Headphones' },
        'url': 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
        'sort': 2
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'Black', 'value': 'black' },
          { 'label': 'Silver', 'value': 'silver' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'AUDIO-001-BLACK',
        'stock': 25,
        'basePrice': 299,
        'prices': [{ 'k': 'agency', 'v': 239 }, { 'k': 'wholesale', 'v': 269 }, { 'k': 'retail', 'v': 299 }],
        'attributes': [{ 'k': 'color', 'v': 'black' }],
        'thumbnail': 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'AUDIO-001-SILVER',
        'stock': 25,
        'basePrice': 299,
        'prices': [{ 'k': 'agency', 'v': 239 }, { 'k': 'wholesale', 'v': 269 }, { 'k': 'retail', 'v': 299 }],
        'attributes': [{ 'k': 'color', 'v': 'silver' }],
        'thumbnail': 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 50,
    'views': 3200,
    'sales': 120,
    'display': {
      'flags': ['featured'],
      'priority': 5,
      'showOnHome': true
    },
    'seo': {
      'title': { 'en': 'Wireless Noise-Canceling Headphones - Premium Sound', 'vi': 'Tai nghe chống ồn không dây - Âm thanh cao cấp' },
      'description': { 'en': 'Experience immersive sound with our premium noise-canceling headphones. 40-hour battery life.', 'vi': 'Trải nghiệm âm thanh sống động với tai nghe chống ồn cao cấp. Thời lượng pin 40 giờ.' },
      'keywords': {
        'en': ['audio', 'headphones', 'wireless', 'noise-canceling'],
        'vi': ['âm thanh', 'tai nghe', 'không dây', 'chống ồn']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Ergonomic Office Chair',
      'vi': 'Ghế văn phòng công thái học'
    },
    'slug': {
      'en': 'ergonomic-office-chair',
      'vi': 'ghe-van-phong-cong-thai-hoc'
    },
    'description': {
      'en': '<p>Boost your productivity with maximum comfort. Designed for long hours of sitting.</p><ul><li>Adjustable lumbar support</li><li>Breathable mesh back</li><li>360-degree swivel</li></ul>',
      'vi': '<p>Tăng năng suất của bạn với sự thoải mái tối đa. Được thiết kế cho nhiều giờ ngồi.</p><ul><li>Hỗ trợ thắt lưng có thể điều chỉnh</li><li>Lưng lưới thoáng khí</li><li>Xoay 360 độ</li></ul>'
    },
    'shortDesc': {
      'en': 'Comfortable chair for your home office.',
      'vi': 'Ghế thoải mái cho văn phòng tại nhà của bạn.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 199,
    'prices': [
      { 'k': 'agency', 'v': 159 },
      { 'k': 'wholesale', 'v': 179 },
      { 'k': 'retail', 'v': 199 }
    ],
    'uom': 'pcs',
    'sku': 'FURN-001',
    'supplierPrices': [],
    'categories': [
      'home-garden'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'excerpt': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'badge': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'url': 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      },
      {
        'title': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'excerpt': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'badge': { 'en': 'Ergonomic Office Chair', 'vi': 'Ergonomic Office Chair' },
        'url': 'https://images.unsplash.com/photo-1505843490538-5133c6c7d0e1?auto=format&fit=crop&w=800&q=80',
        'sort': 2
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'Black', 'value': 'black' },
          { 'label': 'Grey', 'value': 'grey' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'FURN-001-BLACK',
        'stock': 10,
        'basePrice': 199,
        'prices': [{ 'k': 'agency', 'v': 159 }, { 'k': 'wholesale', 'v': 179 }, { 'k': 'retail', 'v': 199 }],
        'attributes': [{ 'k': 'color', 'v': 'black' }],
        'thumbnail': 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'FURN-001-GREY',
        'stock': 10,
        'basePrice': 199,
        'prices': [{ 'k': 'agency', 'v': 159 }, { 'k': 'wholesale', 'v': 179 }, { 'k': 'retail', 'v': 199 }],
        'attributes': [{ 'k': 'color', 'v': 'grey' }],
        'thumbnail': 'https://images.unsplash.com/photo-1505843490538-5133c6c7d0e1?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 20,
    'seo': {
      'title': { 'en': 'Ergonomic Office Chair - Maximum Comfort', 'vi': 'Ghế văn phòng công thái học - Thoải mái tối đa' },
      'description': { 'en': 'Boost your productivity with maximum comfort. Designed for long hours of sitting.', 'vi': 'Tăng năng suất với sự thoải mái tối đa. Thiết kế cho nhiều giờ làm việc.' },
      'keywords': {
        'en': ['office chair', 'ergonomic furniture', 'home office'],
        'vi': ['ghế văn phòng', 'công thái học', 'nội thất']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Smart Watch Series 5',
      'vi': 'Đồng hồ thông minh Series 5'
    },
    'slug': {
      'en': 'smart-watch-series-5',
      'vi': 'dong-ho-thong-minh-series-5'
    },
    'description': {
      'en': '<p>Stay connected and healthy.</p><ul><li>Heart rate monitor</li><li>GPS tracking</li><li>Water resistant</li></ul>',
      'vi': '<p>Luôn kết nối và khỏe mạnh.</p><ul><li>Theo dõi nhịp tim</li><li>Định vị GPS</li><li>Chống nước</li></ul>'
    },
    'shortDesc': {
      'en': 'Advanced smartwatch for fitness.',
      'vi': 'Đồng hồ thông minh tiên tiến cho thể dục.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 399,
    'prices': [
      { 'k': 'agency', 'v': 319 },
      { 'k': 'wholesale', 'v': 359 },
      { 'k': 'retail', 'v': 399 }
    ],
    'uom': 'pcs',
    'sku': 'TECH-002',
    'supplierPrices': [],
    'categories': [
      'electronics'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'excerpt': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'badge': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'url': 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      },
      {
        'title': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'excerpt': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'badge': { 'en': 'Smart Watch Series 5', 'vi': 'Smart Watch Series 5' },
        'url': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
        'sort': 2
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'Black', 'value': 'black' },
          { 'label': 'Gold', 'value': 'gold' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'TECH-002-BLACK',
        'stock': 50,
        'basePrice': 399,
        'prices': [{ 'k': 'agency', 'v': 319 }, { 'k': 'wholesale', 'v': 359 }, { 'k': 'retail', 'v': 399 }],
        'attributes': [{ 'k': 'color', 'v': 'black' }],
        'thumbnail': 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'TECH-002-GOLD',
        'stock': 50,
        'basePrice': 399,
        'prices': [{ 'k': 'agency', 'v': 319 }, { 'k': 'wholesale', 'v': 359 }, { 'k': 'retail', 'v': 399 }],
        'attributes': [{ 'k': 'color', 'v': 'gold' }],
        'thumbnail': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 100,
    'seo': {
      'title': { 'en': 'Smart Watch Series 5 - Fitness & Health', 'vi': 'Đồng hồ thông minh Series 5 - Sức khỏe & Thể thao' },
      'description': { 'en': 'Stay connected and healthy with heart rate monitor and GPS tracking.', 'vi': 'Luôn kết nối và khỏe mạnh với tính năng theo dõi nhịp tim và định vị GPS.' },
      'keywords': {
        'en': ['smartwatch', 'fitness tracker', 'tech wearable'],
        'vi': ['đồng hồ thông minh', 'theo dõi sức khỏe', 'công nghệ']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Premium Cotton T-Shirt',
      'vi': 'Áo thun Cotton cao cấp'
    },
    'slug': {
      'en': 'premium-cotton-t-shirt',
      'vi': 'ao-thun-cotton-cao-cap'
    },
    'description': {
      'en': '<p>100% Organic Cotton. Soft, durable, and stylish.</p>',
      'vi': '<p>100% Cotton hữu cơ. Mềm mại, bền bỉ và phong cách.</p>'
    },
    'shortDesc': {
      'en': 'Essential everyday t-shirt.',
      'vi': 'Áo thun cần thiết hàng ngày.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 29,
    'prices': [
      { 'k': 'agency', 'v': 23 },
      { 'k': 'wholesale', 'v': 26 },
      { 'k': 'retail', 'v': 29 }
    ],
    'uom': 'pcs',
    'sku': 'CLOTH-001',
    'categories': [
      'clothing'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'excerpt': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'badge': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'url': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      },
      {
        'title': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'excerpt': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'badge': { 'en': 'Premium Cotton T-Shirt', 'vi': 'Premium Cotton T-Shirt' },
        'url': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=800&q=80',
        'sort': 2
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Size',
        'code': 'size',
        'display_type': 'text',
        'values': [
          { 'label': 'S', 'value': 's' },
          { 'label': 'M', 'value': 'm' },
          { 'label': 'L', 'value': 'l' },
          { 'label': 'XL', 'value': 'xl' }
        ]
      },
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'White', 'value': 'white' },
          { 'label': 'Black', 'value': 'black' },
          { 'label': 'Navy', 'value': 'navy' }
        ]
      }
    ],
    'variants': [
      { 'sku': 'CLOTH-001-S-WHITE', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 's' }, { 'k': 'color', 'v': 'white' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-S-BLACK', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 's' }, { 'k': 'color', 'v': 'black' }], 'thumbnail': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-S-NAVY', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 's' }, { 'k': 'color', 'v': 'navy' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-M-WHITE', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'm' }, { 'k': 'color', 'v': 'white' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-M-BLACK', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'm' }, { 'k': 'color', 'v': 'black' }], 'thumbnail': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-M-NAVY', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'm' }, { 'k': 'color', 'v': 'navy' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-L-WHITE', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'l' }, { 'k': 'color', 'v': 'white' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-L-BLACK', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'l' }, { 'k': 'color', 'v': 'black' }], 'thumbnail': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-L-NAVY', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'l' }, { 'k': 'color', 'v': 'navy' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-XL-WHITE', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'xl' }, { 'k': 'color', 'v': 'white' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-XL-BLACK', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'xl' }, { 'k': 'color', 'v': 'black' }], 'thumbnail': 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-001-XL-NAVY', 'stock': 20, 'basePrice': 29, 'prices': [{ 'k': 'agency', 'v': 23 }, { 'k': 'wholesale', 'v': 26 }, { 'k': 'retail', 'v': 29 }], 'attributes': [{ 'k': 'size', 'v': 'xl' }, { 'k': 'color', 'v': 'navy' }], 'thumbnail': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80' }
    ],
    'stock': 200,
    'seo': {
      'title': { 'en': 'Premium Cotton T-Shirt - Organic Softness', 'vi': 'Áo thun Cotton cao cấp - Mềm mại tự nhiên' },
      'description': { 'en': '100% Organic Cotton. Soft, durable, and stylish for everyday wear.', 'vi': '100% Cotton hữu cơ. Mềm mại, bền bỉ và phong cách cho hàng ngày.' },
      'keywords': {
        'en': ['cotton t-shirt', 'organic clothing', 'unisex apparel'],
        'vi': ['áo thun cotton', 'quần áo hữu cơ', 'thời trang']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Vintage Leather Jacket',
      'vi': 'Áo khoác da cổ điển'
    },
    'slug': {
      'en': 'vintage-leather-jacket',
      'vi': 'ao-khoac-da-co-dien'
    },
    'description': {
      'en': '<p>Classic style that never fades. Note: Faux leather options available.</p>',
      'vi': '<p>Phong cách cổ điển không bao giờ phai. Lưu ý: Có tùy chọn da giả.</p>'
    },
    'shortDesc': {
      'en': 'Stylish jacket for any occasion.',
      'vi': 'Áo khoác phong cách cho mọi dịp.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 149,
    'prices': [
      { 'k': 'agency', 'v': 119 },
      { 'k': 'wholesale', 'v': 134 },
      { 'k': 'retail', 'v': 149 }
    ],
    'uom': 'pcs',
    'sku': 'CLOTH-002',
    'categories': [
      'clothing'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1675877879221-871aa9f7c314?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxzZWFyY2h8Mnx8Q2xhc3NpYyUyMGxlYXRoZXIlMjBqYWNrZXR8ZW58MHx8MHx8fDA%3D',
    'gallery': [
      {
        'title': { 'en': 'Vintage Leather Jacket', 'vi': 'Vintage Leather Jacket' },
        'excerpt': { 'en': 'Vintage Leather Jacket', 'vi': 'Vintage Leather Jacket' },
        'badge': { 'en': 'Vintage Leather Jacket', 'vi': 'Vintage Leather Jacket' },
        'url': 'https://images.unsplash.com/photo-1675877879221-871aa9f7c314?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxzZWFyY2h8Mnx8Q2xhc3NpYyUyMGxlYXRoZXIlMjBqYWNrZXR8ZW58MHx8MHx8fDA%3D',
        'sort': 1
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Size',
        'code': 'size',
        'display_type': 'text',
        'values': [
          { 'label': 'M', 'value': 'm' },
          { 'label': 'L', 'value': 'l' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'CLOTH-002-M',
        'stock': 10,
        'basePrice': 149,
        'prices': [{ 'k': 'agency', 'v': 119 }, { 'k': 'wholesale', 'v': 134 }, { 'k': 'retail', 'v': 149 }],
        'attributes': [{ 'k': 'size', 'v': 'm' }],
        'thumbnail': 'https://images.unsplash.com/photo-1675877879221-871aa9f7c314?w=500&auto=format&fit=crop&q=60'
      },
      {
        'sku': 'CLOTH-002-L',
        'stock': 5,
        'basePrice': 149,
        'prices': [{ 'k': 'agency', 'v': 119 }, { 'k': 'wholesale', 'v': 134 }, { 'k': 'retail', 'v': 149 }],
        'attributes': [{ 'k': 'size', 'v': 'l' }],
        'thumbnail': 'https://images.unsplash.com/photo-1675877879221-871aa9f7c314?w=500&auto=format&fit=crop&q=60'
      }
    ],
    'stock': 15,
    'seo': {
      'title': { 'en': 'Vintage Leather Jacket - Timeless Style', 'vi': 'Áo khoác da cổ điển - Phong cách vượt thời gian' },
      'description': { 'en': 'Classic style that never fades. Stylish jacket for any occasion.', 'vi': 'Phong cách cổ điển không bao giờ lỗi mốt. Phù hợp cho mọi dịp.' },
      'keywords': {
        'en': ['leather jacket', 'vintage fashion', 'classic outerwear'],
        'vi': ['áo khoác da', 'thời trang cổ điển', 'áo khoác']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Mechanical Keyboard RGB',
      'vi': 'Bàn phím cơ RGB'
    },
    'slug': {
      'en': 'mechanical-keyboard-rgb',
      'vi': 'ban-phim-co-rgb'
    },
    'description': {
      'en': '<p>Satisfying clicky switches with mesmerizing RGB lighting.</p>',
      'vi': '<p>Switch clicky thỏa mãn với đèn RGB mê hoặc.</p>'
    },
    'shortDesc': {
      'en': 'High performance gaming keyboard.',
      'vi': 'Bàn phím chơi game hiệu suất cao.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 129,
    'prices': [
      { 'k': 'agency', 'v': 103 },
      { 'k': 'wholesale', 'v': 116 },
      { 'k': 'retail', 'v': 129 }
    ],
    'salePrice': 99,
    'uom': 'pcs',
    'sku': 'TECH-003',
    'categories': [
      'electronics'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'excerpt': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'badge': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'url': 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      },
      {
        'title': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'excerpt': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'badge': { 'en': 'Mechanical Keyboard RGB', 'vi': 'Mechanical Keyboard RGB' },
        'url': 'https://images.unsplash.com/photo-1587829741301-3e4b752a704a?auto=format&fit=crop&w=800&q=80',
        'sort': 2
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Switch',
        'code': 'switch',
        'display_type': 'text',
        'values': [
          { 'label': 'Blue', 'value': 'blue' },
          { 'label': 'Red', 'value': 'red' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'TECH-003-BLUE',
        'stock': 20,
        'basePrice': 129,
        'prices': [{ 'k': 'agency', 'v': 103 }, { 'k': 'wholesale', 'v': 116 }, { 'k': 'retail', 'v': 129 }],
        'attributes': [{ 'k': 'switch', 'v': 'blue' }],
        'thumbnail': 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'TECH-003-RED',
        'stock': 20,
        'basePrice': 129,
        'prices': [{ 'k': 'agency', 'v': 103 }, { 'k': 'wholesale', 'v': 116 }, { 'k': 'retail', 'v': 129 }],
        'attributes': [{ 'k': 'switch', 'v': 'red' }],
        'thumbnail': 'https://images.unsplash.com/photo-1587829741301-3e4b752a704a?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 40,
    'seo': {
      'title': { 'en': 'Mechanical Keyboard RGB - Precision Gaming', 'vi': 'Bàn phím cơ RGB - Độ chính xác cao' },
      'description': { 'en': 'Satisfying clicky switches with mesmerizing RGB lighting for high performance gaming.', 'vi': 'Switch clicky thỏa mãn với đèn RGB mê hoặc cho hiệu suất chơi game cao.' },
      'keywords': {
        'en': ['mechanical keyboard', 'gaming gear', 'rgb lighting'],
        'vi': ['bàn phím cơ', 'đồ chơi game', 'đèn rgb']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Running Shoes',
      'vi': 'Giày chạy bộ'
    },
    'slug': {
      'en': 'running-shoes',
      'vi': 'giay-chay-bo'
    },
    'description': {
      'en': '<p>Lightweight and durable. Go the extra mile.</p>',
      'vi': '<p>Nhẹ và bền. Chạy thêm dặm nữa.</p>'
    },
    'shortDesc': {
      'en': 'Athletic footwear without compromise.',
      'vi': 'Giày thể thao không thỏa hiệp.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 89,
    'prices': [
      { 'k': 'agency', 'v': 71 },
      { 'k': 'wholesale', 'v': 80 },
      { 'k': 'retail', 'v': 89 }
    ],
    'uom': 'pcs',
    'sku': 'SHOE-001',
    'categories': [
      'sports-outdoors'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Running Shoes', 'vi': 'Running Shoes' },
        'excerpt': { 'en': 'Running Shoes', 'vi': 'Running Shoes' },
        'badge': { 'en': 'Running Shoes', 'vi': 'Running Shoes' },
        'url': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Size',
        'code': 'size',
        'display_type': 'text',
        'values': [
          { 'label': '7', 'value': '7' },
          { 'label': '8', 'value': '8' },
          { 'label': '9', 'value': '9' },
          { 'label': '10', 'value': '10' },
          { 'label': '11', 'value': '11' }
        ]
      }
    ],
    'variants': [
      { 'sku': 'SHOE-001-7', 'stock': 10, 'basePrice': 89, 'prices': [{ 'k': 'agency', 'v': 71 }, { 'k': 'wholesale', 'v': 80 }, { 'k': 'retail', 'v': 89 }], 'attributes': [{ 'k': 'size', 'v': '7' }], 'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'SHOE-001-8', 'stock': 10, 'basePrice': 89, 'prices': [{ 'k': 'agency', 'v': 71 }, { 'k': 'wholesale', 'v': 80 }, { 'k': 'retail', 'v': 89 }], 'attributes': [{ 'k': 'size', 'v': '8' }], 'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'SHOE-001-9', 'stock': 15, 'basePrice': 89, 'prices': [{ 'k': 'agency', 'v': 71 }, { 'k': 'wholesale', 'v': 80 }, { 'k': 'retail', 'v': 89 }], 'attributes': [{ 'k': 'size', 'v': '9' }], 'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'SHOE-001-10', 'stock': 15, 'basePrice': 89, 'prices': [{ 'k': 'agency', 'v': 71 }, { 'k': 'wholesale', 'v': 80 }, { 'k': 'retail', 'v': 89 }], 'attributes': [{ 'k': 'size', 'v': '10' }], 'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'SHOE-001-11', 'stock': 10, 'basePrice': 89, 'prices': [{ 'k': 'agency', 'v': 71 }, { 'k': 'wholesale', 'v': 80 }, { 'k': 'retail', 'v': 89 }], 'attributes': [{ 'k': 'size', 'v': '11' }], 'thumbnail': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80' }
    ],
    'stock': 60,
    'seo': {
      'title': { 'en': 'Running Shoes - Lightweight Performance', 'vi': 'Giày chạy bộ - Hiệu suất siêu nhẹ' },
      'description': { 'en': 'Lightweight and durable athletic footwear designed for maximum performance.', 'vi': 'Giày thể thao nhẹ và bền được thiết kế cho hiệu suất tối đa.' },
      'keywords': {
        'en': ['running shoes', 'athletic footwear', 'sport performance'],
        'vi': ['giày chạy bộ', 'giày thể thao', 'hiệu suất']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Minimalist Backpack',
      'vi': 'Balo tối giản'
    },
    'slug': {
      'en': 'minimalist-backpack',
      'vi': 'balo-toi-gian'
    },
    'description': {
      'en': '<p>Carry your essentials in style. Water resistant fabric.</p>',
      'vi': '<p>Mang theo vật dụng cần thiết thật phong cách. Vải chống nước.</p>'
    },
    'shortDesc': {
      'en': 'Sleek backpack for urban commuters.',
      'vi': 'Balo kiểu dáng đẹp cho người đi làm.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 59,
    'prices': [
      { 'k': 'agency', 'v': 47 },
      { 'k': 'wholesale', 'v': 53 },
      { 'k': 'retail', 'v': 59 }
    ],
    'uom': 'pcs',
    'sku': 'ACC-001',
    'categories': [
      'sports-outdoors'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Minimalist Backpack', 'vi': 'Minimalist Backpack' },
        'excerpt': { 'en': 'Minimalist Backpack', 'vi': 'Minimalist Backpack' },
        'badge': { 'en': 'Minimalist Backpack', 'vi': 'Minimalist Backpack' },
        'url': 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      }
    ],
    'attributes': [],
    'options': [],
    'stock': 80,
    'seo': {
      'title': { 'en': 'Minimalist Backpack - Sleek & Water Resistant', 'vi': 'Balo tối giản - Tinh tế & Chống nước' },
      'description': { 'en': 'Carry your essentials in style with this sleek, water-resistant urban backpack.', 'vi': 'Mang theo vật dụng tinh tế với balo đô thị kiểu dáng đẹp và chống nước.' },
      'keywords': {
        'en': ['backpack', 'travel bag', 'minimalist accessory'],
        'vi': ['balo', 'túi du lịch', 'phụ kiện tối giản']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Smart Home Speaker',
      'vi': 'Loa thông minh gia đình'
    },
    'slug': {
      'en': 'smart-home-speaker',
      'vi': 'loa-thong-minh-gia-dinh'
    },
    'description': {
      'en': '<p>Voice controlled assistant for your home.</p>',
      'vi': '<p>Trợ lý điều khiển bằng giọng nói cho ngôi nhà của bạn.</p>'
    },
    'shortDesc': {
      'en': 'AI-powered speaker with great sound.',
      'vi': 'Loa tích hợp AI với âm thanh tuyệt vời.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 79,
    'prices': [
      { 'k': 'agency', 'v': 63 },
      { 'k': 'wholesale', 'v': 71 },
      { 'k': 'retail', 'v': 79 }
    ],
    'uom': 'pcs',
    'sku': 'TECH-004',
    'categories': [
      'electronics'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1752955471067-294a5de5bf48?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    'gallery': [
      {
        'title': { 'en': 'Smart Home Speaker', 'vi': 'Smart Home Speaker' },
        'excerpt': { 'en': 'Smart Home Speaker', 'vi': 'Smart Home Speaker' },
        'badge': { 'en': 'Smart Home Speaker', 'vi': 'Smart Home Speaker' },
        'url': 'https://images.unsplash.com/photo-1752955471067-294a5de5bf48?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
        'sort': 1
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'White', 'value': 'white' },
          { 'label': 'Charcoal', 'value': 'charcoal' }
        ]
      }
    ],
    'variants': [
      { 'sku': 'TECH-004-WHITE', 'stock': 50, 'basePrice': 79, 'prices': [{ 'k': 'agency', 'v': 63 }, { 'k': 'wholesale', 'v': 71 }, { 'k': 'retail', 'v': 79 }], 'attributes': [{ 'k': 'color', 'v': 'white' }], 'thumbnail': 'https://images.unsplash.com/photo-1752955471067-294a5de5bf48?q=80&w=1170&auto=format&fit=crop' },
      { 'sku': 'TECH-004-CHARCOAL', 'stock': 50, 'basePrice': 79, 'prices': [{ 'k': 'agency', 'v': 63 }, { 'k': 'wholesale', 'v': 71 }, { 'k': 'retail', 'v': 79 }], 'attributes': [{ 'k': 'color', 'v': 'charcoal' }], 'thumbnail': 'https://images.unsplash.com/photo-1752955471067-294a5de5bf48?q=80&w=1170&auto=format&fit=crop' }
    ],
    'stock': 100,
    'seo': {
      'title': { 'en': 'Smart Home Speaker - AI Voice Assistant', 'vi': 'Loa thông minh gia đình - Trợ lý giọng nói AI' },
      'description': { 'en': 'Voice controlled assistant for your home with premium sound quality.', 'vi': 'Trợ lý điều khiển bằng giọng nói cho ngôi nhà với chất lượng âm thanh cao cấp.' },
      'keywords': {
        'en': ['smart speaker', 'ai assistant', 'home audio'],
        'vi': ['loa thông minh', 'trợ lý ảo', 'âm thanh gia đình']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Denim Jeans Classic',
      'vi': 'Quần Jeans Denim Cổ điển'
    },
    'slug': {
      'en': 'denim-jeans-classic',
      'vi': 'quan-jeans-denim-co-dien'
    },
    'description': {
      'en': '<p>Rugged and comfortable. A wardrobe staple.</p>',
      'vi': '<p>Bền bỉ và thoải mái. Một món đồ cơ bản trong tủ quần áo.</p>'
    },
    'shortDesc': {
      'en': 'Authentic denim jeans.',
      'vi': 'Quần jeans denim đích thực.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 49,
    'prices': [
      { 'k': 'agency', 'v': 39 },
      { 'k': 'wholesale', 'v': 44 },
      { 'k': 'retail', 'v': 49 }
    ],
    'uom': 'pcs',
    'sku': 'CLOTH-003',
    'categories': [
      'clothing'
    ],
    'thumbnail': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'Denim Jeans Classic', 'vi': 'Denim Jeans Classic' },
        'excerpt': { 'en': 'Denim Jeans Classic', 'vi': 'Denim Jeans Classic' },
        'badge': { 'en': 'Denim Jeans Classic', 'vi': 'Denim Jeans Classic' },
        'url': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      }
    ],
    'attributes': [],
    'options': [
      {
        'title': 'Size',
        'code': 'size',
        'display_type': 'text',
        'values': [
          { 'label': '30', 'value': '30' },
          { 'label': '32', 'value': '32' },
          { 'label': '34', 'value': '34' },
          { 'label': '36', 'value': '36' }
        ]
      }
    ],
    'variants': [
      { 'sku': 'CLOTH-003-30', 'stock': 30, 'basePrice': 49, 'prices': [{ 'k': 'agency', 'v': 39 }, { 'k': 'wholesale', 'v': 44 }, { 'k': 'retail', 'v': 49 }], 'attributes': [{ 'k': 'size', 'v': '30' }], 'thumbnail': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-003-32', 'stock': 30, 'basePrice': 49, 'prices': [{ 'k': 'agency', 'v': 39 }, { 'k': 'wholesale', 'v': 44 }, { 'k': 'retail', 'v': 49 }], 'attributes': [{ 'k': 'size', 'v': '32' }], 'thumbnail': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-003-34', 'stock': 30, 'basePrice': 49, 'prices': [{ 'k': 'agency', 'v': 39 }, { 'k': 'wholesale', 'v': 44 }, { 'k': 'retail', 'v': 49 }], 'attributes': [{ 'k': 'size', 'v': '34' }], 'thumbnail': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80' },
      { 'sku': 'CLOTH-003-36', 'stock': 30, 'basePrice': 49, 'prices': [{ 'k': 'agency', 'v': 39 }, { 'k': 'wholesale', 'v': 44 }, { 'k': 'retail', 'v': 49 }], 'attributes': [{ 'k': 'size', 'v': '36' }], 'thumbnail': 'https://images.unsplash.com/photo-1542272454315-4c01d7abdf4a?auto=format&fit=crop&w=800&q=80' }
    ],
    'stock': 120,
    'seo': {
      'title': { 'en': 'Denim Jeans Classic - Rugged & Comfortable', 'vi': 'Quần Jeans Denim Cổ điển - Bền bỉ & Thoải mái' },
      'description': { 'en': 'Rugged and comfortable denim jeans. A wardrobe staple that never goes out of style.', 'vi': 'Quần jeans denim bền bỉ và thoải mái. Một món đồ thiết yếu không bao giờ lỗi mốt.' },
      'keywords': {
        'en': ['denim jeans', 'classic pants', 'durable clothing'],
        'vi': ['quần jeans', 'quần denim', 'thời trang cơ bản']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'UltraWide 34\' Monitor',
      'vi': 'Màn hình UltraWide 34 inch'
    },
    'slug': {
      'en': 'ultrawide-34-monitor',
      'vi': 'man-hinh-ultrawide-34-inch'
    },
    'description': {
      'en': '<p>Immersive viewing experience with 21:9 aspect ratio.</p>',
      'vi': '<p>Trải nghiệm hình ảnh sống động với tỷ lệ khung hình 21:9.</p>'
    },
    'shortDesc': {
      'en': 'Productivity powerhouse.',
      'vi': 'Công cụ đắc lực cho năng suất.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 450,
    'prices': [
      { 'k': 'agency', 'v': 360 },
      { 'k': 'wholesale', 'v': 405 },
      { 'k': 'retail', 'v': 450 }
    ],
    'uom': 'pcs',
    'sku': 'TECH-MON-001',
    'categories': ['electronics'],
    'thumbnail': 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80',
    'gallery': [
      {
        'title': { 'en': 'UltraWide Monitor', 'vi': 'UltraWide Monitor' },
        'excerpt': { 'en': 'UltraWide Monitor', 'vi': 'UltraWide Monitor' },
        'badge': { 'en': 'UltraWide Monitor', 'vi': 'UltraWide Monitor' },
        'url': 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80',
        'sort': 1
      }
    ],
    'attributes': [
      { 'k': 'Resolution', 'v': '3440 x 1440' },
      { 'k': 'Refresh Rate', 'v': '144Hz' },
      { 'k': 'Panel', 'v': 'IPS' }
    ],
    'options': [],
    'stock': 15,
    'shipping': {
      'weight': 8500,
      'length': 82,
      'width': 36,
      'height': 15
    },
    'barcode': '8930001234567',
    'seo': {
      'title': { 'en': 'UltraWide 34 Monitor - Immersive Viewing', 'vi': 'Màn hình UltraWide 34 inch - Trải nghiệm sống động' },
      'description': { 'en': 'Immersive viewing experience with 21:9 aspect ratio. Productivity powerhouse for professionals.', 'vi': 'Trải nghiệm hình ảnh sống động với tỷ lệ 21:9. Công cụ đắc lực cho công việc chuyên nghiệp.' },
      'keywords': {
        'en': ['ultrawide monitor', '34 inch screen', 'productivity display'],
        'vi': ['màn hình siêu rộng', 'màn hình 34 inch', 'thiết bị văn phòng']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Smartphone Galaxy Pro',
      'vi': 'Điện thoại Galaxy Pro'
    },
    'slug': {
      'en': 'smartphone-galaxy-pro',
      'vi': 'dien-thoai-galaxy-pro'
    },
    'description': {
      'en': '<p>Top tier performance and camera.</p>',
      'vi': '<p>Hiệu năng và camera hàng đầu.</p>'
    },
    'shortDesc': {
      'en': 'Flagship smartphone.',
      'vi': 'Điện thoại cao cấp.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 1200,
    'prices': [
      { 'k': 'agency', 'v': 960 },
      { 'k': 'wholesale', 'v': 1080 },
      { 'k': 'retail', 'v': 1200 }
    ],
    'uom': 'pcs',
    'sku': 'PHONE-PRO-MAX',
    'categories': ['electronics'],
    'thumbnail': 'https://images.unsplash.com/photo-1657731739178-18018dc42854?q=80&w=1332&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    'gallery': [
      {
        'title': { 'en': 'Smartphone Galaxy Pro', 'vi': 'Smartphone Galaxy Pro' },
        'excerpt': { 'en': 'Smartphone Galaxy Pro', 'vi': 'Smartphone Galaxy Pro' },
        'badge': { 'en': 'Smartphone Galaxy Pro', 'vi': 'Smartphone Galaxy Pro' },
        'url': 'https://images.unsplash.com/photo-1657731739178-18018dc42854?q=80&w=1332&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
        'sort': 1
      }
    ],
    'attributes': [
      { 'k': 'Processor', 'v': 'Snapdragon 8 Gen 3' },
      { 'k': 'RAM', 'v': '12GB' },
      { 'k': 'Storage', 'v': '256GB' }
    ],
    'options': [],
    'stock': 50,
    'hasImei': true,
    'imeiItems': [
      { 'code': '354890000000001', 'status': 'available' },
      { 'code': '354890000000002', 'status': 'available' },
      { 'code': '354890000000003', 'status': 'sold' }
    ],
    'shipping': {
      'weight': 250,
      'length': 16,
      'width': 8,
      'height': 1
    },
    'seo': {
      'title': { 'en': 'Smartphone Galaxy Pro - Flagship Performance', 'vi': 'Điện thoại Galaxy Pro - Hiệu năng đỉnh cao' },
      'description': { 'en': 'Top tier performance and camera. Flagship smartphone for ultimate productivity.', 'vi': 'Hiệu năng và camera hàng đầu. Điện thoại cao cấp cho năng suất tối ưu.' },
      'keywords': {
        'en': ['smartphone', 'android galaxy', 'flagship phone'],
        'vi': ['điện thoại thông minh', 'android pro', 'galaxy cao cấp']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Organic Facial Serum',
      'vi': 'Serum dưỡng da hữu cơ'
    },
    'slug': {
      'en': 'organic-facial-serum',
      'vi': 'serum-duong-da-huu-co'
    },
    'description': {
      'en': '<p>Pure organic ingredients for glowing skin.</p>',
      'vi': '<p>Thành phần hữu cơ tinh khiết cho làn da rạng rỡ.</p>'
    },
    'shortDesc': {
      'en': 'Natural skincare solution.',
      'vi': 'Giải pháp chăm sóc da tự nhiên.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 45,
    'prices': [
      { 'k': 'agency', 'v': 36 },
      { 'k': 'retail', 'v': 45 }
    ],
    'uom': 'bottle',
    'sku': 'BEAUTY-001',
    'categories': ['beauty-health'],
    'thumbnail': 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
    'stock': 120,
    'seo': {
      'title': { 'en': 'Organic Facial Serum - Natural Glow', 'vi': 'Serum dưỡng da hữu cơ - Rạng rỡ tự nhiên' },
      'description': { 'en': 'Pure organic ingredients for glowing skin. Natural skincare solution for all skin types.', 'vi': 'Thành phần hữu cơ tinh khiết cho làn da rạng rỡ. Giải pháp chăm sóc da tự nhiên.' },
      'keywords': {
        'en': ['skincare', 'organic serum', 'natural beauty'],
        'vi': ['chăm sóc da', 'serum hữu cơ', 'làm đẹp tự nhiên']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Wooden Building Blocks',
      'vi': 'Bộ xếp hình khối bằng gỗ'
    },
    'slug': {
      'en': 'wooden-building-blocks',
      'vi': 'bo-xep-hinh-khoi-bang-go'
    },
    'description': {
      'en': '<p>Classic educational toy for creative kids.</p>',
      'vi': '<p>Đồ chơi giáo dục cổ điển cho trẻ em sáng tạo.</p>'
    },
    'shortDesc': {
      'en': 'Sustainable wooden toys.',
      'vi': 'Đồ chơi gỗ bền vững.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 35,
    'prices': [
      { 'k': 'agency', 'v': 28 },
      { 'k': 'retail', 'v': 35 }
    ],
    'uom': 'set',
    'sku': 'TOY-001',
    'categories': ['toys-games'],
    'thumbnail': 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=800&q=80',
    'stock': 45,
    'seo': {
      'title': { 'en': 'Wooden Building Blocks - Creative Learning', 'vi': 'Bộ xếp hình khối bằng gỗ - Học tập sáng tạo' },
      'description': { 'en': 'Classic educational toy for creative kids. Sustainable wooden toys for early development.', 'vi': 'Đồ chơi giáo dục cổ điển cho trẻ em sáng tạo. Đồ chơi gỗ bền vững cho sự phát triển.' },
      'keywords': {
        'en': ['toys', 'wooden blocks', 'educational toys'],
        'vi': ['đồ chơi gỗ', 'xếp hình', 'đồ chơi giáo dục']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Specialty Arabica Coffee Beans',
      'vi': 'Cà phê hạt Arabica đặc sản'
    },
    'slug': {
      'en': 'specialty-arabica-coffee-beans',
      'vi': 'ca-phe-hat-arabica-dac-san'
    },
    'description': {
      'en': '<p>Freshly roasted specialty coffee beans from Dalat. Medium roast with chocolate notes.</p>',
      'vi': '<p>Cà phê hạt đặc sản rang mới từ Đà Lạt. Rang vừa với hương vị sô cô la.</p>'
    },
    'shortDesc': {
      'en': 'Premium Dalat coffee beans.',
      'vi': 'Cà phê hạt Đà Lạt cao cấp.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 15,
    'prices': [
      { 'k': 'agency', 'v': 12 },
      { 'k': 'wholesale', 'v': 13.5 },
      { 'k': 'retail', 'v': 15 }
    ],
    'uom': 'bag',
    'sku': 'FOOD-COFFEE-01',
    'categories': ['food-beverages'],
    'thumbnail': 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=800&q=80',
    'stock': 100,
    'seo': {
      'title': { 'en': 'Specialty Arabica Coffee Beans - Dalat Premium', 'vi': 'Cà phê hạt Arabica đặc sản - Đà Lạt cao cấp' },
      'description': { 'en': 'Freshly roasted specialty coffee beans from Dalat. Medium roast with chocolate notes.', 'vi': 'Cà phê đặc sản rang mới từ Đà Lạt. Rang vừa với hương vị sô cô la đặc trưng.' },
      'keywords': {
        'en': ['coffee beans', 'arabica dalat', 'specialty coffee'],
        'vi': ['cà phê hạt', 'arabica đà lạt', 'cà phê đặc sản']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Classic Fountain Pen',
      'vi': 'Bút máy cổ điển'
    },
    'slug': {
      'en': 'classic-fountain-pen',
      'vi': 'but-may-co-dien'
    },
    'description': {
      'en': '<p>Elegant fountain pen with smooth ink flow. Perfect for calligraphy and signing.</p>',
      'vi': '<p>Bút máy sang trọng với dòng mực mượt mà. Hoàn hảo cho thư pháp và ký tên.</p>'
    },
    'shortDesc': {
      'en': 'Elegant writing instrument.',
      'vi': 'Dụng cụ viết lách sang trọng.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 45,
    'prices': [
      { 'k': 'agency', 'v': 36 },
      { 'k': 'wholesale', 'v': 40 },
      { 'k': 'retail', 'v': 45 }
    ],
    'uom': 'pcs',
    'sku': 'BOOK-PEN-01',
    'categories': ['books-stationery'],
    'thumbnail': 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80',
    'options': [
      {
        'title': 'Color',
        'code': 'color',
        'display_type': 'text',
        'values': [
          { 'label': 'Black Gold', 'value': 'black-gold' },
          { 'label': 'Blue Silver', 'value': 'blue-silver' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'BOOK-PEN-01-BG',
        'stock': 20,
        'basePrice': 45,
        'prices': [{ 'k': 'agency', 'v': 36 }, { 'k': 'wholesale', 'v': 40 }, { 'k': 'retail', 'v': 45 }],
        'attributes': [{ 'k': 'color', 'v': 'black-gold' }],
        'thumbnail': 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'BOOK-PEN-01-BS',
        'stock': 20,
        'basePrice': 45,
        'prices': [{ 'k': 'agency', 'v': 36 }, { 'k': 'wholesale', 'v': 40 }, { 'k': 'retail', 'v': 45 }],
        'attributes': [{ 'k': 'color', 'v': 'blue-silver' }],
        'thumbnail': 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 40,
    'seo': {
      'title': { 'en': 'Classic Fountain Pen - Elegant Writing', 'vi': 'Bút máy cổ điển - Nét bút sang trọng' },
      'description': { 'en': 'Elegant fountain pen with smooth ink flow. Perfect for calligraphy and signing.', 'vi': 'Bút máy sang trọng với dòng mực mượt mà. Hoàn hảo cho thư pháp và ký tên.' },
      'keywords': {
        'en': ['fountain pen', 'stationery', 'writing instrument'],
        'vi': ['bút máy', 'văn phòng phẩm', 'bút ký']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': '4K Dash Camera for Cars',
      'vi': 'Camera hành trình 4K cho ô tô'
    },
    'slug': {
      'en': '4k-dash-camera-for-cars',
      'vi': 'camera-hanh-trinh-4k-cho-o-to'
    },
    'description': {
      'en': '<p>High-resolution dashboard camera with night vision and GPS tracking.</p>',
      'vi': '<p>Camera hành trình độ phân giải cao với tầm nhìn ban đêm và định vị GPS.</p>'
    },
    'shortDesc': {
      'en': 'Advanced car safety camera.',
      'vi': 'Camera an toàn ô tô tiên tiến.'
    },
    'type': 'simple',
    'status': 'published',
    'basePrice': 120,
    'prices': [
      { 'k': 'agency', 'v': 96 },
      { 'k': 'wholesale', 'v': 108 },
      { 'k': 'retail', 'v': 120 }
    ],
    'uom': 'set',
    'sku': 'AUTO-CAM-01',
    'categories': ['automotive'],
    'thumbnail': 'https://images.unsplash.com/photo-1549490349-8643362247b5?auto=format&fit=crop&w=800&q=80',
    'stock': 30,
    'seo': {
      'title': { 'en': '4K Dash Camera for Cars - Advanced Safety', 'vi': 'Camera hành trình 4K cho ô tô - An toàn tiên tiến' },
      'description': { 'en': 'High-resolution dashboard camera with night vision and GPS tracking for car safety.', 'vi': 'Camera hành trình độ phân giải cao với tầm nhìn đêm và GPS cho sự an toàn của ô tô.' },
      'keywords': {
        'en': ['dash cam', 'car camera', 'automotive safety'],
        'vi': ['camera hành trình', 'camera ô tô', 'an toàn xe xơi']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  },
  {
    'title': {
      'en': 'Premium Salmon Dog Food',
      'vi': 'Thức ăn hạt cao cấp vị cá hồi cho chó'
    },
    'slug': {
      'en': 'premium-salmon-dog-food',
      'vi': 'thuc-an-cho-ca-hoi-cao-cap'
    },
    'description': {
      'en': '<p>Grain-free recipe with high-quality protein for healthy skin and coat.</p>',
      'vi': '<p>Công thức không ngũ cốc với protein chất lượng cao cho da và lông khỏe mạnh.</p>'
    },
    'shortDesc': {
      'en': 'Nutritious food for adult dogs.',
      'vi': 'Thức ăn dinh dưỡng cho chó trưởng thành.'
    },
    'type': 'variable',
    'status': 'published',
    'basePrice': 30,
    'prices': [
      { 'k': 'agency', 'v': 24 },
      { 'k': 'wholesale', 'v': 27 },
      { 'k': 'retail', 'v': 30 }
    ],
    'uom': 'bag',
    'sku': 'PET-FOOD-01',
    'categories': ['pet-supplies'],
    'thumbnail': 'https://plus.unsplash.com/premium_photo-1723489388483-eb3b235acaf9?q=80&w=1057&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    'options': [
      {
        'title': 'Weight',
        'code': 'weight',
        'display_type': 'text',
        'values': [
          { 'label': '2kg', 'value': '2kg' },
          { 'label': '10kg', 'value': '10kg' }
        ]
      }
    ],
    'variants': [
      {
        'sku': 'PET-FOOD-01-2KG',
        'stock': 50,
        'basePrice': 30,
        'prices': [{ 'k': 'agency', 'v': 24 }, { 'k': 'wholesale', 'v': 27 }, { 'k': 'retail', 'v': 30 }],
        'attributes': [{ 'k': 'weight', 'v': '2kg' }],
        'thumbnail': 'https://images.unsplash.com/photo-1589924691106-073b62f5f142?auto=format&fit=crop&w=800&q=80'
      },
      {
        'sku': 'PET-FOOD-01-10KG',
        'stock': 20,
        'basePrice': 120,
        'prices': [{ 'k': 'agency', 'v': 96 }, { 'k': 'wholesale', 'v': 100 }, { 'k': 'retail', 'v': 120 }],
        'attributes': [{ 'k': 'weight', 'v': '10kg' }],
        'thumbnail': 'https://images.unsplash.com/photo-1589924691106-073b62f5f142?auto=format&fit=crop&w=800&q=80'
      }
    ],
    'stock': 70,
    'seo': {
      'title': { 'en': 'Premium Salmon Dog Food - Healthy & Nutritious', 'vi': 'Thức ăn hạt cá hồi cho chó - Khỏe mạnh & Dinh dưỡng' },
      'description': { 'en': 'Grain-free recipe with high-quality protein for healthy skin and coat of adult dogs.', 'vi': 'Công thức không ngũ cốc với protein chất lượng cao cho da và lông khỏe mạnh của chó.' },
      'keywords': {
        'en': ['dog food', 'salmon pet food', 'grain-free dog food'],
        'vi': ['thức ăn chó', 'cá hồi thú cưng', 'dinh dưỡng chó']
      },
      'ogType': 'product',
      'robots': 'index, follow'
    }
  }
]

const adjectives = ['Premium', 'Deluxe', 'Compact', 'Portable', 'Professional', 'Essential', 'Modern', 'Vintage', 'Sleek', 'Durable', 'Advanced', 'Smart', 'Eco-friendly', 'Handcrafted', 'Ultimate', 'Luxury', 'Minimalist', 'Innovative', 'Classic', 'Retro', 'Organic', 'Robust', 'Ergonomic', 'Wireless']
const nouns = ['Widget', 'Gadget', 'Tool', 'Device', 'Accessory', 'Kit', 'System', 'Unit', 'Module', 'Component', 'Monitor', 'Chair', 'Desk', 'Lamp', 'Racket', 'Mat', 'Cream', 'Serum', 'Toy', 'Puzzle', 'Headphones', 'Speaker', 'Watch', 'Camera', 'Lens', 'Bag', 'Shoes', 'Shirt', 'Table', 'Sofa', 'Keyboard', 'Mouse', 'Printer', 'Drone', 'Controller']
const categorySlugs = ['electronics', 'clothing', 'home-garden', 'sports-outdoors', 'beauty-health', 'toys-games', 'food-beverages', 'books-stationery', 'automotive', 'pet-supplies']
const statuses = ['published', 'published', 'published', 'draft', 'archived']

const generatedItems = Array.from({ length: 50 }).map((_, i) => {
  const seed = i + 100
  const adj = adjectives[seed % adjectives.length]!
  const noun = nouns[seed % nouns.length]!
  const cat = categorySlugs[seed % categorySlugs.length]!
  const price = 10 + (seed * 5) % 990

  return {
    title: {
      en: `${adj} ${noun} ${seed}`,
      vi: `${noun} ${adj} ${seed}`
    },
    slug: {
      en: `${adj.toLowerCase()}-${noun.toLowerCase()}-${seed}`,
      vi: `${noun.toLowerCase()}-${adj.toLowerCase()}-${seed}`
    },
    description: {
      en: `<p>This is a <strong>${adj}</strong> quality ${noun}. Great for daily use.</p>`,
      vi: `<p>Đây là ${noun} chất lượng <strong>${adj}</strong>. Tuyệt vời cho sử dụng hàng ngày.</p>`
    },
    shortDesc: {
      en: `${adj} ${noun} for you.`,
      vi: `${noun} ${adj} dành cho bạn.`
    },
    type: seed % 5 === 0 ? 'variable' : 'simple',
    status: statuses[seed % statuses.length]!,
    basePrice: price,
    prices: [
      { k: 'agency', v: Math.round(price * 0.8) },
      { k: 'wholesale', v: Math.round(price * 0.9) },
      { k: 'retail', v: price }
    ],
    salePrice: seed % 7 === 0 ? price * 0.8 : undefined,
    'uom': 'pcs',
    sku: `GEN-${cat.toUpperCase().substring(0, 3)}-${seed}`,
    categories: [cat],
    thumbnail: `https://loremflickr.com/800/800/${cat},${noun}?lock=${seed}`,
    gallery: [
      {
        title: { 'en': `${adj} ${noun} View 1`, 'vi': `${noun} ${adj} View 1` },
        excerpt: { 'en': `${adj} ${noun} View 1`, 'vi': `${noun} ${adj} View 1` },
        badge: { 'en': `${adj} ${noun} View 1`, 'vi': `${noun} ${adj} View 1` },
        url: `https://loremflickr.com/800/800/${cat},${noun}?lock=${seed}`,
        sort: 1
      },
      {
        title: { 'en': `${adj} ${noun} View 2`, 'vi': `${noun} ${adj} View 2` },
        excerpt: { 'en': `${adj} ${noun} View 2`, 'vi': `${noun} ${adj} View 2` },
        badge: { 'en': `${adj} ${noun} View 2`, 'vi': `${noun} ${adj} View 2` },
        url: `https://loremflickr.com/800/800/${cat},${noun}?lock=${seed + 1000}`,
        sort: 2
      }
    ],
    variants: seed % 5 === 0 ? [
      {
        sku: `GEN-${cat.toUpperCase().substring(0, 3)}-${seed}-A`,
        stock: 10,
        basePrice: price,
        prices: [
          { k: 'agency', v: Math.round(price * 0.8) },
          { k: 'wholesale', v: Math.round(price * 0.9) },
          { k: 'retail', v: price }
        ],
        attributes: [{ k: 'option', v: 'a' }],
        thumbnail: `https://loremflickr.com/800/800/${cat},${noun}?lock=${seed}`
      },
      {
        sku: `GEN-${cat.toUpperCase().substring(0, 3)}-${seed}-B`,
        stock: 10,
        basePrice: price,
        prices: [
          { k: 'agency', v: Math.round(price * 0.8) },
          { k: 'wholesale', v: Math.round(price * 0.9) },
          { k: 'retail', v: price }
        ],
        attributes: [{ k: 'option', v: 'b' }],
        thumbnail: `https://loremflickr.com/800/800/${cat},${noun}?lock=${seed + 500}`
      }
    ] : [],
    stock: seed % 4 === 0 ? 0 : 10 + (seed % 90),
    attributes: seed % 2 === 0 ? [
      { k: 'Material', v: 'Synthetic' },
      { k: 'Origin', v: 'Imported' }
    ] : [],
    options: seed % 5 === 0 ? [
      {
        title: 'Option',
        code: 'option',
        display_type: 'text',
        values: [
          { label: 'Type A', value: 'a' },
          { label: 'Type B', value: 'b' }
        ]
      }
    ] : [],
    seo: {
      title: {
        en: `${adj} ${noun} - Premium Quality ${noun}`,
        vi: `${adj} ${noun} - ${noun} chất lượng cao cấp`
      },
      description: {
        en: `Get the best deals on ${adj} ${noun}. High quality materials and modern design for everyday use.`,
        vi: `Mua ${adj} ${noun} với giá tốt nhất. Chất liệu cao cấp và thiết kế hiện đại cho sử dụng hàng ngày.`
      },
      keywords: {
        en: [noun.toLowerCase(), cat, 'sale', adj.toLowerCase()],
        vi: [noun.toLowerCase(), 'khuyến mãi', adj.toLowerCase()]
      },
      ogType: 'product',
      robots: 'index, follow'
    },
    shipping: {
      weight: 100 + (seed % 1000),
      length: 10 + (seed % 50),
      width: 10 + (seed % 30),
      height: 5 + (seed % 20)
    },
    views: Math.floor(Math.random() * 2000),
    sales: Math.floor(Math.random() * 200),
    display: {
      priority: seed % 20 === 0 ? 1 : 0,
      flags: seed % 10 === 0 ? ['featured'] : (seed % 15 === 0 ? ['hot'] : []),
      showOnHome: true
    }
  }
})

export default [...manualItems, ...generatedItems]
