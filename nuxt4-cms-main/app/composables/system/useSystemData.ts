import { createSystemDataSchema } from '~~/shared/schemas/systemData'

export const useSystemData = () => {
  const nuxtApp = useNuxtApp()
  let toast: any
  try {
    if (getCurrentInstance()) toast = useToast()
  } catch (e) {}
  const { t } = nuxtApp.$i18n as any
  const { contentLocale } = useContentLocale()
  const schema = createSystemDataSchema(t)
  const items = useState<any[]>('systemDataItems', () => [])
  const pagination = useState('systemDataPagination', () => ({
    cursor: null as any,
    limit: 20,
    canLoadMore: true
  }))
  const loading = useState('systemDataLoading', () => ({
    list: false,
    create: false,
    update: false,
    delete: false
  }))

  const types = useState<string[]>('systemDataTypes', () => [])
  const optionsCache = useState<Record<string, any[]>>('systemDataOptionsCache', () => ({}))
  const optionsCacheTime = useState<Record<string, number>>('systemDataOptionsCacheTime', () => ({}))
  const lastFetchedTypes = useState<number>('systemDataLastFetchedTypes', () => 0)

  // Use config service or hardcode
  const TTL = 5 * 60 * 1000 // 5 minutes

  async function fetchList(params: any = {}, reset = false) {
    if (loading.value.list && !reset) return
    if (!pagination.value.canLoadMore && !reset) return

    if (reset) {
      pagination.value.cursor = null
      pagination.value.canLoadMore = true
    }

    loading.value.list = true
    try {
      const res = await $api<IApiResponse<any[]>>('/api/v1/admin/system/data/list', {
        method: 'POST',
        body: {
          cursor: pagination.value.cursor,
          limit: pagination.value.limit,
          ...params
        }
      })

      const newData = res.data || []
      if (reset) {
        items.value = newData
      } else {
        items.value = [...items.value, ...newData]
      }

      pagination.value.cursor = res.nextCursor || null
      pagination.value.canLoadMore = !!res.nextCursor
    } catch (e) {
      // console.error(e)
    } finally {
      loading.value.list = false
    }
  }

  async function fetchTypes(force = false) {
    if (!force && Date.now() - lastFetchedTypes.value < TTL && types.value.length > 0) return

    try {
      const { data } = await $api<IApiResponse<string[]>>('/api/v1/admin/system/data', { params: { types: true } })
      types.value = data || []
      lastFetchedTypes.value = Date.now()
    } catch (e) {
      // console.error(e)
    }
  }

  function addLocalType(type: string) {
    if (type && !types.value.includes(type)) {
      types.value.push(type)
    }
  }

  async function createItem(payload: any) {
    loading.value.create = true
    try {
      const { data: newItem } = await $api<IApiResponse<any>>('/api/v1/admin/system/data', {
        method: 'POST',
        body: payload
      })

      if (newItem) {
        items.value.unshift(newItem)

        // Update Cache
        const cache = optionsCache.value[newItem.type]
        if (cache) {
          optionsCache.value[newItem.type] = [...cache, newItem]
        }
      }

      if (toast) toast.add({ title: t('success.create'), color: 'success' })
      return true
    } catch (e) {
      console.error(e)
      return false
    } finally {
      loading.value.create = false
    }
  }

  async function updateItem(id: string, payload: any) {
    loading.value.update = true
    try {
      const { data: updatedItem } = await $api<IApiResponse<any>>(`/api/v1/admin/system/data/${id}`, {
        method: 'PUT',
        body: payload
      })

      if (updatedItem) {
        const index = items.value.findIndex(i => i._id === id)
        if (index !== -1) {
          items.value[index] = updatedItem
        }

        // Update Cache
        const type = updatedItem.type
        const cache = optionsCache.value[type]
        if (cache) {
          const cacheIdx = cache.findIndex((i: any) => i._id === id)
          if (cacheIdx !== -1) {
            const newCache = [...cache]
            newCache[cacheIdx] = updatedItem
            optionsCache.value[type] = newCache
          } else {
            optionsCache.value[type] = [...cache, updatedItem]
          }
        }
        // Remove from other caches if type changed
        for (const key in optionsCache.value) {
          if (key !== type) {
            const cache = optionsCache.value[key]
            if (cache) {
              optionsCache.value[key] = cache.filter((i: any) => i._id !== id)
            }
          }
        }
      }

      if (toast) toast.add({ title: t('success.update'), color: 'success' })
      return true
    } catch (e) {
      console.error(e)
      return false
    } finally {
      loading.value.update = false
    }
  }

  async function toggleTrashSystemData(ids: string[], isDeleted: boolean) {
    loading.value.delete = true
    try {
      await $api<IApiResponse>('/api/v1/admin/system/data', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      // Local Update
      items.value = items.value.filter(i => !ids.includes(i._id))

      // Update Cache (Remove if moved to trash)
      if (isDeleted) {
        for (const key in optionsCache.value) {
          const cache = optionsCache.value[key]
          if (cache) {
            optionsCache.value[key] = cache.filter((i: any) => !ids.includes(i._id))
          }
        }
      }

      if (toast) toast.add({ title: t(isDeleted ? 'success.delete' : 'success.restore'), color: 'success' })
      return true
    } catch (e) {
      // console.error(e)
      return false
    } finally {
      loading.value.delete = false
    }
  }

  async function deleteSystemData(ids: string[]) {
    loading.value.delete = true
    try {
      await Promise.all(ids.map(id => $api<IApiResponse>(`/api/v1/admin/system/data/${id}`, { method: 'DELETE' })))

      // Local Update
      items.value = items.value.filter(i => !ids.includes(i._id))

      // Update Cache
      for (const key in optionsCache.value) {
        const cache = optionsCache.value[key]
        if (cache) {
          optionsCache.value[key] = cache.filter((i: any) => !ids.includes(i._id))
        }
      }

      if (toast) toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e) {
      // console.error(e)
      return false
    } finally {
      loading.value.delete = false
    }
  }

  async function sortSystemData(items: Models.SystemData[]) {
    loading.value.update = true
    try {
      const updates = items.map((item: any, index: number) => ({
        _id: item._id,
        sort: index
      }))

      await $api('/api/v1/admin/system/data/sort', {
        method: 'PUT',
        body: updates
      })

      // Update local cache/state if necessary?
      // Theoretically, the local state 'items' is already updated by the UI before calling this.
      // But we should update the cache for the specific type if it exists
      if (items.length > 0) {
        const type = items[0]?.type
        if (type && optionsCache.value[type]) {
          // We might need to resort the cache?
          // For now, let's just invalidate the cache time so next fetch gets sorted list
          // Or assume list is used for simple display.
          // Setting cache directly if it contains these items:
          optionsCacheTime.value[type] = 0 // Invalidate to force refetch next time or sort manually
        }
      }

      // No toast needed usually for drag-drop unless error
      return true
    } catch (e) {
      console.error(e)
      if (toast) toast.add({ title: t('error.server'), color: 'error' })
      return false
    } finally {
      loading.value.update = false
    }
  }

  async function fetchOptions(type: string, force = false) {
    if (!force && optionsCache.value[type] && Date.now() - (optionsCacheTime.value[type] || 0) < TTL) {
      return optionsCache.value[type]
    }

    try {
      const { data } = await $api<IApiResponse<any[]>>('/api/v1/admin/system/data', { params: { type, limit: 0, _getAll: true } })
      const result = data || []
      optionsCache.value[type] = result
      optionsCacheTime.value[type] = Date.now()
      return result
    } catch (e) {
      // console.error(e)
      return []
    }
  }

  async function fetchEssentials(force = false) {
    // Check if we already have the essential data cached recently
    const essentialTypes = ['uom', 'currency', 'order_status', 'social', 'price_type']
    const allCached = essentialTypes.every(t => optionsCache.value[t] && Date.now() - (optionsCacheTime.value[t] || 0) < TTL)

    if (!force && allCached) return

    try {
      const { data } = await $api<IApiResponse<Record<string, any[]>>>('/api/v1/public/data')

      if (data) {
        Object.keys(data).forEach(key => {
          optionsCache.value[key] = data[key]
          optionsCacheTime.value[key] = Date.now()
        })
      }
    } catch (e) {
      console.error('Failed to fetch essential system data', e)
    }
  }

  return {
    items,
    pagination,
    loading,
    schema,
    types,
    fetchList,
    fetchTypes,
    createItem,
    updateItem,
    toggleTrashSystemData,
    deleteSystemData,
    addLocalType,
    fetchOptions,
    fetchEssentials,
    sortSystemData,
    getOptionsList: (type: string) => optionsCache.value[type] || [],
    getOptionTitle: (type: string, code: string) => {
      const options = optionsCache.value[type] || []
      const option = options.find((i: any) => i.code === code)
      if (!option) return code
      const titleObj = option.title || {}
      return titleObj[contentLocale.value] || titleObj['en'] || Object.values(titleObj)[0] || code
    }
  }
}
