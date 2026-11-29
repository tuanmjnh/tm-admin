export const useCustomerQuotation = () => {
  const quotations = ref<Models.Quotation[]>([])
  const currentQuotation = ref<Models.Quotation | null>(null)
  const loading = ref(false)
  const pagination = ref({ cursor: null as string | null, limit: 10 })
  const canLoadMore = ref(true)
  const { t } = useI18n()
  const toast = useToast()

  const fetchQuotations = async (params: any = {}, reset = false) => {
    if (loading.value && !reset) return
    if (!canLoadMore.value && !reset) return

    loading.value = true
    try {
      const queryParams: any = {
        ...params,
        limit: pagination.value.limit
      }
      if (!reset && pagination.value.cursor) {
        queryParams.cursor = pagination.value.cursor
      }

      const res: any = await $api('/api/v1/customer/quotations', {
        params: queryParams
      })

      if (res.data) {
        const items = res.data
        if (reset) {
          quotations.value = items
        } else {
          const existingIds = new Set(quotations.value.map(q => q._id))
          const newItems = items.filter((q: any) => !existingIds.has(q._id))
          quotations.value.push(...newItems)
        }

        pagination.value.cursor = res.nextCursor
        canLoadMore.value = !!res.nextCursor
        return res
      }
    } catch (error: any) {
      toast.add({
        title: t('common.error'),
        description: t(error?.data?.statusMessage || error?.statusMessage || 'common.error', error?.data?.message || error?.message),
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  const fetchQuotationDetail = async (id: string) => {
    loading.value = true
    try {
      const res: any = await $api(`/api/v1/customer/quotations/${id}`)
      if (res.success) {
        currentQuotation.value = res.data
        return res.data
      }
    } catch (error: any) {
      toast.add({
        title: t('common.error'),
        description: t(error?.data?.statusMessage || error?.statusMessage || 'common.error', error?.data?.message || error?.message),
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  const requestQuotation = async (data: any) => {
    loading.value = true
    try {
      const res: any = await $api('/api/v1/customer/quotations', {
        method: 'POST',
        body: data
      })
      if (res.success) {
        toast.add({
          title: t('quotations.toast.request_success'),
          color: 'success'
        })
        quotations.value.unshift(res.data)
        return res.data
      }
    } catch (error: any) {
      toast.add({
        title: t('common.error'),
        description: t(error?.data?.statusMessage || error?.statusMessage || 'common.error', error?.data?.message || error?.message),
        color: 'error'
      })
      throw error
    } finally {
      loading.value = false
    }
  }

  const updateQuotation = async (id: string, data: any) => {
    loading.value = true
    try {
      const res: any = await $api(`/api/v1/customer/quotations/${id}`, {
        method: 'PUT',
        body: data
      })
      if (res.success) {
        toast.add({
          title: t('quotations.toast.update_success'),
          color: 'success'
        })
        currentQuotation.value = res.data
        const index = quotations.value.findIndex(q => q._id === id)
        if (index !== -1) {
          quotations.value[index] = res.data
        }
        return res.data
      }
    } catch (error: any) {
      toast.add({
        title: t('common.error'),
        description: t(error?.data?.statusMessage || error?.statusMessage || 'common.error', error?.data?.message || error?.message),
        color: 'error'
      })
      throw error
    } finally {
      loading.value = false
    }
  }

  const confirmQuote = async (id: string) => {
    return await updateQuotation(id, { action: 'confirm' })
  }

  const requestRevision = async (id: string, revisionData: { items?: any[], customerNote?: string }) => {
    return await updateQuotation(id, {
      ...revisionData,
      action: 'request_revision'
    })
  }

  const cancelQuotation = async (id: string) => {
    return await updateQuotation(id, { action: 'cancel' })
  }

  return {
    quotations,
    currentQuotation,
    loading,
    pagination,
    canLoadMore,
    fetchQuotations,
    fetchQuotationDetail,
    requestQuotation,
    updateQuotation,
    confirmQuote,
    requestRevision,
    cancelQuotation
  }
}
