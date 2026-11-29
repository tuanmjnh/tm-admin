import { storeToRefs } from 'pinia'
import { type MenuInput, type MenuItemInput, createMenuSchema } from '~~/shared/schemas/menu'
import { useMenuStore } from '~/stores/menu'

export const useAdminMenu = () => {
  const store = useMenuStore()
  const toast = useToast()
  const { t } = useI18n()
  const { initLocalizedField } = useContentLocale()
  const schema = createMenuSchema(t)

  const { menus, currentMenu, menuItems, treeItems, loading, nextCursor, builderSettings, sourceOptionsCache } = storeToRefs(store)
  const { clearSourceCache } = store
  const systemType = 'menu-position'
  const defaultMenu: MenuInput = {
    title: initLocalizedField(),
    slug: initLocalizedField(),
    position: 'custom',
    isActive: true,
    sort: 1,
    isDeleted: false,
    settings: store.getDefaultBuilderSettings(),
    items: []
  }

  const defaultMenuItem: MenuItemInput = {
    title: initLocalizedField(),
    type: 'url',
    url: initLocalizedField(),
    target: '_self',
    isVisible: true,
    sort: 0,
    permission: {
      type: 'public',
      roles: []
    },
    pid: null
  }

  // Actions
  const fetchMenus = async (params: any) => {
    store.setLoading('list', true)
    try {
      const res: any = await $api('/api/v1/admin/menu/list', {
        method: 'POST',
        body: params
      })
      if (params.cursor) {
        store.appendMenus(res.data)
      } else {
        store.setMenus(res.data)
      }
      store.setNextCursor(res.nextCursor)
    } catch (e) {
      // handleApiError(e)
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchMenu = async (id: string) => {
    store.setLoading('detail', true)
    try {
      const res: any = await $api(`/api/v1/admin/menu/${id}`)
      store.setCurrentMenu(res.data.menu)
      store.setMenuItems(res.data.items)
    } catch (e) {
      // handleApiError(e)
    } finally {
      store.setLoading('detail', false)
    }
  }

  const createMenu = async (data: Models.Menu) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api('/api/v1/admin/menu', {
        method: 'POST',
        body: data
      })
      toast.add({ title: t('success.create'), color: 'success' })
      if (res.data) store.addMenu(res.data)
    } catch (e) {
      // handleApiError(e)
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateMenu = async (id: string, data: Partial<MenuInput>) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api(`/api/v1/admin/menu/${id}`, {
        method: 'PUT',
        body: data
      })
      toast.add({ title: t('success.update'), color: 'success' })
      store.updateMenuInStore(id, res.data)
    } catch (e) {
      // handleApiError(e)
    } finally {
      store.setLoading('action', false)
    }
  }

  const saveMenu = async (data: Models.Menu) => {
    const isNew = !data._id
    store.setLoading('action', true)
    try {
      if (isNew) {
        const res: any = await $api('/api/v1/admin/menu', {
          method: 'POST',
          body: data
        })
        toast.add({ title: t('success.create'), color: 'success' })
        if (res.data) store.addMenu(res.data)
        return res.data
      } else {
        const res: any = await $api(`/api/v1/admin/menu/${data._id}`, {
          method: 'PUT',
          body: data
        })
        toast.add({ title: t('success.update'), color: 'success' })
        store.updateMenuInStore(data._id as string, res.data)
        return res.data
      }
    } catch (e: any) {
      throw e
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteMenu = async (ids: string[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/menu', {
        method: 'DELETE',
        body: { ids }
      })
      toast.add({ title: t('success.permanent'), color: 'success' })
      store.removeMenusFromStore(ids)
    } catch (e) {
      // handleApiError(e)
    } finally {
      store.setLoading('action', false)
    }
  }

  const restoreMenu = async (ids: string[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/menu', {
        method: 'PATCH',
        body: { ids, isDeleted: false }
      })
      toast.add({ title: t('success.restore'), color: 'success' })
      store.removeMenusFromStore(ids) // Remove from current view if viewing trash/active
    } catch (e) {
    } finally {
      store.setLoading('action', false)
    }
  }

  const softDeleteMenu = async (ids: string[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/menu', {
        method: 'PATCH',
        body: { ids, isDeleted: true }
      })
      toast.add({ title: t('success.trash'), color: 'success' })
      store.removeMenusFromStore(ids)
    } catch (e) {
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateMenuStructure = async (id: string, items: any[]) => {
    store.setLoading('action', true)
    try {
      await $api(`/api/v1/admin/menu/${id}/items`, {
        method: 'PUT',
        body: { items }
      })
      toast.add({ title: t('success.update'), color: 'success' })

      // We can refetch or just update local based on input, but backend might sanitize.
      // Ideally update store if backend returns success.
      // For now, let's assume we need to refresh full menu or trust the items passed are correct sort.
      // But actually, we should probably fetch menu again to get canonical structure especially if nesting changed.
      // Or update local state optimistically? The store.updateMenuStructure did optimistic update.
      // Let's replicate optimistic update.

      // We need to map 'items' back to 'menuItems' format and update store.
      // However, 'items' is flattened and contains properties.
      // Let's just re-fetch to be safe and clean.
      await fetchMenu(id)
    } catch (e) {
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateMenuSettings = async (id: string, settings: any) => {
    store.setLoading('action', true)
    try {
      const res: any = await $api(`/api/v1/admin/menu/${id}/settings`, {
        method: 'PATCH',
        body: settings
      })
      toast.add({ title: t('success.update'), color: 'success' })
      store.setBuilderSettings(res.data.settings)
    } catch (e) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('action', false)
    }
  }

  const fetchSourceOptions = async (type: string, query: string = '', limit: number = 10, page: number = 1, cursor?: string | number | null, withCount?: boolean): Promise<{ data: any[], total: number, nextCursor: string | number | null }> => {
    let endpoint = ''
    let method: 'GET' | 'POST' = 'GET'
    let body: any = undefined
    let queryParams: any = {
      q: query,
      limit,
      fields: '_id title slug name type status author publishedAt createdAt thumbnail pid level'
    }

    if (cursor) queryParams.cursor = cursor
    else queryParams.page = page

    // Internal withCount logic based on type if not explicitly provided
    const shouldFetchCount = withCount ?? (type.includes('category') || type.includes('tags'))

    switch (type) {
      case 'page':
        endpoint = '/api/v1/admin/content/pages/list'
        method = 'POST'
        body = { ...queryParams, sort: 'sort' }
        break
      case 'post':
        endpoint = '/api/v1/admin/content/posts/list'
        method = 'POST'
        body = { ...queryParams, type: 'post' }
        break
      case 'page_category':
      case 'post_category':
      case 'content_category':
        endpoint = '/api/v1/admin/content/categories/list'
        method = 'POST'
        body = { ...queryParams, sort: 'sort', withCount: shouldFetchCount }
        break
      case 'item':
        endpoint = '/api/v1/admin/products/items/list'
        method = 'POST'
        body = queryParams
        break
      case 'item_category':
        endpoint = '/api/v1/admin/products/categories/list'
        method = 'POST'
        body = { ...queryParams, sort: 'sort', withCount: shouldFetchCount }
        break
      case 'tags':
        endpoint = '/api/v1/admin/keywords/list'
        method = 'POST'
        body = queryParams
        break
      default: return { data: [], total: 0, nextCursor: null }
    }

    const cacheKey = JSON.stringify({ type, query, limit, page, cursor, withCount: shouldFetchCount })
    if (sourceOptionsCache.value[cacheKey]) {
      return sourceOptionsCache.value[cacheKey]
    }

    try {
      const options: any = { method }
      if (method === 'POST') options.body = body
      else options.query = queryParams

      const res: any = await $api(endpoint, options)
      const data = res.data || []
      let total = 0
      if (typeof res.total === 'number') {
        total = res.total
      } else if (res.pagination && typeof res.pagination.total === 'number') {
        total = res.pagination.total
      } else if (res.meta && typeof res.meta.total === 'number') {
        total = res.meta.total
      }
      const result = { data, total, nextCursor: res.nextCursor || res.pagination?.nextCursor || null }
      sourceOptionsCache.value[cacheKey] = result
      return result
    } catch (e) {
      // handled console.error('Error fetching menu source options', e)
      return { data: [], total: 0, nextCursor: null }
    }
  }

  const sortMenus = async (items: { _id: string; sort: number }[]) => {
    try {
      await $api('/api/v1/admin/menu/sort', {
        method: 'PUT',
        body: { items }
      })
      toast.add({ title: t('success.update'), color: 'success' })
    } catch (e) {
      // handleApiError(e)
    }
  }

  return {
    // State
    menus,
    currentMenu,
    menuItems,
    treeItems,
    loading,
    nextCursor,
    builderSettings,
    systemType,

    // Actions
    fetchMenus,
    fetchMenu,
    createMenu,
    updateMenu,
    saveMenu,
    deleteMenu,
    restoreMenu,
    softDeleteMenu,
    updateMenuStructure,
    updateMenuSettings,
    fetchSourceOptions,
    clearSourceCache,
    sortMenus,

    // Defaults
    defaultMenu,
    defaultMenuItem,
    schema
  }
}
