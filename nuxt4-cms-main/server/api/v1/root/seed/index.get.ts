export default defineEventHandler(async (event) => {
  // Simple list of available seed modules
  const modules = [
    { code: 'system-configs', label: 'System Configs' },
    { code: 'routes', label: 'Routes' },
    { code: 'roles', label: 'Roles' },
    { code: 'users', label: 'Users' },
    { code: 'keywords', label: 'Keywords & Tags' },
    { code: 'customer-segments', label: 'Customer Segments' },
    { code: 'attributes', label: 'Attributes' },
    { code: 'item-categories', label: 'Item Categories' },
    { code: 'content-categories', label: 'Content Categories' },
    { code: 'posts', label: 'Posts' },
    { code: 'pages', label: 'Pages' },
    { code: 'items', label: 'Items & Inventory' },
    { code: 'warehouses', label: 'Warehouses' },
    { code: 'suppliers', label: 'Suppliers' },
    { code: 'purchase-orders', label: 'Purchase Orders' },
    { code: 'customers', label: 'Customers' },
    { code: 'orders', label: 'Orders' }
  ]

  return {
    success: true,
    data: modules
  }
})
