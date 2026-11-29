export default [
  {
    code: 'ROOT',
    title: 'Super Root',
    description: 'Quyền cao nhất, toàn quyền truy cập và cấu hình hệ thống',
    permissions: ['*'],
    isDefault: false,
    color: '#ef4444',
    icon: 'i-lucide-shield-alert',
    types: ['system', 'staff', 'hr'],
    sort: 1
  },
  {
    code: 'ADMIN',
    title: 'Quản trị viên',
    description: 'Quản trị viên có toàn quyền quản lý các phân hệ nghiệp vụ',
    permissions: [
      '/api/v1/admin/attributes',
      '/api/v1/admin/commerce',
      '/api/v1/admin/content',
      '/api/v1/admin/dashboard',
      '/api/v1/admin/finance',
      '/api/v1/admin/hr',
      '/api/v1/admin/inventory',
      '/api/v1/admin/keywords',
      '/api/v1/admin/media',
      '/api/v1/admin/menu',
      '/api/v1/admin/notifications',
      '/api/v1/admin/products',
      '/api/v1/admin/settings',
      '/api/v1/admin/settings/mail',
      '/api/v1/admin/system/config',
      '/api/v1/admin/system/data',
      '/api/v1/admin/system/roles',
      'POST:/api/v1/admin/system/routes/list',
      'GET:/api/v1/admin/system/routes',
      '/api/v1/admin/system/users',
      '/api/v1/admin/system/import'
    ],
    isDefault: false,
    color: '#3b82f6',
    icon: 'i-lucide-shield-check',
    types: ['system', 'staff', 'hr'],
    sort: 2
  },
  {
    code: 'MANAGER',
    title: 'Quản lý vận hành',
    description: 'Quản lý điều hành các hoạt động kinh doanh, sản phẩm và nội dung',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/content/posts',
      '/api/v1/admin/content/pages',
      '/api/v1/admin/content/categories',
      '/api/v1/admin/commerce',
      '/api/v1/admin/products',
      '/api/v1/admin/inventory',
      '/api/v1/admin/finance',
      '/api/v1/admin/hr',
      '/api/v1/admin/keywords',
      '/api/v1/admin/attributes',
      '/api/v1/admin/media'
    ],
    isDefault: false,
    color: '#8b5cf6',
    icon: 'i-lucide-user-cog',
    types: ['system', 'staff', 'hr'],
    sort: 3
  },
  // Group Content
  {
    code: 'CONTENT_APPROVER',
    title: 'Duyệt nội dung',
    description: 'Kiểm duyệt bài viết, phê duyệt và xuất bản nội dung lên website',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/content/posts',
      '/api/v1/admin/content/pages',
      '/api/v1/admin/content/categories',
      'POST:/api/v1/admin/keywords/list',
      'POST:/api/v1/admin/attributes/list',
      '/api/v1/admin/media'
    ],
    isDefault: false,
    color: '#06b6d4',
    icon: 'i-lucide-check-square',
    types: ['staff'],
    sort: 4
  },
  {
    code: 'CONTENT_EDITOR',
    title: 'Quản lý chỉnh sửa',
    description: 'Biên tập viên, chỉnh sửa bài viết của mọi thành viên và quản lý chuyên mục',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/content/posts',
      '/api/v1/admin/content/pages',
      '/api/v1/admin/content/categories',
      '/api/v1/admin/keywords',
      '/api/v1/admin/attributes',
      '/api/v1/admin/media'
    ],
    isDefault: false,
    color: '#f59e0b',
    icon: 'i-lucide-clipboard-edit',
    types: ['staff'],
    sort: 5
  },
  {
    code: 'CONTENT_WRITER',
    title: 'Người viết nội dung',
    description: 'Người viết bài, soạn thảo và quản lý bài viết/nội dung cá nhân',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/content/posts',
      'POST:/api/v1/admin/content/categories/list',
      '/api/v1/admin/content/media',
      '/api/v1/admin/keywords',
      '/api/v1/admin/attributes'
    ],
    isDefault: false,
    color: '#10b981',
    icon: 'i-lucide-pen-line',
    types: ['staff'],
    sort: 6
  },
  // Group Business & Product
  {
    code: 'PRODUCT_MANAGER',
    title: 'Quản lý sản phẩm',
    description: 'Quản lý danh mục sản phẩm, thuộc tính, phân loại và giá bán',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/products',
      'POST:/api/v1/admin/keywords/list',
      'POST:/api/v1/admin/attributes/list',
      '/api/v1/admin/inventory/suppliers',
      'GET:/api/v1/admin/inventory/stock',
      'GET:/api/v1/admin/inventory/warehouses'
    ],
    isDefault: false,
    color: '#ec4899',
    icon: 'i-lucide-package',
    types: ['staff'],
    sort: 7
  },
  {
    code: 'SALES_STAFF',
    title: 'Nhân viên bán hàng',
    description: 'Thực hiện bán hàng tại quầy (POS), quản lý đơn hàng và thông tin khách hàng',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/commerce/pos',
      '/api/v1/admin/commerce/orders',
      '/api/v1/admin/commerce/quotations',
      '/api/v1/admin/commerce/customers',
      '/api/v1/admin/products/items',
      '/api/v1/admin/shipping',
      'GET:/api/v1/admin/inventory/stock',
      'GET:/api/v1/admin/inventory/suppliers'
    ],
    isDefault: false,
    color: '#f97316',
    icon: 'i-lucide-shopping-cart',
    types: ['staff'],
    sort: 8
  },
  // Group Warehouse
  {
    code: 'WAREHOUSE_MANAGER',
    title: 'Quản lý kho',
    description: 'Quản lý nhập xuất tồn, kho bãi, kiểm kê và điều chuyển hàng hóa',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/inventory/purchase-orders',
      '/api/v1/admin/inventory/stock',
      '/api/v1/admin/inventory/warehouses',
      '/api/v1/admin/shipping',
      '/api/v1/admin/settings/shipping',
      '/api/v1/admin/products/items',
      'GET:/api/v1/admin/inventory/suppliers'
    ],
    isDefault: false,
    color: '#64748b',
    icon: 'i-lucide-warehouse',
    types: ['staff'],
    sort: 9
  },
  // Group Finance
  {
    code: 'ACCOUNTANT',
    title: 'Kế toán tài chính',
    description: 'Theo dõi doanh thu, chi phí, công nợ, giao dịch thanh toán và báo cáo tài chính',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/finance',
      '/api/v1/admin/commerce/orders',
      '/api/v1/admin/inventory/purchase-orders',
      '/api/v1/admin/commerce/customers'
    ],
    isDefault: false,
    color: '#14b8a6',
    icon: 'i-lucide-banknote',
    types: ['staff'],
    sort: 10
  },
  // Group Human Resources
  {
    code: 'HR_MANAGER',
    title: 'Quản lý nhân sự',
    description: 'Quản lý tài khoản nhân viên, phân quyền và hoạt động của người dùng hệ thống',
    permissions: [
      '/api/v1/admin/dashboard',
      '/api/v1/admin/hr',
      // '/api/v1/admin/system/users',
      // '/api/v1/admin/system/roles',
      '/api/v1/admin/notifications'
    ],
    isDefault: false,
    color: '#6366f1',
    icon: 'i-lucide-users',
    types: ['hr'],
    sort: 11
  },
  // Other roles
  {
    code: 'CUSTOMER',
    title: 'Khách hàng',
    description: 'Vai trò mặc định cho khách hàng truy cập cổng thông tin B2B',
    permissions: [
      '/api/v1/client',
      '/api/v1/customer/dashboard',
      '/api/v1/customer/items',
      '/api/v1/customer/orders',
      '/api/v1/customer/cart',
      '/api/v1/customer/checkout',
      '/api/v1/customer/quotations',
      'POST:/api/v1/admin/products/categories/list',
      'POST:/api/v1/admin/products/options/list',
      'POST:/api/v1/admin/system/roles/list',
      'POST:/api/v1/admin/keywords/list',
      'POST:/api/v1/admin/attributes/list'
    ],
    isDefault: true,
    color: '#94a3b8',
    icon: 'i-lucide-user',
    types: ['customer'],
    sort: 12
  },
  {
    code: 'SUPPLIER',
    title: 'Nhà cung cấp',
    description: 'Cổng thông tin dành cho nhà cung cấp quản lý mặt hàng và đơn nhập hàng',
    permissions: [
      '/api/v1/supplier/dashboard',
      '/api/v1/supplier/items',
      '/api/v1/admin/inventory/suppliers',
      'POST:/api/v1/admin/system/roles/list',
      'POST:/api/v1/admin/keywords/list',
      'POST:/api/v1/admin/attributes/list',
      'POST:/api/v1/admin/products/categories/list',
      'POST:/api/v1/admin/products/options/list'
    ],
    isDefault: false,
    color: '#0f172a',
    icon: 'i-lucide-truck',
    types: ['supplier'],
    sort: 13
  }
]
