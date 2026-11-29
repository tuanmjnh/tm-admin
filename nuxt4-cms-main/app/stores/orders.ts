export const useOrderStore = defineStore('orders', () => {
  // State
  const orders = ref<Models.Order[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 20
  })
  const canLoadMore = ref(true)
  const currentOrder = ref<Models.Order | null>(null)
  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Setters
  const setOrders = (data: Models.Order[], reset = false) => {
    if (reset) {
      orders.value = data
    } else {
      const existingIds = new Set(orders.value.map(o => o._id))
      const newItems = data.filter(o => !existingIds.has(o._id))
      orders.value.push(...newItems)
    }
  }

  const setCurrentOrder = (data: Models.Order | null) => {
    currentOrder.value = data
  }

  const addOrder = (data: Models.Order) => {
    orders.value.push(data)
  }

  const updateOrderInList = (id: string, data: Partial<Models.Order>) => {
    const index = orders.value.findIndex(o => o._id === id)
    if (index !== -1) {
      orders.value[index] = { ...orders.value[index], ...data } as Models.Order
    }
    if (currentOrder.value && currentOrder.value._id === id) {
      currentOrder.value = { ...currentOrder.value, ...data } as Models.Order
    }
  }

  const removeOrders = (ids: string[]) => {
    orders.value = orders.value.filter(o => !ids.includes(o._id))
  }

  const resetState = () => {
    orders.value = []
    pagination.value = { cursor: null, limit: pagination.value.limit || 20 }
    canLoadMore.value = true
  }

  const setLoading = (key: keyof typeof loading, value: boolean) => {
    loading[key] = value
  }

  return {
    orders,
    pagination,
    canLoadMore,
    currentOrder,
    loading,
    setOrders,
    setCurrentOrder,
    addOrder,
    updateOrder: updateOrderInList,
    removeOrders,
    resetState,
    setLoading
  }
})
