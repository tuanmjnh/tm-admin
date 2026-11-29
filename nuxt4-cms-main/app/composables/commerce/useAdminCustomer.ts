import { storeToRefs } from 'pinia'
import { type CustomerInput, createCustomerSchema } from '~~/shared/schemas/customer'

export const useAdminCustomer = () => {
  const store = useCustomerStore()
  const { customers, pagination, canLoadMore, loading, currentCustomer } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/commerce/customers')

  const schema = createCustomerSchema(t)

  const defaultCustomer: CustomerInput = {
    email: '',
    fullName: '',
    phone: '',
    gender: 'other',
    birthday: undefined,
    avatar: undefined,
    bio: '',
    address: '',
    city: '',
    country: 'Vietnam',
    customerSegment: null,
    loyaltyPoints: 0,
    addresses: [],
    bankAccounts: [],
    social: [],
    userId: null,
    isActive: true,
    note: ''
  }

  const getInitialFormData = (): CustomerInput => {
    return JSON.parse(JSON.stringify(defaultCustomer))
  }

  const fetchCustomers = async (params: any = {}, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) store.resetState()

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.Customer[]>>('/api/v1/admin/commerce/customers/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res.data) {
        const items = res.data
        if (reset) {
          store.customers = items
        } else {
          store.addCustomers(items)
        }

        store.pagination = {
          cursor: (res as any).nextCursor,
          limit: pagination.value.limit
        }
        store.canLoadMore = !!(res as any).nextCursor
      }
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchCustomer = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Customer>>(`/api/v1/admin/commerce/customers/${id}`)
      const data = res.data
      store.setCurrentCustomer(data)
      return data
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const saveCustomer = async (payload: CustomerInput) => {
    const isNew = !payload._id
    if (isNew && !currentRights.value.create) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    if (!isNew && !currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      const url = isNew ? '/api/v1/admin/commerce/customers' : `/api/v1/admin/commerce/customers/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'

      const res = await $api<IApiResponse<Models.Customer>>(url, { method, body: payload })
      const savedItem = res.data

      if (!isNew) {
        store.updateCustomer(savedItem._id, savedItem)
      } else {
        // Option to prepend or just refresh
      }

      toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
      return savedItem
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashCustomer = async (ids: string[], isDeleted: boolean) => {
    if (isDeleted && !currentRights.value.trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/commerce/customers', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeCustomers(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteCustomer = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/commerce/customers', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeCustomers(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const addressTitleOptions = computed(() => [
    { label: t('label.home'), value: 'home' },
    { label: t('label.office'), value: 'office' },
    { label: t('label.other'), value: 'other' }
  ])

  return {
    customers,
    pagination,
    canLoadMore,
    loading,
    currentCustomer,
    schema,
    addressTitleOptions,
    fetchCustomers,
    fetchCustomer,
    saveCustomer,
    toggleTrashCustomer,
    deleteCustomer,
    getInitialFormData
  }
}
