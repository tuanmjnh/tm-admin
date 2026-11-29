export const useQuotationStore = defineStore('quotations', () => {
  const quotations = ref<Models.Quotation[]>([])
  const pagination = ref({
    cursor: null as string | null,
    limit: 20
  })
  const canLoadMore = ref(true)
  const currentQuotation = ref<Models.Quotation | null>(null)
  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  const setQuotations = (data: Models.Quotation[], reset = false) => {
    if (reset) {
      quotations.value = data
    } else {
      const existingIds = new Set(quotations.value.map(q => q._id))
      const newItems = data.filter(q => !existingIds.has(q._id))
      quotations.value.push(...newItems)
    }
  }

  const setCurrentQuotation = (data: Models.Quotation | null) => {
    currentQuotation.value = data
  }

  const addQuotation = (data: Models.Quotation) => {
    quotations.value.unshift(data)
  }

  const updateQuotationInList = (id: string, data: Partial<Models.Quotation>) => {
    const index = quotations.value.findIndex(q => q._id === id)
    if (index !== -1) {
      quotations.value[index] = { ...quotations.value[index], ...data } as Models.Quotation
    }
    if (currentQuotation.value && currentQuotation.value._id === id) {
      currentQuotation.value = { ...currentQuotation.value, ...data } as Models.Quotation
    }
  }

  const removeQuotations = (ids: string[]) => {
    quotations.value = quotations.value.filter(q => !ids.includes(q._id))
  }

  const resetState = () => {
    quotations.value = []
    pagination.value = { cursor: null, limit: pagination.value.limit || 20 }
    canLoadMore.value = true
  }

  const setLoading = (key: keyof typeof loading, value: boolean) => {
    loading[key] = value
  }

  return {
    quotations,
    pagination,
    canLoadMore,
    currentQuotation,
    loading,
    setQuotations,
    setCurrentQuotation,
    addQuotation,
    updateQuotation: updateQuotationInList,
    removeQuotations,
    resetState,
    setLoading
  }
})
