import { storeToRefs } from 'pinia'
import { type KeywordInput, createKeywordSchema } from '~~/shared/schemas/keyword'

export const useAdminKeyword = () => {
  const store = useKeywordsStore()
  const { keywords, keywordsList, pagination, loading, loaded, canLoadMore, duplicateData, tagOptions, keywordOptions } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/content/keywords')
  const { syncKeywordsMode } = useSystemConfig()
  const schema = createKeywordSchema(t)

  const isLocalMode = computed(() => syncKeywordsMode.value === 'local')

  const defaultKeyword: KeywordInput = {
    title: '',
    slug: '',
    type: 'tag',
    scope: 'share',
    description: '',
    color: '#3B82F6',
    count: 0,
    isDeleted: false
  }

  const keywordTypeOptions = computed(() => [
    { label: t('common.tags'), value: 'tag' },
    { label: t('common.keywords'), value: 'keyword' },
    { label: t('common.hashtags'), value: 'hashtag' }
  ])

  const keywordScopeAllOptions = computed(() => [
    { label: t('keywords.scope_all'), value: null },
    { label: t('keywords.scope_share'), value: 'share' },
    { label: t('keywords.scope_content'), value: 'content' },
    { label: t('keywords.scope_item'), value: 'item' }
  ])

  const keywordScopeContentOptions = computed(() => [
    // { label: t('keywords.scope_all'), value: null },
    { label: t('keywords.scope_share'), value: 'share' },
    { label: t('keywords.scope_content'), value: 'content' }
  ])

  const keywordScopeItemOptions = computed(() => [
    // { label: t('keywords.scope_all'), value: null },
    { label: t('keywords.scope_share'), value: 'share' },
    { label: t('keywords.scope_item'), value: 'item' }
  ])

  const getInitialFormData = (): KeywordInput => {
    if (duplicateData.value) {
      const data = {
        ...defaultKeyword,
        ...duplicateData.value,
        _id: undefined,
        title: duplicateData.value.title + ' (Copy)',
        slug: undefined
      }
      store.clearDuplicateData()
      return JSON.parse(JSON.stringify(data))
    }
    return JSON.parse(JSON.stringify(defaultKeyword))
  }

  const fetchKeywords = async (params: { scope?: string | string[] | null, force?: boolean } = {}) => {
    // We still fetch from server even in local mode to populate the initial list/cache
    // but we might want to skip it if already loaded
    if (!params.force && loaded.value) return

    store.setLoading('options', true)
    try {
      const res = await $api<IApiResponse<Models.Keywords[]>>('/api/v1/admin/keywords/list', {
        method: 'POST',
        body: { limit: 0, scope: params.scope }
      })
      if (res?.data) {
        store.setKeywords(res.data)
      }
    } catch (e) {
      // Silent error for options
    } finally {
      store.setLoading('options', false)
    }
  }

  const fetchList = async (params: any, reset = false) => {
    // Even in local mode, we should ensure we have initial data IF we haven't loaded before
    if (isLocalMode.value && !loaded.value) {
      await fetchKeywords({ scope: params.scope })
    }

    if (isLocalMode.value) {
      if (reset) {
        store.setCanLoadMore(false)
        store.setPagination({ cursor: null, limit: pagination.value.limit })

        let filtered = keywords.value

        if (params.type) filtered = filtered.filter(k => k.type === params.type)
        if (params.q || params.search) {
          const q = (params.q || params.search).toLowerCase()
          filtered = filtered.filter(k =>
            (k.title && k.title.toLowerCase().includes(q)) ||
            (k.slug && k.slug.toLowerCase().includes(q))
          )
        }
        if (params.scope && params.scope !== 'all') {
          const inputScopes = Array.isArray(params.scope) ? params.scope : [params.scope]
          const expandedScopes = new Set<string>()
          for (const s of inputScopes) {
            if (!s || s === 'all') continue
            if (s === 'item') {
              expandedScopes.add('item')
              expandedScopes.add('share')
            } else if (s === 'content') {
              expandedScopes.add('content')
              expandedScopes.add('share')
            } else {
              expandedScopes.add(s)
            }
          }
          if (expandedScopes.size > 0) {
            filtered = filtered.filter(k => expandedScopes.has(k.scope))
          }
        }
        if (params.isDeleted !== undefined) {
          filtered = filtered.filter(k => (k.isDeleted || false) === params.isDeleted)
        } else {
          filtered = filtered.filter(k => !k.isDeleted)
        }

        // Sort by createdAt desc (Newest first)
        filtered.sort((a, b) => {
          const dateA = new Date(a.createdAt || 0).getTime()
          const dateB = new Date(b.createdAt || 0).getTime()
          return dateB - dateA
        })

        store.setKeywordsList(filtered)
      }
      return
    }

    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) {
      store.setPagination({ cursor: null, limit: pagination.value.limit })
      store.setCanLoadMore(true)
      store.setKeywordsList([])
    }

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.Keywords[]>>('/api/v1/admin/keywords/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })
      if (res.data) {
        const items = res.data
        store.addKeywordsList(items)
        store.setPagination({ cursor: res.nextCursor, limit: pagination.value.limit })
        store.setCanLoadMore(!!res.nextCursor)
      }
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchKeyword = async (id: string) => {
    if (isLocalMode.value) {
      return keywords.value.find(k => k._id === id)
    }

    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Keywords>>(`/api/v1/admin/keywords/${id}`)
      return res.data
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('item', false)
    }
  }

  const saveKeyword = async (payload: KeywordInput) => {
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
      if (isLocalMode.value) {
        const savedItem: Models.Keywords = {
          ...JSON.parse(JSON.stringify(payload)),
          _id: payload._id || `local_${Date.now()}`,
          createdAt: (payload as any).createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        } as any

        if (isNew) {
          store.addKeywordsList([savedItem])
          store.setKeywords([savedItem])
        } else {
          store.updateKeywordItem(savedItem._id as string, savedItem)
        }

        toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
        return true
      }

      const url = isNew ? '/api/v1/admin/keywords' : `/api/v1/admin/keywords/${payload._id}`
      const method = isNew ? 'POST' : 'PUT'

      const res = await $api<IApiResponse<Models.Keywords>>(url, { method, body: payload })
      const savedItem = res.data

      if (isNew) {
        store.addKeywordsList([savedItem])
        // Also update options cache locally
        store.setKeywords([...keywords.value, savedItem])
      } else {
        store.updateKeywordItem(savedItem._id as string, savedItem)
      }

      toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashKeyword = async (ids: string[], isDeleted: boolean) => {
    if ((isDeleted && !currentRights.value.trash) || (!isDeleted && !(currentRights.value as any).trash)) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      if (isLocalMode.value) {
        ids.forEach(id => {
          const item = keywords.value.find(k => k._id === id)
          if (item) {
            store.updateKeywordItem(id, {
              ...item,
              isDeleted,
              deletedAt: isDeleted ? Date.now() : null as any
            })
          }
        })
        store.removeKeywords(ids)
        toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
        return true
      }

      await $api('/api/v1/admin/keywords', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })
      store.removeKeywords(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteKeyword = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.setLoading('action', true)
    try {
      if (!isLocalMode.value) {
        await $api('/api/v1/admin/keywords', {
          method: 'DELETE',
          body: { ids }
        })
      }
      store.removeKeywords(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const addLocalKeyword = (title: string, type: 'tag' | 'keyword' | 'hashtag' = 'tag', scope: 'item' | 'content' | 'share' = 'share') => {
    // Check validity/dupes
    if (!title) return
    const exists = keywords.value.find((k: Models.Keywords) => k.title.toLowerCase() === title.toLowerCase() && k.type === type)
    if (!exists) {
      // optimistic add (or real add if API supports it, but usually tags are created on save of item/post or explicitly)
      // Here we just add to store state as a "new" tag so it shows in UI
      const newItem = {
        _id: `temp_${Date.now()}`,
        title: title,
        slug: '',
        type: type,
        scope: scope,
        color: '#3b82f6',
        description: '',
        count: 0,
        isDeleted: false
      } as any
      store.setKeywords([...keywords.value, newItem])
    }
  }

  return {
    keywords,
    keywordsList,
    pagination,
    loading,
    canLoadMore,
    duplicateData,
    tagOptions,
    keywordOptions,
    keywordTypeOptions,
    keywordScopeAllOptions,
    keywordScopeContentOptions,
    keywordScopeItemOptions,
    schema,
    isLocalMode,
    getInitialFormData,
    fetchKeywords,
    fetchList,
    fetchKeyword,
    saveKeyword,
    toggleTrashKeyword,
    deleteKeyword,
    addLocalKeyword,
    setDuplicateData: store.setDuplicateData,
    clearDuplicateData: store.clearDuplicateData
  }
}
