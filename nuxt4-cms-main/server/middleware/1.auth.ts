import type { H3Event } from 'h3'
import { userService } from '~~/server/services/user.service'
import { authService } from '~~/server/services/auth.service'
import { sessionStatusCache } from '~~/server/services/session.service'

export default defineEventHandler(async (event: H3Event) => {
  const path = event.path || ''
  const isAdminRoute = path.startsWith('/api/v1/admin')
  const isRootRoute = path.startsWith('/api/v1/root')
  const isCustomerRoute = path.startsWith('/api/v1/customer')
  const isSupplierRoute = path.startsWith('/api/v1/supplier')
  const isNotify = path.startsWith('/api/v1/notify')
  const isAuthRoute = path.startsWith('/api/auth')

  if (!isAdminRoute && !isRootRoute && !isCustomerRoute && !isSupplierRoute && !isAuthRoute && !isNotify) return

  if (isRootRoute && path.includes('/seed/')) {
    const isDev = process.env.NODE_ENV === 'development'
    if (isDev) {
      event.context.user = { userId: 'system-seed', isRoot: true, type: 'system' }
      return
    }
  }

  if (path.startsWith('/api/v1/admin/auth/login')) return
  if (
    path.startsWith('/api/auth/login') ||
    path.startsWith('/api/auth/register') ||
    path.startsWith('/api/auth/refresh') ||
    path.startsWith('/api/auth/logout') ||
    path.startsWith('/api/auth/totp/login') ||
    path.startsWith('/api/auth/passkey/login/start') ||
    path.startsWith('/api/auth/passkey/login/finish')
  ) return

  const authHeader = getHeader(event, 'authorization')
  let token = extractTokenFromHeader(authHeader)
  if (!token) token = getCookie(event, 'auth_token') || null

  if (!token) {
    if (isAdminRoute || isRootRoute || isSupplierRoute || (isAuthRoute && !path.startsWith('/api/auth/login')))
      throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })
    return
  }

  try {
    const payload = authService.verifyAccessToken(token)
    if (!payload) {
      // deleteCookie(event, 'auth_token', { path: '/' })
      // Do NOT deleteCookie here. Let the client attempt a refresh first.
      throw createError({ statusCode: 401, statusMessage: 'error.invalid_access_token', message: 'Invalid Access Token' })
    }

    const userId = payload.userId
    const sessionId = payload.sessionId
    const now = Date.now()

    if (sessionId) {
      let cachedSession = sessionStatusCache.get(sessionId)
      if (!cachedSession || (now - cachedSession.timestamp > 60000)) {
        const sessionDoc = await import('../models/UserSession').then(m => m.UserSession.findById(sessionId).select('isActive').lean()) as any
        if (!sessionDoc || !sessionDoc.isActive) {
          throw createError({ statusCode: 401, statusMessage: 'error.invalid_session', message: 'Session revoked or invalid' })
        }
        cachedSession = { isActive: true, timestamp: now }
        sessionStatusCache.set(sessionId, cachedSession)
      }
    }

    const cachedData = await userService.getUserForAuth(userId)
    if (!cachedData) throw createError({ statusCode: 401, statusMessage: 'error.user_not_found', message: 'User not found' })

    if (!cachedData) throw createError({ statusCode: 500, message: 'Failed to retrieve user status' })

    // 5. CHECK ACTIVE
    if (!cachedData.isActive) throw createError({ statusCode: 403, statusMessage: 'error.account_locked', message: 'Account is locked' })

    // 6. ASSIGN CONTEXT
    // Permissions are now derived from allowedRoutes in roles
    let allowedRouteIds: string[] | null = null
    let permissions: string[] = []

    // Extract Allowed Route IDs if role exists
    if (cachedData.role) {
      const role = cachedData.role
      if (role.allowedRoutes && Array.isArray(role.allowedRoutes)) {
        allowedRouteIds = role.allowedRoutes.map((route: any) => route._id ? route._id.toString() : null).filter(Boolean)
        permissions = role.allowedRoutes.flatMap((route: any) => {
          if (typeof route === 'string') return []
          return route.permissions || []
        })
      }
    }

    const uniquePermissions = [...new Set(permissions)] as string[]

    event.context.user = {
      ...payload,
      permissions: uniquePermissions,
      allowedRouteIds,
      isActive: cachedData.isActive,
      isRoot: cachedData.isRoot,
      customerId: cachedData.customerId,
      supplierId: cachedData.supplierId,
      warehouseId: cachedData.warehouseId,
      type: cachedData.type
    }

    if (isAdminRoute) {
      if (!cachedData.isRoot) {
        const hasAccess = userService.hasPermission(path, event.method, uniquePermissions)
        if (!hasAccess) throw createError({
          statusCode: 403,
          statusMessage: 'error.access_denied',
          message: 'Access denied to this resource'
        })
      }
    }

    // 6b. BLOCK ROOT ONLY ROUTES
    if (isRootRoute) {
      if (!cachedData.isRoot) {
        throw createError({
          statusCode: 403,
          statusMessage: 'error.root_access_required',
          message: 'This resource is restricted to Root users only'
        })
      }
    }

    // Check permission for Supplier routes too
    if (isSupplierRoute) {
      // Ideally we check if they have access to /api/v1/supplier/* or implicit
      // Since users with Supplier Role will have this path in their permissions, existing check logic *could* work if we treat it same as Admin
      // However, let's enforce type check or permission check.
      if (!cachedData.supplierId && !cachedData.isRoot) {
        throw createError({ statusCode: 403, message: 'Supplier access required' })
      }
      // If we want detailed permission checks (like which supplier endpoint):
      if (!cachedData.isRoot) {
        const hasAccess = userService.hasPermission(path, event.method, uniquePermissions)
        if (!hasAccess) throw createError({ statusCode: 403, message: 'Access denied' })
      }
    }
  } catch (e: any) {
    if (isAdminRoute || isRootRoute || isSupplierRoute) {
      throw createError({
        statusCode: e.statusCode || 401,
        statusMessage: e.statusMessage || 'error.access_token_expired',
        message: e.message || 'Session expired or invalid token'
      })
    }

    throw createError({
      statusCode: e.statusCode || 401,
      statusMessage: e.statusMessage || 'error.access_token_expired',
      message: e.message || 'Session expired or invalid token'
    })
  }
})

// Helper check token format
function extractTokenFromHeader(header?: string) {
  return header?.startsWith('Bearer ') ? header.substring(7) : null
}
