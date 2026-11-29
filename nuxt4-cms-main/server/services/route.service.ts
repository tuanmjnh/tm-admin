import { SystemRoute } from '~~/server/models/SystemRoute'
import { userService } from './user.service'

// Global variable cached in RAM
let routeCache: any[] | null = null

export const routeService = {
  // 1. Initialization function (Load from DB to RAM)
  async load() {
    try {
      const routes = await SystemRoute.find().select('-history').sort({ sort: 1 }).lean()
      routeCache = routes
      console.log('System Routes loaded:', routeCache?.length, 'items')
    } catch (e) {
      console.error('Failed to load routes:', e)
      routeCache = []
    }
  },

  // 2. Get all routes
  getAll() {
    return routeCache || []
  },

  // 3. Reload function
  async reload() {
    await this.load()
  },

  // 4. Get routes for user
  getForUser(permissions: string[] = [], allowedRouteIds: string[] | null = null) {
    if (!routeCache) return []

    // Map routes by ID for quick parent lookup
    const routeMap = new Map(routeCache.map(r => [r._id.toString(), r]))

    const checkAccess = (route: any): boolean => {
      // 0. If Role-Based ID restriction is present (Non-Root Users)
      if (allowedRouteIds !== null) {
        if (!allowedRouteIds.includes(route._id.toString())) return false

        // If ID matches, we implicitly allow it UNLESS granular permission denies it?
        // But the seed logic maps accessPaths to IDs.
        // If it's in the list, it means the user was granted access to this path hierarchy.
        // We can optionally still check permissions if we want strictly enforce HTTP methods,
        // but for MENU visibility, ID presence is the primary factor.
        return true
      }

      // 3.1 Check specific permissions if defined (Legacy/Root fallthrough)
      if (route.permissions && route.permissions.length > 0) {
        for (const permission of route.permissions) {
          let reqMethod = 'GET'
          let reqPath = permission

          if (permission.includes(':')) {
            const [m, p] = permission.split(':', 2)
            reqMethod = m
            reqPath = p
          }

          if (!userService.hasPermission(reqPath, reqMethod, permissions)) return false
        }
      }

      // 3.2 Check parent permission recursively
      if (route.parent) {
        const parentId = typeof route.parent === 'string' ? route.parent : route.parent.toString()
        const parent = routeMap.get(parentId)
        if (parent) return checkAccess(parent)
      }

      return true
    }

    return routeCache.filter(route => checkAccess(route))
  }
}
