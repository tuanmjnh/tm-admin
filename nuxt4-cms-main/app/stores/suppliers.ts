export const useSupplierStore = defineStore('suppliers', () => {
  // State
  const suppliers = ref<Models.Supplier[]>([])
  const pagination = ref({
    page: 1,
    limit: 20
  })
  const canLoadMore = ref(true)
  const supplier = ref<Models.Supplier | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const setSuppliers = (items: Models.Supplier[], reset = false) => {
    if (reset) {
      suppliers.value = items
    } else {
      const existingIds = new Set(suppliers.value.map(c => c._id))
      const newItems = items.filter(c => !existingIds.has(c._id))
      suppliers.value.push(...newItems)
    }
  }

  const addSupplier = (item: Models.Supplier) => {
    suppliers.value.push(item)
  }

  const updateSupplier = (id: string, item: Models.Supplier) => {
    const index = suppliers.value.findIndex(c => c._id === id)
    if (index !== -1) {
      suppliers.value[index] = item
    }
  }

  const removeSuppliers = (ids: string[]) => {
    suppliers.value = suppliers.value.filter(c => !ids.includes(c._id))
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

  const setCurrentSupplier = (item: Models.Supplier | null) => {
    supplier.value = item
  }

  return {
    suppliers,
    pagination,
    loading,
    supplier,
    canLoadMore,

    setSuppliers,
    addSupplier,
    updateSupplier,
    removeSuppliers,
    setLoading,
    setPagination,
    setCanLoadMore,
    setCurrentSupplier
  }
})
