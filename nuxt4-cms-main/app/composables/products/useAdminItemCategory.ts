import { storeToRefs } from 'pinia'
import { type CategoryInput, createItemCategorySchema } from '~~/shared/schemas/ItemCategory'
import { exportToCsv, exportToJson } from '~~/shared/utils/helper'

const normalizeId = (val: any): string | number => {
  if (val && typeof val === 'object') {
    if (val.$oid) return val.$oid
    if (val._id) return normalizeId(val._id)
    return JSON.stringify(val)
  }
  return val
}

export const useAdminItemCategory = () => {
  const store = useItemCategoryStore()
  const { categories, loading, treeCategories, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/products/categories')
  const { user } = useAuth()
  const tenantId = computed(() => user.value?.tenantId || 'default')
  const { initLocalizedField, initLocalizedArrayField } = useContentLocale()
  const { imageStorageMode } = useSystemConfig()
  const { formatDate } = useDateTime()
  const schema = createItemCategorySchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    const payload = {
      ...data,
      banner: formatImage(data.banner, mode),
      thumbnail: formatImage(data.thumbnail, mode),
      gallery: Array.isArray(data.gallery) ? data.gallery.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || initLocalizedField(),
        excerpt: g.excerpt || initLocalizedField(),
        badge: g.badge || initLocalizedField(),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })) : [],
      attributes: data.attributes?.filter((a: any) => a.k && a.k.trim() && a.v && a.v.trim()) || []
    }

    if (payload.seo) {
      payload.seo = {
        ...payload.seo,
        image: formatImage(payload.seo.image, mode)
      }
    }

    return payload
  }

  const defaultCategory: CategoryInput = {
    title: initLocalizedField(),
    tenantId: tenantId.value,
    description: initLocalizedField(),
    gallery: [],
    attributes: [],
    tags: [],
    sort: 0,
    seo: {
      title: initLocalizedField(),
      description: initLocalizedField(),
      keywords: initLocalizedArrayField(),
      image: null,
      ogType: 'article',
      robots: 'index, follow'
    },
    isDeleted: false
  }

  const { formatDuplicateTitle } = useDuplicateData()

  const getInitialFormData = (parentId?: string): CategoryInput => {
    if (duplicateData.value) {
      const source = duplicateData.value
      const data = {
        ...defaultCategory,
        ...source,
        title: formatDuplicateTitle(source.title),
        _id: undefined,
        slug: undefined
      }
      store.clearDuplicateData()
      return JSON.parse(JSON.stringify(data))
    }
    const data = JSON.parse(JSON.stringify(defaultCategory))
    if (parentId) data.pid = parentId
    return data
  }

  const fetchCategories = async (params: any = {}, force = false) => {
    if (categories.value.length > 0 && !force && !params) return

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.ItemCategory[]>>('/api/v1/admin/products/categories/list', {
        method: 'POST',
        body: {
          sort: 'sort',
          withCount: true,
          ...params,
          limit: 0 // Fetch all for tree
        }
      })

      if (res?.data) {
        store.setCategories(res.data)
      }
    } catch (e: any) {
      // Silent or toast
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchCategory = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.ItemCategory>>(`/api/v1/admin/products/categories/${id}`)
      return res.data
    } catch (e: any) {
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const saveCategory = async (payload: Models.ItemCategory) => {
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
      const url = isNew ? '/api/v1/admin/products/categories' : `/api/v1/admin/products/categories/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'
      const body = preparePayload(payload)
      const res = await $api<IApiResponse<Models.ItemCategory>>(url, { method, body })
      const savedItem = res.data

      if (isNew) {
        store.addCategory(savedItem)
      } else {
        store.updateCategory(savedItem._id as string, savedItem)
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

  const toggleTrashCategory = async (ids: string[], isDeleted: boolean) => {
    if ((isDeleted && !currentRights.value.trash) || (!isDeleted && !(currentRights.value as any).trash)) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/products/categories', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeCategories(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteCategory = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/products/categories', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeCategories(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateOrder = async (updates: any[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/products/categories/order', { method: 'PUT', body: updates })

      // Update local state to match new order/parent
      // Note: This logic depends on simple list updates. The buildTree logic in store handles the hierarchy.
      // We just need to update the flat list's pid and sort if possible, or just refresh.
      // Optimistic update:
      updates.forEach(u => {
        const cat = categories.value.find(c => normalizeId(c._id) === normalizeId(u._id))
        if (cat) {
          cat.pid = u.pid
          cat.sort = u.sort
        }
      })

      toast.add({ title: t('success.update_order'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const checkExist = async (criteria: { slug?: Models.LocalizedString, excludeId?: string }) => {
    try {
      const res = await $api<IApiResponse<{ slug: boolean }>>('/api/v1/admin/products/categories/check', {
        method: 'POST',
        body: criteria
      })
      return res.data
    } catch (error) {
      console.error(error)
      return { slug: false }
    }
  }

  const validate = async (opts: any): Promise<any[]> => {
    const errors: any[] = []
    const state = opts?.state || opts
    if (state?.slug) {
      const exists = await checkExist({
        slug: state.slug,
        excludeId: state._id
      })

      if (exists?.slug) {
        errors.push({
          name: 'slug',
          message: t('error.exist_slug')
        })
      }
    }
    return errors
  }

  return {
    categories,
    loading,
    treeCategories,
    duplicateData,
    schema,
    validate,

    getInitialFormData,
    fetchCategories,
    fetchCategory,
    saveCategory,
    toggleTrashCategory,
    deleteCategory,
    updateOrder,
    checkExist,

    setDuplicateData: store.setDuplicateData,
    clearDuplicateData: store.clearDuplicateData,

    exportData: async (format: 'csv' | 'json', params: any = {}) => {
      if (!currentRights.value.export) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }
      try {
        const res = await $api<IApiResponse<Models.ItemCategory[]>>('/api/v1/admin/products/categories/list', {
          method: 'POST',
          body: {
            limit: 5000,
            sort: 'sort',
            ...params
          }
        })
        const data = res.data || []
        const filename = `categories_export_${formatDate(new Date()).replace(/\//g, '-')}`

        if (format === 'json') {
          exportToJson(filename, data)
          return
        }

        // CSV Export
        const headers = ['title', 'slug', 'pid', 'description', 'displayOrder', 'attributes', 'tags']
        const rows = data.map(item => [
          JSON.stringify(item.title || {}),
          item.slug?.vi || Object.values(item.slug || {})[0] || '',
          (item.pid as any)?.slug?.vi || (item.pid as any)?.slug?.en || item.pid || '',
          JSON.stringify(item.description || {}),
          item.displayOrder || 0,
          item.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || '',
          item.tags?.join(',') || ''
        ])

        exportToCsv(filename, headers, rows)
      } catch (e: any) {
        toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      }
    }
  }
}
