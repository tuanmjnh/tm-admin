export const useAdminOrder = () => {
  const store = useOrderStore()
  const { orders, currentOrder, loading, pagination, canLoadMore } = storeToRefs(store)
  const { t } = useI18n()
  const toast = useToast()

  // Fetch List
  const fetchOrders = async (params: any = {}, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) store.resetState()

    store.setLoading('list', true)
    try {
      const res: any = await $api<IApiResponse<Models.Order[]>>('/api/v1/admin/commerce/orders/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res.data) {
        const items = res.data
        if (reset) store.orders = items
        else store.setOrders(items, reset)

        store.pagination = {
          cursor: (res as any).nextCursor,
          limit: pagination.value.limit
        }
        store.canLoadMore = !!(res as any).nextCursor
        return res
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  // Fetch Detail
  const fetchOrderDetail = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res: any = await $api(`/api/v1/admin/commerce/orders/${id}`)
      if (res.success) {
        currentOrder.value = res.data
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      store.setLoading('item', false)
    }
  }

  // Actions
  const createOrder = async (data: any) => {
    store.setLoading('action', true)
    try {
      const payload = {
        ...data,
        items: Array.isArray(data.items) ? data.items.map((g: any) => ({
          itemId: g.itemId,
          variantId: g.variantId || null,
          quantity: g.quantity || 1,
          price: g.price || 0,
          thumbnail: g.thumbnail?.url || (typeof g.thumbnail === 'string' ? g.thumbnail : '')
        })) : []
      }
      const res: any = await $api('/api/v1/admin/commerce/orders', { method: 'POST', body: payload })
      if (res.success) {
        toast.add({ title: t('success.create') })
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateOrder = async (id: string, data: any) => {
    store.setLoading('action', true)
    try {
      const payload = {
        ...data,
        items: Array.isArray(data.items) ? data.items.map((g: any) => ({
          itemId: g.itemId,
          variantId: g.variantId || null,
          quantity: g.quantity || 1,
          price: g.price || 0
        })) : undefined
      }
      const res: any = await $api(`/api/v1/admin/commerce/orders/${id}`, { method: 'PUT', body: payload })
      if (res.success) {
        toast.add({ title: t('success.update') })
        currentOrder.value = res.data // update local
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      store.setLoading('action', false)
    }
  }

  const confirmOrder = (id: string) => updateOrder(id, { action: 'confirm' })
  const shipOrder = (id: string, warehouseId?: string) => updateOrder(id, { action: 'ship', warehouseId })
  const cancelOrder = (id: string, warehouseId?: string) => updateOrder(id, { action: 'cancel', warehouseId })
  const completeOrder = (id: string, data: any = {}) => updateOrder(id, { action: 'complete', ...data })

  // Return Items
  const returnItems = async (payload: { orderId: string, items: any[], action: string, warehouseId: string }) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api('/api/v1/admin/commerce/orders/return', { method: 'POST', body: payload })
      if (res.success) {
        toast.add({ title: t('success.update') })
        // Update local order
        if (currentOrder.value && currentOrder.value._id === payload.orderId) {
          fetchOrderDetail(payload.orderId)
        }
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      store.setLoading('action', false)
    }
  }

  // Helpers
  const calculateEditDiff = (originalItems: any[], newItems: any[]) => {
    return { originalItems, newItems }
  }

  return {
    orders,
    order: currentOrder,
    loading,
    pagination,
    canLoadMore,
    fetchOrders,
    fetchOrderDetail,
    createOrder,
    updateOrder,
    confirmOrder,
    shipOrder,
    cancelOrder,
    completeOrder,
    returnItems,
    calculateEditDiff
  }
}
