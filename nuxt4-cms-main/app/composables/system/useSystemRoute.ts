import { createSystemRouteSchema } from '~~/shared/schemas/systemRoute'

export const useSystemRoute = () => {
  const { t } = useNuxtApp().$i18n
  const schema = createSystemRouteSchema(t)
  // State
  const adminRoutes = useState<Models.SystemRoute[]>('systemRouteAdminRoutes', () => [])
  const allowedRoutes = useState<Models.SystemRoute[]>('systemRouteAllowedRoutes', () => [])
  const loading = useState<boolean>('systemRouteLoading', () => false)

  // Actions
  const fetchAllowedRoutes = async (force = false) => {
    if (allowedRoutes.value.length > 0 && !force) return allowedRoutes.value

    loading.value = true
    try {
      const res = await $api<{ success: boolean, data: Models.SystemRoute[] }>('/api/auth/routes')
      if (res.success && res.data) allowedRoutes.value = res.data
      // if (res.success && res.data) {
      //   // SC: Strip /admin prefix
      //   allowedRoutes.value = res.data.map(r => ({
      //     ...r,
      //     path: r.path.replace(/^\/admin/, '') || '/'
      //   }))
      // }
      return allowedRoutes.value
    } catch (error) {
      console.error('Failed to fetch allowed routes', error)
      return []
    } finally {
      loading.value = false
    }
  }

  const fetchAdminRoutes = async (force = false) => {
    if (adminRoutes.value.length > 0 && !force) return adminRoutes.value

    loading.value = true
    try {
      const res = await $api<{ success: boolean, data: { data: Models.SystemRoute[] } | Models.SystemRoute[] }>
        ('/api/v1/admin/system/routes/list', {
          method: 'POST',
          body: { limit: 1000, sort: 'sort' }
        })

      if (res?.data) {
        const list = (res.data as any).items || (res.data as any).data || res.data
        if (Array.isArray(list)) {
          adminRoutes.value = list
          // // SC: Strip /admin prefix
          // adminRoutes.value = list.map((r: any) => ({
          //   ...r,
          //   path: r.path.replace(/^\/admin/, '') || '/'
          // }))
        }
      }
      return adminRoutes.value
    } catch (error) {
      console.error('Failed to fetch admin routes', error)
      return []
    } finally {
      loading.value = false
    }
  }

  const saveRoute = async (data: any) => {
    loading.value = true
    try {
      const isNew = !data._id
      const method = isNew ? 'POST' : 'PUT'
      const url = isNew ? '/api/v1/admin/system/routes' : `/api/v1/admin/system/routes/${data._id}`

      const res = await $api<{ success: boolean, data: Models.SystemRoute }>(url, { method, body: data })

      if (res.data) {
        if (isNew) {
          adminRoutes.value.push(res.data)
        } else {
          const index = adminRoutes.value.findIndex(r => r._id === res.data._id)
          if (index !== -1) {
            adminRoutes.value[index] = res.data
          }
        }
      }
      return res.data
    } finally {
      loading.value = false
    }
  }

  const updateRouteOrder = async (updates: any[]) => {
    try {
      await $api('/api/v1/admin/system/routes/order', { method: 'PUT', body: updates })
      await fetchAdminRoutes(true)
    } catch (e) {
      console.error(e)
    }
  }

  // Helper to build tree
  const buildTree = (items: Models.SystemRoute[]) => {
    const map = new Map<string, any>()
    items.forEach(item => {
      map.set(item._id, { ...item, children: [] })
    })

    const tree: Models.SystemRoute[] = []

    items.forEach(item => {
      const node = map.get(item._id)
      const parentId = typeof item.parent === 'string'
        ? item.parent
        : (item.parent as any)?._id

      if (parentId && map.has(parentId)) {
        map.get(parentId).children.push(node)
      } else {
        tree.push(node)
      }
    })

    const sortNodes = (nodes: any[]) => {
      if (!nodes) return
      nodes.sort((a, b) => (a.sort || 0) - (b.sort || 0))
      nodes.forEach(node => {
        if (node.children && node.children.length > 0) {
          sortNodes(node.children)
        }
      })
    }

    sortNodes(tree)
    return tree
  }

  // Getters
  const hierarchicalRoutes = computed(() => {
    if (!allowedRoutes.value || allowedRoutes.value.length === 0) return []
    const visibleRoutes = allowedRoutes.value.filter((r: any) => r.isVisible)
    return buildTree(visibleRoutes)
  })

  const treeRoutes = computed(() => {
    if (!adminRoutes.value || adminRoutes.value.length === 0) return []
    return buildTree(adminRoutes.value)
  })

  const routePathMap = computed(() => {
    const map = new Map<string, Models.SystemRoute>()
    allowedRoutes.value.forEach(r => map.set(r.path, r))
    return map
  })

  const routeChildrenMap = computed(() => {
    const map = new Map<string, Models.SystemRoute[]>()
    allowedRoutes.value.forEach(r => {
      const parentId = typeof r.parent === 'string' ? r.parent : (r.parent as any)?._id
      if (parentId) {
        if (!map.has(parentId)) map.set(parentId, [])
        map.get(parentId)!.push(r)
      }
    })
    return map
  })

  const routeChildrenByPathMap = computed(() => {
    const map = new Map<string, Models.SystemRoute[]>()

    const idMap = new Map<string, Models.SystemRoute>()
    allowedRoutes.value.forEach(r => idMap.set(r._id, r))

    allowedRoutes.value.forEach(r => {
      const parentId = typeof r.parent === 'string' ? r.parent : (r.parent as any)?._id
      if (parentId && idMap.has(parentId)) {
        const parentPath = idMap.get(parentId)!.path
        if (!map.has(parentPath)) map.set(parentPath, [])
        map.get(parentPath)!.push(r)
      }
    })
    return map
  })

  return {
    routes: adminRoutes,
    adminRoutes,
    schema,
    allowedRoutes,
    loading,
    fetchAdminRoutes,
    fetchAllowedRoutes,
    saveRoute,
    updateRouteOrder,
    hierarchicalRoutes,
    treeRoutes,
    routePathMap,
    routeChildrenMap,
    routeChildrenByPathMap
  }
}
