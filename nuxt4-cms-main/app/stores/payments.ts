export const usePaymentStore = defineStore('payments', () => {
  // State
  const payments = ref<Models.Payment[]>([])
  const pagination = ref({
    page: 1,
    perPage: 20,
    total: 0
  })
  const canLoadMore = ref(true)
  const currentPayment = ref<Models.Payment | null>(null)
  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Setters
  const setPayments = (data: Models.Payment[], reset = false) => {
    if (reset) {
      payments.value = data
    } else {
      const existingIds = new Set(payments.value.map(p => p._id))
      const newItems = data.filter(p => !existingIds.has(p._id))
      payments.value.push(...newItems)
    }
  }

  const setPagination = (data: any) => {
    if (data.total !== undefined) pagination.value.total = data.total
    if (data.page !== undefined) pagination.value.page = data.page
    if (data.perPage !== undefined) pagination.value.perPage = data.perPage
  }

  const setCurrentPayment = (data: Models.Payment | null) => {
    currentPayment.value = data
  }

  const addPayment = (data: Models.Payment) => {
    payments.value.push(data)
  }

  const updatePaymentInList = (id: string, data: Partial<Models.Payment>) => {
    const index = payments.value.findIndex(p => p._id === id)
    if (index !== -1) {
      payments.value[index] = { ...payments.value[index], ...data } as Models.Payment
    }
    if (currentPayment.value && currentPayment.value._id === id) {
      currentPayment.value = { ...currentPayment.value, ...data } as Models.Payment
    }
  }

  const removePayments = (ids: string[]) => {
    payments.value = payments.value.filter(p => !ids.includes(p._id))
  }

  const setCanLoadMore = (value: boolean) => {
    canLoadMore.value = value
  }

  const cursor = ref<string | number | null>(null)

  const setCursor = (val: string | number | null) => {
    cursor.value = val
  }

  const resetState = () => {
    payments.value = []
    pagination.value = { page: 1, perPage: 20, total: 0 }
    cursor.value = null
    canLoadMore.value = true
  }

  const setLoading = (key: keyof typeof loading, value: boolean) => {
    loading[key] = value
  }

  return {
    payments,
    pagination,
    canLoadMore,
    currentPayment,
    loading,
    setPayments,
    setPagination,
    setCurrentPayment,
    addPayment,
    updatePayment: updatePaymentInList,
    removePayments,
    setCanLoadMore,
    resetState,
    setLoading,
    cursor,
    setCursor
  }
})
