import { createSupplierSchema } from '~~/shared/schemas/supplier'

export const useAdminSupplier = (schemaOpts?: { checkCode?: (code: string) => Promise<boolean> }) => {
  const store = useSupplierStore()
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/inventory/suppliers')
  const { imageStorageMode } = useSystemConfig()
  const schema = createSupplierSchema(t)

  const defaultSupplier: Partial<Models.Supplier> = {
    title: '',
    email: '',
    phone: '',
    address: '',
    description: '',
    rating: 0,
    status: 'active'
  }

  const checkCodeExists = async (code: string, excludeId?: string) => {
    try {
      const res = await $api<{ exists: boolean }>('/api/v1/admin/inventory/suppliers/check', {
        method: 'POST',
        body: {
          code,
          excludeId: excludeId || store.supplier?._id
        }
      })
      return res.exists
    } catch (e) {
      return false
    }
  }

  const validate = async (opts: any): Promise<any[]> => {
    const errors: any[] = []
    const state = opts?.state || opts
    if (state?.code) {
      const exists = await checkCodeExists(state.code, store.supplier?._id)
      if (exists) {
        errors.push({
          name: 'code',
          message: t('error.exist_code')
        })
      }
    }
    return errors
  }

  const fetchList = async (params: any, reset = false) => {
    if (store.loading.list && !reset) return
    if (!store.canLoadMore && !reset) return

    if (reset) {
      store.setPagination({ page: 1 })
      store.setCanLoadMore(true)
    }

    const limit = params.limit || store.pagination.limit
    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/inventory/suppliers/list', {
        method: 'POST',
        body: {
          ...params,
          page: store.pagination.page,
          limit
        }
      })

      if (res.data) {
        const items = res.data || []
        store.setSuppliers(items, reset)

        if (items.length < limit) {
          store.setCanLoadMore(false)
        } else {
          store.setPagination({ page: store.pagination.page + 1 })
        }
      }
    } catch (e: any) {
      // toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchSupplier = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<any>>(`/api/v1/admin/inventory/suppliers/${id}`)
      store.setCurrentSupplier(res.data || res)
      return store.supplier
    } catch (e: any) {
      // toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('item', false)
    }
  }

  const preparePayload = (data: any) => {
    return {
      ...data,
      avatar: formatImage(data.avatar, imageStorageMode.value)
    }
  }

  const createSupplier = async (payload: any) => {
    if (!currentRights.value.create) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      const body = preparePayload(payload)
      const res = await $api<IApiResponse<Models.Supplier>>('/api/v1/admin/inventory/suppliers', {
        method: 'POST',
        body
      })
      if (res.data) {
        store.addSupplier(res.data)
      }
      toast.add({ title: t('success.create'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateSupplier = async (id: string, payload: any) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      const body = preparePayload(payload)
      const res = await $api<any>(`/api/v1/admin/inventory/suppliers/${id}`, {
        method: 'PUT',
        body
      })
      const savedItem = res.data || res

      if (store.supplier && store.supplier._id === id) {
        store.setCurrentSupplier(savedItem)
      }
      store.updateSupplier(id, savedItem)

      toast.add({ title: t('success.update'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashSupplier = async (ids: string[], isDeleted: boolean) => {
    if (isDeleted && !currentRights.value.trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    if (!isDeleted && !(currentRights.value as any).trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/inventory/suppliers', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeSuppliers(ids)

      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteSupplier = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/inventory/suppliers', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeSuppliers(ids)

      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const saveSortSupplier = async (items: Models.Supplier[]) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    const updates = items.map((item, index) => ({
      _id: item._id,
      sort: index
    }))

    try {
      await $api('/api/v1/admin/inventory/suppliers/sort', {
        method: 'PUT',
        body: updates
      })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    }
  }

  const assignItems = async (supplierId: string, itemIds: string[]) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      const res = await $api<Models.Supplier>(`/api/v1/admin/inventory/suppliers/${supplierId}/items`, {
        method: 'PATCH',
        body: { itemIds }
      })
      if (store.supplier && store.supplier._id === supplierId) {
        store.setCurrentSupplier(res)
      }
      store.updateSupplier(supplierId, res)

      toast.add({ title: t('success.update'), color: 'success' })
      return true
    } catch (e: any) {
      toast.add({ title: t('error.title'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const fetchSupplierItems = async (supplierId: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Item[]>>(`/api/v1/admin/inventory/suppliers/${supplierId}/items`)
      return res.data || []
    } catch (e: any) {
      return []
    } finally {
      store.setLoading('item', false)
    }
  }

  return {
    schema,
    validate,
    defaultSupplier,
    suppliers: computed(() => store.suppliers),
    pagination: computed(() => store.pagination),
    loading: computed(() => store.loading),
    supplier: computed(() => store.supplier),
    canLoadMore: computed(() => store.canLoadMore),
    fetchList,
    fetchSupplier,
    createSupplier,
    updateSupplier,
    saveSortSupplier,
    toggleTrashSupplier,
    deleteSupplier,
    assignItems,
    fetchSupplierItems,
    checkCodeExists,
    setCurrentSupplier: store.setCurrentSupplier
  }
}
