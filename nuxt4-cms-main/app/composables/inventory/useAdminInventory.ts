import { createInventorySchema, stockAdjustmentSchema } from '~~/shared/schemas/inventory'
import { createPurchaseOrderSchema } from '~~/shared/schemas/purchaseOrder'

export const useAdminInventory = () => {
  const { t } = useI18n()
  const toast = useToast()
  const schema = createInventorySchema(t)
  const adjustmentSchema = stockAdjustmentSchema(t)
  const purchaseOrderSchema = createPurchaseOrderSchema(t)

  // State
  const transactions = useState<Models.InventoryTransaction[]>('admin-inventory-transactions', () => [])
  const inventories = useState<Models.Inventory[]>('admin-inventory-levels', () => [])

  // Purchase Order State
  const orders = useState<Models.PurchaseOrder[]>('admin-purchase-orders', () => [])
  const order = useState<Models.PurchaseOrder | null>('admin-purchase-order-detail', () => null)

  const loading = reactive({
    list: false,
    stock: false,
    order: false,
    action: false
  })

  const nextCursor = ref<string | null>(null)
  const stockNextCursor = ref<string | null>(null)
  const poNextCursor = ref<string | null>(null)

  const canLoadMoreTransactions = ref(true)
  const canLoadMoreStock = ref(true)
  const canLoadMoreOrders = ref(true)

  /**
   * Fetch Inventory Transactions (History)
   */
  const fetchTransactions = async (params: any = {}, isRefresh = false) => {
    if (loading.list && !isRefresh) return
    if (!canLoadMoreTransactions.value && !isRefresh) return

    loading.list = true
    try {
      if (isRefresh) {
        transactions.value = []
        nextCursor.value = null
        canLoadMoreTransactions.value = true
      }

      const res: any = await $api('/api/v1/admin/inventory/transactions', {
        method: 'GET',
        params: {
          ...params,
          cursor: nextCursor.value
        }
      })

      if (res.success) {
        if (isRefresh) {
          transactions.value = res.data
        } else {
          transactions.value = [...transactions.value, ...res.data]
        }
        nextCursor.value = res.nextCursor
        canLoadMoreTransactions.value = !!res.nextCursor
      }
      return res
    } catch (error: any) {
      toast.add({ title: t('message.error'), color: 'error' })
      return null
    } finally {
      loading.list = false
    }
  }

  /**
   * Fetch Inventory Levels (Stock)
   */
  const fetchStock = async (params: any = {}, isRefresh = false) => {
    if (loading.stock && !isRefresh) return
    if (!canLoadMoreStock.value && !isRefresh) return

    loading.stock = true
    try {
      if (isRefresh) {
        inventories.value = []
        stockNextCursor.value = null
        canLoadMoreStock.value = true
      }

      const res: any = await $api('/api/v1/admin/inventory/stock', {
        method: 'GET',
        params: {
          ...params,
          cursor: stockNextCursor.value
        }
      })

      if (res.success) {
        const items = res.data
        if (isRefresh) {
          inventories.value = items
        } else {
          inventories.value = [...inventories.value, ...items]
        }
        stockNextCursor.value = res.nextCursor
        canLoadMoreStock.value = !!res.nextCursor
      }
    } catch (error) {
      console.error('Failed to fetch stock levels', error)
    } finally {
      loading.stock = false
    }
  }

  /**
   * Fetch Purchase Orders
   */
  const fetchOrders = async (params: any = {}, isRefresh = false) => {
    // Guard conditions to prevent infinite loading
    if (loading.list && !isRefresh) return
    if (!canLoadMoreOrders.value && !isRefresh) return

    loading.list = true
    try {
      if (isRefresh) {
        orders.value = []
        poNextCursor.value = null
        canLoadMoreOrders.value = true
      }

      const res: any = await $api('/api/v1/admin/inventory/purchase-orders', {
        method: 'GET',
        params: {
          ...params,
          cursor: poNextCursor.value
        }
      })

      if (res.success || res.data) {
        const items = res.data || []
        if (isRefresh) {
          orders.value = items
        } else {
          orders.value = [...orders.value, ...items]
        }
        // Set nextCursor to null if no more data or nextCursor is not provided
        poNextCursor.value = res.nextCursor || null
        canLoadMoreOrders.value = !!res.nextCursor
      } else {
        // If no success and no data, stop pagination
        poNextCursor.value = null
        canLoadMoreOrders.value = false
      }
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      // On error, also stop pagination
      poNextCursor.value = null
    } finally {
      loading.list = false
    }
  }

  /**
   * Fetch Purchase Order Detail
   */
  const fetchOrderDetail = async (id: string) => {
    loading.order = true
    try {
      const res: any = await $api(`/api/v1/admin/inventory/purchase-orders/${id}`)
      order.value = res.data
      return res.data
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return null
    } finally {
      loading.order = false
    }
  }

  /**
   * Create Purchase Order
   */
  const createOrder = async (data: any) => {
    loading.action = true
    try {
      const res: any = await $api('/api/v1/admin/inventory/purchase-orders', {
        method: 'POST',
        body: data
      })
      orders.value.unshift(res.data)
      toast.add({ title: t('inventory.created') })
      return res.data
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return null
    } finally {
      loading.action = false
    }
  }

  /**
   * Update Purchase Order (Generic: Draft Update, Status Actions, Reconciliation)
   */
  const updateOrder = async (id: string, payload: any) => {
    loading.action = true
    try {
      const res: any = await $api(`/api/v1/admin/inventory/purchase-orders/${id}`, {
        method: 'PUT',
        body: payload
      })

      // Update local state if needed
      if (res.data) {
        order.value = res.data // update detail
        const index = orders.value.findIndex(o => o._id === id)
        if (index !== -1) {
          orders.value[index] = res.data
        }
      }

      const action = payload.action
      if (action === 'complete') toast.add({ title: t('inventory.completed') })
      else if (action === 'cancel') toast.add({ title: t('inventory.cancelled') })
      else if (action === 'reconcile') toast.add({ title: t('inventory.reconciled') })
      else toast.add({ title: t('success.update') })

      return res.data
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return null
    } finally {
      loading.action = false
    }
  }

  const deleteOrder = async (id: string) => {
    loading.action = true
    try {
      await $api(`/api/v1/admin/inventory/purchase-orders/${id}`, { method: 'DELETE' })
      orders.value = orders.value.filter(o => o._id !== id)
      toast.add({ title: t('success.delete') })
      return true
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  // Wrappers for specific actions
  const placeOrder = (id: string) => updateOrder(id, { action: 'place_order' })
  const startReceiving = (id: string) => updateOrder(id, { action: 'start_receive' })
  const submitReconcile = (id: string, items: any[], note?: string) => updateOrder(id, { action: 'reconcile', items, note })
  const finalizeOrder = (id: string, note?: string, payment?: any, forceComplete?: boolean) => updateOrder(id, { action: 'complete', note, payment, forceComplete })
  const cancelOrder = (id: string, reason: string) => updateOrder(id, { action: 'cancel', reason })

  /**
   * Receive Goods for PO (Deprecated - Keeping for compatibility if needed, else remove?)
   */
  const receiveGoods = async (poId: string) => {
    // Forward to startReceiving or show error?
    return startReceiving(poId)
  }

  const fetchStockByWarehouse = (warehouseId: string) => fetchStock({ warehouseId }, true)

  /**
   * Fetch Stock Details (Levels across warehouses + Last Supplier)
   */
  const fetchStockDetails = async (itemId: string, variantId?: string) => {
    loading.stock = true
    try {
      const res: any = await $api(`/api/v1/admin/inventory/stock/${itemId}`, {
        params: { variantId }
      })
      return res
    } catch (error: any) {
      // toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return { success: false, data: [], lastSupplier: null }
    } finally {
      loading.stock = false
    }
  }

  /**
   * Fetch item price suggestions (from all suppliers)
   */
  const fetchItemSuggestions = async (itemId: string, variantSku?: string) => {
    try {
      const res: any = await $api(`/api/v1/admin/products/items/${itemId}/suggestion`, {
        params: { variantSku }
      })
      return res.data || []
    } catch (error) {
      return []
    }
  }

  /**
   * Fetch price for a specific item from a specific supplier
   */
  const fetchItemPriceBySupplier = async (itemId: string, supplierId: string, variantSku?: string) => {
    if (!itemId || !supplierId) return 0
    try {
      const suggestions = await fetchItemSuggestions(itemId, variantSku)
      const found = suggestions.find((s: any) => {
        const sid = typeof s.supplierId === 'object' ? s.supplierId?._id : s.supplierId
        return sid === supplierId
      })
      return found?.price || 0
    } catch (error) {
      return 0
    }
  }

  /**
   * Fetch data required for manual stock adjustment (Warehouses & Products)
   */
  const fetchAdjustmentData = async () => {
    loading.list = true
    try {
      const [whRes, prodRes, poRes, orderRes] = await Promise.all([
        $api<IApiResponse<Models.Warehouse[]>>('/api/v1/admin/inventory/warehouses'),
        $api<IApiResponse<any>>('/api/v1/admin/products/items', { params: { limit: 10 } }),
        $api<IApiResponse<Models.PurchaseOrder[]>>('/api/v1/admin/inventory/purchase-orders', { params: { limit: 20 } }),
        $api<IApiResponse<Models.Order[]>>('/api/v1/admin/commerce/orders', { params: { limit: 20 } })
      ])
      return {
        warehouses: whRes.data || [],
        items: prodRes.data || [],
        purchaseOrders: poRes.data || [],
        orders: orderRes.data || []
      }
    } catch (error) {
      console.error('Failed to fetch adjustment data', error)
      return { warehouses: [], items: [] }
    } finally {
      loading.list = false
    }
  }

  /**
   * Search for products for the adjustment form
   */
  const searchProducts = async (q: string) => {
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/products/items', {
        params: { q, limit: 10 }
      })
      return res.data || []
    } catch (error) {
      console.error('Failed to search products', error)
      return []
    }
  }

  /**
   * Manual Stock Adjustment (Import, Export, Transfer, Adjustment)
   */
  const adjustStock = async (data: any) => {
    loading.action = true
    try {
      const res: any = await $api('/api/v1/admin/inventory/stock', {
        method: 'POST',
        body: data
      })
      toast.add({ title: t('inventory.created'), color: 'success' })
      return res
    } catch (error: any) {
      toast.add({ title: error.data?.message || t('message.error'), color: 'error' })
      return null
    } finally {
      loading.action = false
    }
  }

  return {
    transactions,
    inventories,
    orders,
    order,
    loading,
    canLoadMoreTransactions,
    canLoadMoreStock,
    canLoadMoreOrders,
    adjustmentSchema, // Exported schema for forms

    // Cursors
    nextCursor,
    stockNextCursor,
    poNextCursor,

    fetchAdjustmentData,
    searchProducts,
    adjustStock,
    fetchTransactions,
    fetchStock,
    fetchStockByWarehouse,
    fetchStockDetails,
    fetchItemSuggestions,
    fetchItemPriceBySupplier,

    // Purchase Order
    fetchOrders,
    fetchOrderDetail,
    createOrder,
    updateOrder,
    deleteOrder,

    placeOrder,
    startReceiving,
    submitReconcile,
    finalizeOrder,
    cancelOrder,

    receiveGoods,
    schema,
    purchaseOrderSchema
  }
}
