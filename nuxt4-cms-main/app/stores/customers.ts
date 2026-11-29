export const useCustomerStore = defineStore('customers', () => {
  // State
  const customers = ref<Models.Customer[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 20
  })
  const canLoadMore = ref(true)
  const currentCustomer = ref<Models.Customer | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const addCustomers = (items: Models.Customer[]) => {
    const existingIds = new Set(customers.value.map(c => c._id))
    const newItems = items.filter(c => !existingIds.has(c._id))
    customers.value.push(...newItems)
  }

  const setCurrentCustomer = (data: Models.Customer | null) => {
    currentCustomer.value = data
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const removeCustomers = (ids: string[]) => {
    customers.value = customers.value.filter(c => !ids.includes(c._id))
  }

  const updateCustomerInList = (id: string, data: Models.Customer) => {
    const index = customers.value.findIndex(c => c._id === id)
    if (index !== -1) {
      customers.value[index] = data
    }
  }

  const resetState = () => {
    customers.value = []
    pagination.value = {
      cursor: null,
      limit: pagination.value.limit || 20
    }
    canLoadMore.value = true
  }

  return {
    customers,
    pagination,
    canLoadMore,
    currentCustomer,
    loading,

    setCustomers: addCustomers,
    addCustomers,
    setCurrentCustomer,
    setLoading,
    removeCustomers,
    updateCustomer: updateCustomerInList,
    resetState
  }
})
