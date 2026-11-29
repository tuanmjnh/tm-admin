import { createWarehouseSchema } from '~~/shared/schemas/warehouse'

export const useAdminWarehouse = (schemaOpts?: { checkCode?: (code: string) => Promise<boolean> }) => {
  const store = useWarehouseStore()
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/inventory/warehouses')
  const { imageStorageMode } = useSystemConfig()
  const schema = createWarehouseSchema(t)

  const checkCodeExists = async (code: string, excludeId?: string) => {
    try {
      const res = await $api<{ exists: boolean }>('/api/v1/admin/inventory/warehouses/check', {
        method: 'POST',
        body: {
          code,
          excludeId: excludeId || store.warehouse?._id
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
      const exists = await checkCodeExists(state.code, state._id || store.warehouse?._id)
      if (exists) {
        errors.push({
          name: 'code',
          message: t('error.exist_code')
        })
      }
    }
    return errors
  }

  const defaultWarehouse: Partial<Models.Warehouse> = {
    title: '',
    code: '',
    address: '',
    phone: '',
    description: '',
    status: 'active'
  }

  const fetchList = async (params: any = {}, reset = false) => {
    if (store.loading.list && !reset) return
    if (!store.canLoadMore && !reset) return
    if (reset) {
      store.setPagination({ page: 1 })
      store.setCanLoadMore(true)
    }

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/inventory/warehouses/list', {
        method: 'POST',
        body: {
          ...params,
          page: store.pagination.page,
          limit: store.pagination.limit
        }
      })

      if (res.data) {
        const items = res.data || []
        store.setWarehouses(items, reset)

        if (items.length < store.pagination.limit) {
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

  const fetchWarehouse = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Warehouse>>(`/api/v1/admin/inventory/warehouses/${id}`)
      store.setCurrentWarehouse(res.data || res as any)
      return store.warehouse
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

  const createWarehouse = async (payload: any) => {
    if (!currentRights.value.create) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      const body = preparePayload(payload)
      const res = await $api<IApiResponse<Models.Warehouse>>('/api/v1/admin/inventory/warehouses', {
        method: 'POST',
        body
      })
      if (res.data) {
        store.addWarehouse(res.data)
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

  const updateWarehouse = async (id: string, payload: any) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      const body = preparePayload(payload)
      const res = await $api<any>(`/api/v1/admin/inventory/warehouses/${id}`, {
        method: 'PUT',
        body
      })
      const savedItem = res.data || res

      if (store.warehouse && store.warehouse._id === id) {
        store.setCurrentWarehouse(savedItem)
      }
      store.updateWarehouse(id, savedItem)

      toast.add({ title: t('success.update'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashWarehouse = async (ids: string[], isDeleted: boolean) => {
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
      await $api('/api/v1/admin/inventory/warehouses', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeWarehouses(ids)

      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteWarehouse = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/inventory/warehouses', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeWarehouses(ids)

      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: e.data?.message || 'Error', color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const saveSortWarehouse = async (items: Models.Warehouse[]) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    const updates = items.map((item, index) => ({
      _id: item._id,
      sort: index
    }))

    try {
      await $api('/api/v1/admin/inventory/warehouses/sort', {
        method: 'PUT',
        body: updates
      })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    }
  }

  const fetchWarehouseStaff = async (warehouseId: string) => {
    try {
      const res = await $api<IApiResponse<any[]>>(`/api/v1/admin/inventory/warehouses/${warehouseId}/staff`)
      return res.data || []
    } catch (e: any) {
      console.error('Failed to fetch warehouse staff', e)
      return []
    }
  }

  const updateWarehouseStaff = async (warehouseId: string, userIds: string[]) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      const res = await $api<IApiResponse<any[]>>(`/api/v1/admin/inventory/warehouses/${warehouseId}/staff`, {
        method: 'PUT',
        body: { userIds }
      })
      toast.add({ title: t('success.update'), color: 'success' })
      return res.data || []
    } catch (e: any) {
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  return {
    schema,
    validate,
    defaultWarehouse,
    warehouses: computed(() => store.warehouses),
    pagination: computed(() => store.pagination),
    loading: computed(() => store.loading),
    warehouse: computed(() => store.warehouse),
    canLoadMore: computed(() => store.canLoadMore),
    fetchList,
    fetchWarehouse,
    createWarehouse,
    updateWarehouse,
    saveSortWarehouse,
    toggleTrashWarehouse,
    deleteWarehouse,
    checkCodeExists,
    setCurrentWarehouse: store.setCurrentWarehouse,
    fetchWarehouseStaff,
    updateWarehouseStaff
  }
}
