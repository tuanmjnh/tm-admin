import { storeToRefs } from 'pinia'
import { createCustomerSegmentSchema } from '~~/shared/schemas/customerSegment'

export const useAdminCustomerSegment = () => {
  const store = useCustomerSegmentStore()
  const { segments, loading, pagination, canLoadMore } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/commerce/segments')
  const { imageStorageMode } = useSystemConfig()
  const schema = createCustomerSegmentSchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    return {
      ...data,
      thumbnail: formatImage(data.thumbnail, mode),
      gallery: Array.isArray(data.gallery) ? data.gallery.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || (typeof g.title === 'object' ? g.title : { vi: '', en: '' }),
        excerpt: g.excerpt || (typeof g.excerpt === 'object' ? g.excerpt : { vi: '', en: '' }),
        badge: g.badge || (typeof g.badge === 'object' ? g.badge : { vi: '', en: '' }),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })) : []
    }
  }

  const defaultSegment: Models.CustomerSegment = {
    _id: '',
    title: '',
    code: '',
    description: '',
    defaultDiscountPercent: 0,
    freeShipping: false,
    thumbnail: null,
    gallery: [],
    autoJoinCriteria: {
      minSpent: 0,
      minOrders: 0
    },
    sort: 0,
    isDeleted: false
  }

  const getInitialFormData = (): Models.CustomerSegment => {
    return JSON.parse(JSON.stringify(defaultSegment))
  }

  const fetchSegments = async (params: any = {}, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) store.resetState()

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.CustomerSegment[]>>('/api/v1/admin/commerce/segments/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res?.data) {
        const list = res.data
        if (reset) store.segments = list
        else store.setSegments(list, reset)

        store.pagination = {
          cursor: (res as any).nextCursor,
          limit: pagination.value.limit
        }
        store.canLoadMore = !!(res as any).nextCursor
      }
    } catch (e: any) {
      // toast.add({ title: t('common.error'), description: t(e.statusMessage, e.message), color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  const saveSegment = async (payload: Models.CustomerSegment) => {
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
      const url = isNew ? '/api/v1/admin/commerce/segments' : `/api/v1/admin/commerce/segments/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'
      const body = preparePayload(payload)

      const res = await $api<IApiResponse<Models.CustomerSegment>>(url, { method, body })
      const savedItem = res.data

      if (isNew) {
        store.addSegment(savedItem)
      } else {
        store.updateSegment(savedItem._id, savedItem)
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

  const toggleTrashSegment = async (ids: string[], isDeleted: boolean) => {
    if (isDeleted && !currentRights.value.trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/commerce/segments', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeSegments(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteSegment = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/commerce/segments', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeSegments(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const saveSortSegment = async (items: Models.CustomerSegment[]) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    const updates = items.map((item, index) => ({
      _id: item._id,
      sort: index
    }))

    try {
      await $api('/api/v1/admin/commerce/segments/sort', {
        method: 'PUT',
        body: updates
      })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message || 'Failed to update sort order', color: 'error' })
      return false
    }
  }

  return {
    schema,
    segments,
    loading,
    pagination,
    canLoadMore,

    fetchSegments,
    saveSegment,
    saveSortSegment,
    toggleTrashSegment,
    deleteSegment,
    getInitialFormData
  }
}
