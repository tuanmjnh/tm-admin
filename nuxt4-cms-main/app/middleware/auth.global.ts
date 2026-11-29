export default defineNuxtRouteMiddleware(async (to, from) => {
  try {
    const nuxtApp = useNuxtApp()
    const i18n = nuxtApp.$i18n as any
    const localePath = useLocalePath()

    // Helper to strip locale
    const getPathWithoutLocale = (path: string) => {
      const localeSelection = i18n?.locale?.value || 'vi'
      // Check if path starts with /<locale>/
      if (path.startsWith(`/${localeSelection}/`)) {
        return path.replace(`/${localeSelection}`, '') || '/'
      }
      // Also handle case where path IS just /<locale>
      if (path === `/${localeSelection}`) {
        return '/'
      }
      return path
    }

    const targetPath = getPathWithoutLocale(to.path)

    // Skip check for Error pages or specific auth routes
    // Skip check for Error pages or specific public routes (auth, legal)
    if (
      targetPath === '/403' ||
      targetPath.startsWith('/auth') ||
      targetPath === '/chinh-sach-bao-mat' ||
      targetPath === '/privacy-policy' ||
      targetPath === '/dieu-khoan' ||
      targetPath === '/terms'
    ) return

    const { user, token, fetchUser, refreshAccessToken } = useAuth()
    const { allowedRoutes, fetchAllowedRoutes } = useSystemRoute()

    // 1. Logic for Login Page: Redirect IF already authenticated
    if (targetPath === '/login') {
      // If no token, attempt one refresh (might have refresh cookie)
      if (!token.value) {
        await refreshAccessToken()
      }
      // If still have token (or found one), redirect away from login
      if (token.value) {
        return navigateTo((to.query.redirect as string) || '/')
      }
      return // Allow staying on login
    }

    // 2. Not logged in -> Try Refresh -> Redirect to Login if failed
    if (!token.value) {
      const success = await refreshAccessToken()
      if (!success) {
        return navigateTo(localePath({ path: '/login', query: { redirect: to.fullPath } }))
      }
    }

    // 3. Fetch User Info (if missing)
    if (token.value && !user.value) {
      await fetchUser()
    }
    if (!user.value) {
      return navigateTo(localePath({ path: '/login', query: { redirect: to.fullPath } }))
    }

    // 3. Get Allowed Routes from Server (Authority)

    if (allowedRoutes.value.length === 0) {
      await fetchAllowedRoutes()
    }

    const myRoutes = allowedRoutes.value || []

    // 4. CHECK PERMISSION (Recursive Logic)

    // Bypass permission check for common authenticated pages
    if (targetPath === '/profile' || targetPath === '/notify') return

    // Special Guard for root-only routes to avoid leaks via parent permission
    if ((targetPath.startsWith('/root') || targetPath.startsWith('/system/seed')) && !user.value?.isRoot) {
      const toast = useToast()
      toast.add({
        title: i18n?.t?.('common.error') || 'Error',
        description: i18n?.t?.('error.access_denied') || 'Access denied',
        color: 'error'
      })
      return navigateTo(localePath('/'))
    }

    // Logic to check if targetPath is in allowedRoutes tree
    // Always allow root path ('/') for authenticated users to access Dashboard
    // Root bypass: always allow if isRoot is true
    let isAllowed = targetPath === '/' || !!user.value?.isRoot

    // Allow Customer Portal
    if (!isAllowed && user.value?.type === 'customer' && targetPath.startsWith('/customer')) {
      isAllowed = true
    }

    // Allow Supplier Portal
    if (!isAllowed && user.value?.type === 'supplier' && targetPath.startsWith('/supplier')) {
      isAllowed = true
    }

    if (!isAllowed) {
      isAllowed = checkPathPermission(targetPath, myRoutes)
    }

    if (!isAllowed) {
      // Treat root specially: if user is logged in but technically "/" isn't explicitly in their list
      // (though it often is for dashboard), attempt to find a valid home.
      if (targetPath === '/') {
        const firstRoute = findFirstLeafRoute(myRoutes)
        if (firstRoute) {
          return navigateTo(firstRoute)
        }
      }

      // FIND WAY HOME (Smart Redirect)
      // Find first leaf route user is allowed to access
      const firstRoute = findFirstLeafRoute(myRoutes)

      if (firstRoute) {
        // Avoid redirect loops
        if (firstRoute !== targetPath) {
          return navigateTo(firstRoute)
        } else {
        }
      } else {
        // User has no permissions at all -> Error page
        return abortNavigation('You do not have permission to access the system')
      }
    }
  } catch (error) {
    console.error('[Global Middleware ERROR]', error)
    return
  }
})

// --- HELPER FUNCTIONS ---

// Check if path is in route tree
function checkPathPermission(path: string, routes: any[]): boolean {
  // Allow root if it's broadly the dashboard, but usually dashboard is strict.
  // If path is '/', we check if any route matches '/'.

  for (const route of routes) {
    // Exact match or Parent match (for detail pages)
    if (path === route.path || path.startsWith(route.path + '/')) {
      return true
    }
    // Recursive check in children
    if (route.children && route.children.length > 0) {
      if (checkPathPermission(path, route.children)) return true
    }
  }
  return false
}

// Find first leaf route (to redirect to)
function findFirstLeafRoute(routes: any[]): string | null {
  for (const route of routes) {
    // If no children -> Leaf route -> Return path
    if (!route.children || route.children.length === 0) {
      return route.path
    }
    // If has children -> Dig deeper
    const childPath = findFirstLeafRoute(route.children)
    if (childPath) return childPath
  }
  return null
}
