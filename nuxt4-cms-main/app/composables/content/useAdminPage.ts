import { storeToRefs } from 'pinia'
import { type PageInput, createPageSchema } from '~~/shared/schemas/page'
import { exportToCsv, exportToJson } from '~~/shared/utils/helper'

export const useAdminPage = () => {
  const store = usePageStore()
  const { pages, loading, pagesTree, pageParentOptions, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/content/pages')
  const { initLocalizedField, initLocalizedArrayField } = useContentLocale()
  const { imageStorageMode } = useSystemConfig()
  const { formatDate } = useDateTime()
  const schema = createPageSchema(t)

  const templateOptions = computed(() => ([
    { label: t('content.templates.default'), value: 'default' },
    { label: t('content.templates.full_width'), value: 'full_width' },
    { label: t('content.templates.landing'), value: 'landing' },
    { label: t('content.templates.contact'), value: 'contact' }
  ]))

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    const payload = {
      ...data,
      thumbnail: formatImage(data.thumbnail, mode),
      gallery: Array.isArray(data.gallery) ? data.gallery.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || initLocalizedField(),
        excerpt: g.excerpt || initLocalizedField(),
        badge: g.badge || initLocalizedField(),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })) : [],
      attributes: data.attributes?.filter((a: any) => a.k && a.k.trim() && a.v && a.v.trim()) || [],
      parent: (data.parent && typeof data.parent === 'object') ? data.parent._id : data.parent,
      author: data.author?.userId ? {
        userId: data.author.userId,
        name: data.author.name,
        avatar: formatImage(data.author.avatar, mode),
        url: data.author.url
      } : undefined
    }

    if (payload.seo) {
      payload.seo = {
        ...payload.seo,
        image: formatImage(payload.seo.image, mode)
      }
    }

    return payload
  }

  const defaultPage: PageInput = {
    title: initLocalizedField(),
    slug: initLocalizedField(),
    fullPath: initLocalizedField(),
    tenantId: 'default',
    content: initLocalizedField(),
    excerpt: initLocalizedField(),
    type: 'page',
    status: 'draft',
    template: 'default',
    sort: 0,
    parent: null,
    tags: [],
    attributes: [],
    seo: {
      title: initLocalizedField(),
      description: initLocalizedField(),
      keywords: initLocalizedArrayField(),
      image: null,
      ogType: 'website',
      robots: 'index, follow'
    },
    display: {
      flags: [],
      priority: 0,
      showOnHome: false
    },
    gallery: [],
    views: 0,
    author: null as any,
    source: null
  }

  const getInitialFormData = (): Models.Content => {
    if (duplicateData.value) {
      const source = duplicateData.value
      const data = {
        ...defaultPage,
        ...source,
        title: source.title || initLocalizedField(),
        content: source.content || initLocalizedField(),
        excerpt: source.excerpt || initLocalizedField(),
        slug: initLocalizedField(),
        fullPath: initLocalizedField(),
        status: 'draft',
        seo: {
          ...source.seo,
          title: source.seo?.title || initLocalizedField(),
          description: source.seo?.description || initLocalizedField(),
          keywords: source.seo?.keywords || initLocalizedArrayField(),
          image: source.seo?.image || null
        },
        _id: undefined,
        createdAt: undefined,
        updatedAt: undefined,
        publishedAt: undefined
      }
      store.clearDuplicateData()
      return JSON.parse(JSON.stringify(data))
    }

    return JSON.parse(JSON.stringify(defaultPage))
  }

  const fetchPages = async (params: any = {}, force = false) => {
    if (Object.keys(params).length === 0 && pages.value.length && !force) return

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.Content[]>>('/api/v1/admin/content/pages/list', {
        method: 'POST',
        body: {
          limit: 1000,
          sort: 'sort',
          projection: 'title slug fullPath type status author publishedAt createdAt updatedAt thumbnail views categories tags parent',
          ...params
        }
      })
      if (res?.data) {
        const list = res.data
        store.setPages(list)
      }
    } catch (e: any) {
      // silent
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchPage = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Content>>(`/api/v1/admin/content/pages/${id}`)
      return res.data
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const savePage = async (payload: Models.Content) => {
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
      const url = isNew ? '/api/v1/admin/content/pages' : `/api/v1/admin/content/pages/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'
      const body = preparePayload(payload)

      const res = await $api<IApiResponse<Models.Content>>(url, { method, body })
      const savedItem = res.data

      if (isNew) {
        store.addPage(savedItem)
      } else {
        store.updatePage(savedItem._id as string, savedItem)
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

  const updateOrder = async (updates: any[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/content/pages/order', { method: 'PUT', body: updates })

      updates.forEach(u => {
        const p = pages.value.find(p => p._id === u._id)
        if (p) {
          p.parent = u.parent
          p.sort = u.sort
        }
      })
      toast.add({ title: t('success.update_order'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      await fetchPages({}, true)
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashPage = async (ids: string[], isDeleted: boolean) => {
    if ((isDeleted && !currentRights.value.trash) || (!isDeleted && !(currentRights.value as any).trash)) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/content/pages', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removePages(ids)
      toast.add({ title: t(isDeleted ? 'success.delete' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deletePage = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/content/pages', {
        method: 'DELETE',
        body: { ids }
      })
      store.removePages(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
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
      const res = await $api<IApiResponse<{ slug: boolean }>>('/api/v1/admin/content/pages/check', {
        method: 'POST',
        body: { ...criteria, type: 'page' } // Enforce type page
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
    pages,
    loading,
    pagesTree,
    pageParentOptions,
    duplicateData,
    schema,
    validate,
    checkExist,
    templateOptions,

    fetchPages,
    fetchPage,
    savePage,
    updateOrder,
    toggleTrashPage,
    deletePage,
    getInitialFormData,

    setDuplicateData: store.setDuplicateData,
    clearDuplicateData: store.clearDuplicateData,

    exportData: async (format: 'csv' | 'json', params: any = {}) => {
      if (!currentRights.value.export) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }
      try {
        const res = await $api<IApiResponse<Models.Content[]>>('/api/v1/admin/content/pages/list', {
          method: 'POST',
          body: {
            ...params,
            limit: 5000,
            cursor: null
          }
        })
        const data = res.data || []
        const filename = `pages_export_${formatDate(new Date()).replace(/\//g, '-')}`

        if (format === 'json') {
          exportToJson(filename, data)
          return
        }

        const headers = ['title', 'slug', 'status', 'parent', 'template', 'sort', 'content', 'excerpt', 'tags', 'attributes']
        const rows = data.map(item => [
          JSON.stringify(item.title || {}),
          typeof item.slug === 'object' ? ((item.slug as any)?.vi || Object.values(item.slug || {})[0] || '') : (item.slug || ''),
          item.status || 'draft',
          (item.parent as any)?.slug?.vi || (item.parent as any)?.slug?.en || (item.parent as any)?.slug || item.parent || '',
          item.template || 'default',
          item.sort || 0,
          JSON.stringify(item.content || {}),
          JSON.stringify(item.excerpt || {}),
          item.tags?.join(',') || '',
          item.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
        ])

        exportToCsv(filename, headers, rows)
      } catch (e: any) {
        toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      }
    }
  }
}
