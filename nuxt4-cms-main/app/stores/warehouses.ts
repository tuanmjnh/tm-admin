export const useWarehouseStore = defineStore('warehouses', () => {
  // State
  const warehouses = ref<Models.Warehouse[]>([])
  const pagination = ref({
    page: 1,
    limit: 20
  })
  const canLoadMore = ref(true)
  const warehouse = ref<Models.Warehouse | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const setWarehouses = (items: Models.Warehouse[], reset = false) => {
    if (reset) {
      warehouses.value = items
    } else {
      const existingIds = new Set(warehouses.value.map(c => c._id))
      const newItems = items.filter(c => !existingIds.has(c._id))
      warehouses.value.push(...newItems)
    }
  }

  const addWarehouse = (item: Models.Warehouse) => {
    warehouses.value.push(item)
  }

  const updateWarehouse = (id: string, item: Models.Warehouse) => {
    const index = warehouses.value.findIndex(c => c._id === id)
    if (index !== -1) {
      warehouses.value[index] = item
    }
  }

  const removeWarehouses = (ids: string[]) => {
    warehouses.value = warehouses.value.filter(c => !ids.includes(c._id))
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const setPagination = (val: Partial<typeof pagination.value>) => {
    pagination.value = { ...pagination.value, ...val }
  }

  const setCanLoadMore = (val: boolean) => {
    canLoadMore.value = val
  }

  const setCurrentWarehouse = (item: Models.Warehouse | null) => {
    warehouse.value = item
  }

  return {
    warehouses,
    pagination,
    loading,
    warehouse,
    canLoadMore,

    setWarehouses,
    addWarehouse,
    updateWarehouse,
    removeWarehouses,
    setLoading,
    setPagination,
    setCanLoadMore,
    setCurrentWarehouse
  }
})
