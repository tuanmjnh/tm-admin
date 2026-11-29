export const useNavMenu = () => {
  const { user } = useAuth()
  const navItems = useState<any[]>('navMenuWithItems', () => [])
  const loading = useState<boolean>('navMenuLoading', () => false)

  // Helper to build tree for MenuItems
  const buildMenuTree = (items: Models.MenuItem[]) => {
    const map = new Map<string, any>()
    items.forEach(item => {
      map.set(item._id, { ...item, children: [] })
    })

    const tree: any[] = []

    items.forEach(item => {
      const node = map.get(item._id)
      // Handle localized title here or later? Let's keep it raw and map later,
      // but we need to match the structure expected by the UI or normalizer
      // Normalized Node Structure: { label, icon, to, children, ... }

      const parentId = typeof item.pid === 'string' ? item.pid : (item.pid as any)?._id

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

  const fetchNavigation = async () => {
    loading.value = true
    try {
      if (!user.value || user.value.isRoot || ['system', 'staff', 'hr'].includes(user.value.type)) {
        // Use System Routes
        const { fetchAllowedRoutes, hierarchicalRoutes } = useSystemRoute()
        await fetchAllowedRoutes()
        // System routes are already hierarchical and processed by useSystemRoute
        // We just return them, the layout handles mapping SystemRoute -> NavItem
        // Or we can normalize here?
        // The layout's mapRouteToItem expects SystemRoute structure.
        // Let's normalize everything to a standard NavItem structure here so layout is simple.
        // But layout has specific logic for SystemRoute (router resolution etc).

        // For now, let's let layout handle SystemRoute mapping if we return a "type" or specific structure.
        // Or better: Abstract the mapping logic.
        // But modifying layout logic too much might be risky.
        // Let's stick to generating a tree of "Raw Items" and let the layout map them?
        // No, layout mapRouteToItem is specific to SystemRoute (uses route.path).
        // MenuItem uses item.url.

        // So I definitely need a new mapper in layout or here.
        navItems.value = hierarchicalRoutes.value.map(r => ({ ...r, _source: 'system' }))
      } else {
        // Customer or Supplier
        const position = user.value.type === 'customer' ? 'sidebar-customer' : 'sidebar-supplier'
        const res = await $api<{ success: boolean, data: { items: Models.MenuItem[] } }>(`/api/v1/public/menus/${position}`)

        if (res.success && res.data?.items) {
          const tree = buildMenuTree(res.data.items)
          navItems.value = tree.map(i => ({ ...i, _source: 'menu' }))
        } else {
          navItems.value = []
        }
      }
    } catch (e) {
      console.error('Failed to fetch navigation', e)
      navItems.value = []
    } finally {
      loading.value = false
    }
  }

  return {
    navItems,
    loading,
    fetchNavigation
  }
}
