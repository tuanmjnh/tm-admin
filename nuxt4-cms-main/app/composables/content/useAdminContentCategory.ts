import { storeToRefs } from 'pinia'
import { type ContentCategoryInput, createContentCategorySchema } from '~~/shared/schemas/contentCategory'
import { exportToCsv, exportToJson } from '~~/shared/utils/helper'

const normalizeId = (val: any): string | number => {
  if (val && typeof val === 'object') {
    if (val.$oid) return val.$oid
    if (val._id) return normalizeId(val._id)
    return JSON.stringify(val)
  }
  return val
}

export const useAdminContentCategory = () => {
  const store = useContentCategoryStore()
  const { categories, loading, treeCategories, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/content/categories')
  const { user } = useAuth()
  const tenantId = computed(() => user.value?.tenantId || 'default')
  const { initLocalizedField, initLocalizedArrayField, getLocalizedValue, contentLocale } = useContentLocale()
  const { getOptionsList } = useSystemData()

  const { imageStorageMode } = useSystemConfig()
  const { formatDate } = useDateTime()
  const schema = createContentCategorySchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    const payload = {
      ...data,
      image: formatImage(data.image, mode),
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

  const defaultCategory: ContentCategoryInput = {
    title: initLocalizedField(),
    description: initLocalizedField(),
    slug: initLocalizedField(),
    fullPath: initLocalizedField(),
    tenantId: tenantId.value,
    pid: null,
    sort: 0,
    type: 'news', // Default type news, tutorial, case-study, event, promotion, review
    image: null,
    banner: null,
    thumbnail: null,
    gallery: [],
    attributes: [],
    tags: [],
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

  const categoryTypeFallbacks: Record<string, any> = {
    'news': { vi: 'Tin tức', en: 'News' },
    'tutorial': { vi: 'Hướng dẫn', en: 'Tutorial' },
    'case-study': { vi: 'Nghiên cứu điển hình', en: 'Case Study' },
    'event': { vi: 'Sự kiện', en: 'Event' },
    'promotion': { vi: 'Khuyến mãi', en: 'Promotion' },
    'review': { vi: 'Đánh giá', en: 'Review' }
  }

  const getCategoryTypeLabel = (type: string) => {
    if (!type) return ''
    const options = getOptionsList('content_category_type')
    const option = options?.find((o: any) => o.code === type)
    if (option) return getLocalizedValue(option.title)

    const fallback = categoryTypeFallbacks[type]
    if (fallback) return fallback[contentLocale.value] || fallback.en

    return type
  }

  const getCategoryLabel = (cat: any) => {
    if (!cat) return '-'
    if (typeof cat === 'object') return getLocalizedValue(cat.title) || cat._id || '-'
    const found = categories.value.find((c: any) => c._id === cat)
    return getLocalizedValue(found?.title) || cat
  }

  const categoryTypes = computed(() => {
    const options = getOptionsList('content_category_type')
    if (!options || options.length === 0) {
      return Object.keys(categoryTypeFallbacks).map(key => ({
        label: categoryTypeFallbacks[key][contentLocale.value] || categoryTypeFallbacks[key].en,
        value: key
      }))
    }
    return options.map((item: any) => ({
      label: getLocalizedValue(item.title) || item.code,
      value: item.code
    }))
  })

  const getInitialFormData = (parentId?: string): ContentCategoryInput => {
    if (duplicateData.value) {
      const data = {
        ...defaultCategory,
        ...duplicateData.value,
        _id: undefined
        // Reuse logic for titles if needed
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
      const res = await $api<IApiResponse<Models.ContentCategory[]>>('/api/v1/admin/content/categories/list', {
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
      // silent
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchCategory = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.ContentCategory>>(`/api/v1/admin/content/categories/${id}`)
      return res.data
    } catch (e: any) {
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const saveCategory = async (payload: ContentCategoryInput) => {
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
      const url = isNew ? '/api/v1/admin/content/categories' : `/api/v1/admin/content/categories/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'
      const body = preparePayload(payload)

      const res = await $api<IApiResponse<Models.ContentCategory>>(url, { method, body })
      const savedItem = res.data

      if (isNew) {
        store.addCategory(savedItem)
      } else {
        store.updateCategory(savedItem._id as string, savedItem)
      }

      toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
      return savedItem
    } catch (e: any) {
      // handled   toast.add({ title: t('common.error'), description: e.message, color: 'error' })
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
      await $api('/api/v1/admin/content/categories', {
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
      await $api('/api/v1/admin/content/categories', {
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
      await $api('/api/v1/admin/content/categories/order', { method: 'PUT', body: updates })

      // Optimistic update
      updates.forEach(u => {
        const cat = categories.value.find((c: any) => normalizeId(c._id) === normalizeId(u._id))
        if (cat) {
          cat.pid = u.pid
          cat.sort = u.sort
        }
      })
      // await fetchCategories(true) // Force refresh to ensure consistency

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
      const res = await $api<IApiResponse<{ slug: boolean }>>('/api/v1/admin/content/categories/check', {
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
    schema,
    validate,
    categories,
    loading,
    treeCategories,
    duplicateData,

    getInitialFormData,
    fetchCategories,
    fetchCategory,
    saveCategory,
    toggleTrashCategory,
    deleteCategory,
    updateOrder,
    checkExist,
    categoryTypeFallbacks,
    categoryTypes,
    getCategoryTypeLabel,
    getCategoryLabel,

    setDuplicateData: store.setDuplicateData,
    clearDuplicateData: store.clearDuplicateData,

    exportData: async (format: 'csv' | 'json', params: any = {}) => {
      if (!currentRights.value.export) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }
      try {
        const res = await $api<IApiResponse<Models.ContentCategory[]>>('/api/v1/admin/content/categories/list', {
          method: 'POST',
          body: {
            limit: 5000,
            sort: 'sort',
            ...params
          }
        })
        const data = res.data || []
        const filename = `content_categories_export_${formatDate(new Date()).replace(/\//g, '-')}`

        if (format === 'json') {
          exportToJson(filename, data)
          return
        }

        const headers = ['title', 'slug', 'pid', 'description', 'sort', 'attributes', 'tags']
        const rows = data.map(item => [
          JSON.stringify(item.title || {}),
          typeof item.slug === 'object' ? ((item.slug as any)?.vi || Object.values(item.slug || {})[0] || '') : (item.slug || ''),
          (item.pid as any)?.slug?.vi || (item.pid as any)?.slug?.en || (item.pid as any)?.slug || item.pid || '',
          JSON.stringify(item.description || {}),
          item.sort || 0,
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
