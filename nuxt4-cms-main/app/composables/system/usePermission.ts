// Listing dir
// Actually Nuxt imports might allow it if it's a shared util, but 'server/utils' is usually server-only.
// I should replicate the simple logic or move the util to a shared folder.
// For now, I'll replicate the logic to avoid import issues.

export const usePermission = (overridePath?: string | string[]) => {
  const { user } = useAuth()
  const route = useRoute()
  const { allowedRoutes: routes, routePathMap, routeChildrenByPathMap } = useSystemRoute()
  const nuxtApp = useNuxtApp()

  // Helper to normalize path (remove locale)
  const getNormalizedPath = (path: string) => {
    const i18n = nuxtApp.$i18n
    if (!i18n || !i18n.locale) return path

    // Manual strip, or use switchLocalePath('') if available, but manual is safer for just path string
    const locale = i18n.locale.value
    if (path.startsWith(`/${locale}/`)) {
      return path.replace(`/${locale}`, '') || '/'
    }
    if (path === `/${locale}`) return '/'
    return path
  }

  // Flatten user permissions
  const userPermissions = computed(() => {
    if (!user.value || !user.value.roles) return []
    const allPerms = user.value.roles.flatMap((r: any) => {
      // Direct permissions (backward compatibility)
      const directPerms = r.permissions || []

      // Derived from allowedRoutes (new structure)
      const routePerms = r.allowedRoutes?.flatMap((route: any) => route.permissions || []) || []

      return [...directPerms, ...routePerms]
    })
    return [...new Set(allPerms)].filter(p => typeof p === 'string')
  })

  // Permission matching logic (Client-side version of server/utils/permissions.ts)
  const hasPermission = (requiredPerm: string) => {
    const perms = userPermissions.value
    if (!requiredPerm) return true

    // We can't easily check Method here unless we associate action with method.
    // But SystemRoute permissions are strings like "POST:/api/...".
    // If we simply check if the user has specific strings in their list, it works.

    // Exact match
    if (perms.includes(requiredPerm)) return true

    // Prefix match (Implicit)
    // User has: /api/v1/admin/content
    // Required: GET:/api/v1/admin/content/posts
    // Logic: Split required into Method + Path.
    const [reqMethod, reqPath] = requiredPerm.includes(':')
      ? requiredPerm.split(':')
      : [null, requiredPerm]

    return perms.some((p: any) => {
      // User perm: "POST:/api/..." or "/api/..."
      const [uMethod, uPath] = p.includes(':') ? p.split(':') : [null, p]

      // Method must match if user perm specifies one
      if (uMethod && reqMethod && uMethod !== reqMethod) return false

      const cleanUPath = uPath || ''
      const checkPath = reqPath || ''

      if (cleanUPath === checkPath) return true
      if (checkPath.startsWith(cleanUPath)) {
        const rest = checkPath.slice(cleanUPath.length)
        return rest === '' || rest.startsWith('/')
      }

      return false
    })
  }

  // Check action relative to current route (or specific module path)
  const hasAccess = (action: string, modulePath?: string): boolean => {
    const targetPath = getNormalizedPath(modulePath || route.path)

    // 1. Check Module View (Requires finding current module logic)
    if (action.toLowerCase() === 'view') {
      const currentModule = routePathMap.value.get(targetPath)
      if (!currentModule) return false // No module = no access
      if (!currentModule.permissions || currentModule.permissions.length === 0) return true
      return currentModule.permissions.some(p => hasPermission(p))
    }

    // 2. Check Children Actions (create, edit, delete)
    // Optimization: Look up children directly using Parent Path -> Children Map
    const children = routeChildrenByPathMap.value.get(targetPath) || []

    const act = action.toLowerCase()

    // Find matching child node
    const childNode = children.find((r: any) => {
      const name = r.name.toLowerCase()
      // Check exact match (e.g. 'delete' node) or suffix match (e.g. 'posts-delete')
      return name === act || name.endsWith(`-${act}`)
    })

    if (!childNode) {
      if (act === 'edit' || act === 'update') {
        const updateNode = children.find((r: any) => {
          const name = r.name.toLowerCase()
          return name === 'edit' || name === 'update' || name.endsWith('-edit') || name.endsWith('-update')
        })
        if (updateNode && updateNode.permissions) {
          return updateNode.permissions.some(p => hasPermission(p))
        }
      }
      return false
    }

    if (!childNode.permissions || childNode.permissions.length === 0) return true

    const result = childNode.permissions.some(p => hasPermission(p))
    return result
  }

  // Optimized: Check all common rights in one pass
  const currentRights = computed(() => {
    const rights: any = {
      view: false,
      create: false,
      edit: false,
      delete: false,
      trash: false,
      history: false,
      builder: false,
      sessions: false,
      revoke_sessions: false,
      import: false,
      export: false
    }

    const pathsToCheck = Array.isArray(overridePath) ? overridePath : [overridePath || route.path]

    for (const rawPath of pathsToCheck) {
      if (!rawPath) continue
      const targetPath = getNormalizedPath(rawPath)

      // 1. Check Module View
      const currentModule = routePathMap.value.get(targetPath)
      if (currentModule) {
        if (!currentModule.permissions || currentModule.permissions.length === 0) {
          rights.view = true
        } else if (currentModule.permissions.some(p => hasPermission(p))) {
          rights.view = true
        }
      }

      // 2. Check Children Actions (create, edit, delete, trash, history)
      const children = routeChildrenByPathMap.value.get(targetPath) || []

      for (const child of children) {
        const name = child.name.toLowerCase()

        // Helper to check perm for this child
        const hasChildPermission = !child.permissions || child.permissions.length === 0 || child.permissions.some((p: any) => hasPermission(p))

        // Check actions
        if (!hasChildPermission) continue

        if (name === 'create' || name.endsWith('-create'))
          rights.create = true
        else if (name === 'edit' || name === 'update' || name.endsWith('-edit') || name.endsWith('-update'))
          rights.edit = true
        else if (name === 'delete' || name.endsWith('-delete'))
          rights.delete = true
        else if (name === 'trash' || name.endsWith('-trash'))
          rights.trash = true
        else if (name === 'history' || name.endsWith('-history'))
          rights.history = true
        else if (name === 'builder' || name.endsWith('-builder'))
          rights.builder = true
        else if (name === 'import' || name.endsWith('-import'))
          rights.import = true
        else if (name === 'export' || name.endsWith('-export'))
          rights.export = true
        else if (name === 'sessions' || name.endsWith('-sessions'))
          (rights as any).sessions = true
        else if (name.endsWith('-revoke'))
          (rights as any).revoke_sessions = true
      }
    }

    return rights
  })

  return {
    hasAccess,
    hasPermission,
    currentRights
  }
}
