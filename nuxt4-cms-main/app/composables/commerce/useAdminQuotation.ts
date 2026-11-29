export const useAdminQuotation = () => {
  const store = useQuotationStore()
  const { quotations, currentQuotation, loading, pagination, canLoadMore } = storeToRefs(store)
  const { t } = useI18n()
  const toast = useToast()

  const fetchQuotations = async (params: any = {}, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) store.resetState()

    store.setLoading('list', true)
    try {
      const res: any = await $api('/api/v1/admin/commerce/quotations/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res.data) {
        const items = res.data
        if (reset) store.quotations = items
        else store.setQuotations(items, reset)

        store.pagination = {
          cursor: res.nextCursor,
          limit: pagination.value.limit
        }
        store.canLoadMore = !!res.nextCursor
        return res
      }
    } catch (error: any) {
      toast.add({
        title: t('common.error'),
        description: t(error?.data?.statusMessage || error?.statusMessage || 'common.error', error?.data?.message || error?.message),
        color: 'error'
      })
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchQuotationDetail = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res: any = await $api(`/api/v1/admin/commerce/quotations/${id}`)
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
      store.setLoading('item', false)
    }
  }

  const createQuotation = async (data: any) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api('/api/v1/admin/commerce/quotations', {
        method: 'POST',
        body: data
      })
      if (res.success) {
        toast.add({ title: t('quotations.toast.create_success'), color: 'success' })
        store.addQuotation(res.data)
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
      store.setLoading('action', false)
    }
  }

  const updateQuotation = async (id: string, data: any) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api(`/api/v1/admin/commerce/quotations/${id}`, {
        method: 'PUT',
        body: data
      })
      if (res.success) {
        toast.add({ title: t('quotations.toast.update_success'), color: 'success' })
        store.updateQuotation(id, res.data)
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
      store.setLoading('action', false)
    }
  }

  const sendQuote = async (id: string, data: any = {}) => {
    return await updateQuotation(id, { ...data, action: 'send_quote' })
  }

  const confirmQuotation = async (id: string) => {
    return await updateQuotation(id, { action: 'confirm' })
  }

  const rejectQuotation = async (id: string, note?: string) => {
    return await updateQuotation(id, { action: 'reject', adminNote: note })
  }

  const cancelQuotation = async (id: string) => {
    return await updateQuotation(id, { action: 'cancel' })
  }

  const convertToOrder = async (id: string) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api(`/api/v1/admin/commerce/quotations/${id}/convert`, {
        method: 'POST'
      })
      if (res.success) {
        toast.add({ title: t('quotations.toast.convert_success'), color: 'success' })
        if (res.data?.quotation) {
          store.updateQuotation(id, res.data.quotation)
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
      store.setLoading('action', false)
    }
  }

  const searchProducts = async (params: any) => {
    try {
      const res: any = await $api('/api/v1/admin/commerce/quotations/product-search', {
        method: 'POST',
        body: params
      })
      return {
        data: res?.data || [],
        nextCursor: res?.nextCursor || null,
        success: !!res?.success
      }
    } catch (error: any) {
      console.error('Failed to search products for quotation:', error)
      return { data: [], nextCursor: null, success: false }
    }
  }

  const fetchHistory = async (id: string) => {
    try {
      const res: any = await $api(`/api/v1/admin/commerce/quotations/${id}/history`)
      return res.data || []
    } catch (error: any) {
      console.error('Failed to fetch quotation history:', error)
      return []
    }
  }

  return {
    quotations,
    currentQuotation,
    loading,
    pagination,
    canLoadMore,
    fetchQuotations,
    fetchQuotationDetail,
    createQuotation,
    updateQuotation,
    sendQuote,
    confirmQuotation,
    rejectQuotation,
    cancelQuotation,
    convertToOrder,
    searchProducts,
    fetchHistory
  }
}
