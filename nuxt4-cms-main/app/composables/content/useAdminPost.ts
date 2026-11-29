import { storeToRefs } from 'pinia'
import { type PostInput, createPostSchema } from '~~/shared/schemas/post'
import { exportToCsv, exportToJson } from '~~/shared/utils/helper'

export const useAdminPost = () => {
  const store = usePostStore()
  const { posts, loading, canLoadMore, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/content/posts')
  const { initLocalizedField, initLocalizedArrayField } = useContentLocale()
  const { user } = useAuth()
  const tenantId = computed(() => user.value?.tenantId || 'default')
  const { imageStorageMode } = useSystemConfig()
  const schema = createPostSchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    // Form Format Data Sanitization
    const format = data.format || 'standard'
    const isDynamic = format === 'dynamic'

    // Clean format-specific fields
    const galleryItems = (isDynamic || format === 'gallery')
      ? (data.gallery?.filter((g: any) => g.url && g.url.trim()) || [])
      : []

    const media = (isDynamic || format === 'video' || format === 'audio')
      ? (data.media?.filter((m: any) => m.url && m.url.trim()) || [])
      : []

    const linkUrl = (isDynamic || format === 'link') ? (data.linkUrl?.trim() || '') : ''

    const quoteData = data.quote as any
    const hasQuoteContent = quoteData && (Object.values(quoteData.text || {}).some(v => v) || quoteData.author)
    const quote = (format === 'quote' || (isDynamic && hasQuoteContent)) ? {
      text: quoteData?.text || {},
      author: quoteData?.author || ''
    } : null

    const payload = {
      ...data,
      thumbnail: formatImage(data.thumbnail, mode),
      gallery: galleryItems.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || initLocalizedField(),
        excerpt: g.excerpt || initLocalizedField(),
        badge: g.badge || initLocalizedField(),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })),
      attributes: data.attributes?.filter((a: any) => a.k && a.k.trim() && a.v && a.v.trim()) || [],
      media,
      quote,
      linkUrl,
      categories: Array.isArray(data.categories)
        ? data.categories.map((c: any) => typeof c === 'string' ? c : c._id)
        : [],
      tags: Array.isArray(data.tags)
        ? data.tags.map((t: any) => typeof t === 'string' ? t : t._id || t.title || t)
        : [],
      author: data.author?.userId ? {
        userId: data.author.userId,
        name: data.author.name,
        avatar: formatImage(data.author.avatar, mode),
        url: data.author.url
      } : undefined,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt).getTime() : undefined,
      expiredAt: data.expiredAt ? new Date(data.expiredAt).getTime() : undefined
    }

    if (payload.seo) {
      payload.seo = {
        ...payload.seo,
        image: formatImage(payload.seo.image, mode)
      }
    }

    return payload
  }

  const defaultPost: PostInput = {
    title: initLocalizedField(),
    slug: initLocalizedField(),
    fullPath: initLocalizedField(),
    tenantId: tenantId.value,
    description: initLocalizedField(),
    content: initLocalizedField(),
    excerpt: initLocalizedField(),
    type: 'post',
    status: 'draft',
    categories: [],
    tags: [],
    attributes: [],
    format: 'standard',
    scheduledAt: null,
    expiredAt: null,
    seo: {
      title: initLocalizedField(),
      description: initLocalizedField(),
      keywords: initLocalizedArrayField(),
      image: null,
      ogType: 'article',
      robots: 'index, follow'
    },
    display: {
      flags: [],
      priority: 0,
      showOnHome: false
    },
    gallery: [],
    media: [],
    quote: null,
    views: 0,
    author: null as any,
    source: null
  }

  const getInitialFormData = (): Models.Content => {
    if (duplicateData.value) {
      const source = duplicateData.value
      const data = {
        ...defaultPost,
        ...source,
        title: source.title || initLocalizedField(),
        content: source.content || initLocalizedField(),
        excerpt: source.excerpt || initLocalizedField(),
        slug: initLocalizedField(),
        fullPath: initLocalizedField(),
        status: 'draft',
        scheduledAt: null,
        expiredAt: null,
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
    return JSON.parse(JSON.stringify(defaultPost))
  }

  const getPostFormData = (imgItem: any): Models.Content => {
    if (!imgItem) return JSON.parse(JSON.stringify(defaultPost))

    const newVal = JSON.parse(JSON.stringify(imgItem))

    return {
      ...defaultPost,
      ...newVal,
      title: newVal.title || initLocalizedField(),
      slug: newVal.slug || initLocalizedField(),
      fullPath: newVal.fullPath || initLocalizedField(),
      tenantId: newVal.tenantId || tenantId.value,
      description: newVal.description || initLocalizedField(),
      excerpt: newVal.excerpt || initLocalizedField(),
      content: newVal.content || initLocalizedField(),
      categories: Array.isArray(newVal.categories) ? newVal.categories.map((c: any) => typeof c === 'string' ? c : c._id) : [],
      author: newVal.author || null,
      quote: newVal.quote || null,
      source: newVal.source || null,
      tags: newVal.tags ? newVal.tags.map((t: any) => typeof t === 'string' ? t : t._id || t.title || t) : [],
      seo: {
        ...newVal.seo,
        title: newVal.seo?.title || initLocalizedField(),
        description: newVal.seo?.description || initLocalizedField(),
        keywords: newVal.seo?.keywords || initLocalizedArrayField(),
        image: newVal.seo?.image || null
      }
    }
  }

  const fetchPosts = async (params: any = {}, reset = false) => {
    if (store.loading.list && !reset) return
    if (reset) {
      store.resetState()
    }
    if (!store.canLoadMore && !reset) return

    store.setLoading('list', true)

    try {
      const res = await $api<IApiResponse<Models.Content[]>>('/api/v1/admin/content/posts/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: store.postsCursor,
          projection: 'title slug fullPath type status format author publishedAt createdAt updatedAt thumbnail views categories tags'
        }
      })

      const items = res.data
      if (items) {
        store.appendPosts(items, reset)
        store.setCursor(res.nextCursor)
      }
    } catch (e: any) {
      // silent
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchPost = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Content>>(`/api/v1/admin/content/posts/${id}`)
      return res.data
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const savePost = async (payload: Models.Content) => {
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
      const url = isNew ? '/api/v1/admin/content/posts' : `/api/v1/admin/content/posts/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'
      const body = preparePayload(payload)

      const res = await $api<IApiResponse<Models.Content>>(url, { method, body })
      const savedItem = res.data

      if (isNew) {
        store.prependPost(savedItem)
      } else {
        store.updatePost(savedItem._id as string, savedItem)
      }

      toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
      return savedItem
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: t(e.statusMessage), color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashPost = async (ids: string[], isDeleted: boolean) => {
    if ((isDeleted && !currentRights.value.trash) || (!isDeleted && !(currentRights.value as any).trash)) { // Check rights logic
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/content/posts', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removePosts(ids)
      toast.add({ title: t(isDeleted ? 'success.delete' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deletePost = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/content/posts', {
        method: 'DELETE',
        body: { ids }
      })
      store.removePosts(ids)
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
      const res = await $api<IApiResponse<{ slug: boolean }>>('/api/v1/admin/content/posts/check', {
        method: 'POST',
        body: { ...criteria, type: 'post' } // Enforce type post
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

  const postFormatOptions = computed(() => [
    { label: t('common.standard'), value: 'standard', icon: 'i-lucide-file-text' },
    { label: t('common.video'), value: 'video', icon: 'i-lucide-play-circle' },
    { label: t('common.audio'), value: 'audio', icon: 'i-lucide-mic' },
    { label: t('common.gallery'), value: 'gallery', icon: 'i-lucide-images' },
    { label: t('common.quote'), value: 'quote', icon: 'i-lucide-quote' },
    { label: t('common.link'), value: 'link', icon: 'i-lucide-link' },
    { label: t('common.dynamic'), value: 'dynamic', icon: 'i-lucide-layers' }
  ])

  const mediaTypeOptions = computed(() => [
    { label: t('common.video'), value: 'video', icon: 'i-lucide-play' },
    { label: t('common.audio'), value: 'audio', icon: 'i-lucide-music' },
    { label: t('content.iframe'), value: 'iframe', icon: 'i-lucide-code-2' },
    { label: t('content.embed'), value: 'embed', icon: 'i-lucide-file-code' }
  ])

  const getFormatLabel = (format?: string) => {
    return postFormatOptions.value.find(f => f.value === format)?.label || t('common.standard')
  }

  const getFormatIcon = (format?: string) => {
    return postFormatOptions.value.find(f => f.value === format)?.icon || 'i-lucide-file-text'
  }

  return {
    posts,
    loading,
    canLoadMore,
    duplicateData,
    schema,
    validate,
    checkExist,

    fetchPosts,
    fetchPost,
    savePost,
    toggleTrashPost,
    deletePost,
    getInitialFormData,
    getPostFormData,
    postFormatOptions,
    mediaTypeOptions,
    getFormatLabel,
    getFormatIcon,
    setDuplicateData: store.setDuplicateData,
    clearDuplicateData: store.clearDuplicateData,

    exportData: async (format: 'csv' | 'json', params: any = {}) => {
      if (!currentRights.value.export) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }
      try {
        const res = await $api<IApiResponse<Models.Content[]>>('/api/v1/admin/content/posts/list', {
          method: 'POST',
          body: {
            ...params,
            limit: 5000,
            cursor: null
          }
        })
        const data = res.data || []
        const filename = `posts_export_${formatDate(new Date()).replace(/\//g, '-')}`

        if (format === 'json') {
          exportToJson(filename, data)
          return
        }

        const headers = ['title', 'slug', 'status', 'categories', 'tags', 'format', 'content', 'excerpt', 'attributes']
        const rows = data.map(item => [
          JSON.stringify(item.title || {}),
          typeof item.slug === 'object' ? ((item.slug as any)?.vi || Object.values(item.slug || {})[0] || '') : (item.slug || ''),
          item.status || 'draft',
          (item.categories as any[])?.map((c: any) => typeof c === 'string' ? c : (typeof c?.slug === 'object' ? c.slug?.vi : c?.slug || c?._id)).join(',') || '',
          (item.tags as any[])?.join(',') || '',
          item.format || 'standard',
          JSON.stringify(item.content || {}),
          JSON.stringify(item.excerpt || {}),
          item.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
        ])

        exportToCsv(filename, headers, rows)
      } catch (e: any) {
        toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      }
    }
  }
}
