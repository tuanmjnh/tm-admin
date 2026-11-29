import { userService } from '~~/server/services/user.service'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    // Get user from context (set by auth middleware)
    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
    // Use service to get auth data with cache/populate correctly
    const cachedData = await userService.getUserForAuth(currentUser.userId)
    if (!cachedData || !cachedData.isActive)
      throw createError({ statusCode: 404, message: 'User not found or inactive', statusMessage: 'error.user_not_found' })

    const user = await User.findById(currentUser.userId)
      .select('-password')
      .populate({
        path: 'roleId',
        populate: {
          path: 'allowedRoutes',
          select: 'permissions'
        }
      })
      .populate('customerId')

    if (!user) throw createError({ statusCode: 404, message: 'User not found' })

    // Build response structure aligned with Profile Architecture
    const userData: any = {
      // Identity
      id: user._id,
      email: user.email,
      username: user.username,
      type: user.type,
      isRoot: user.isRoot,

      // Authentication
      role: user.roleId,
      roles: user.roleId ? [user.roleId] : [], // Compatibility
      lastLoginAt: user.lastLoginAt,
      lastLoginIp: user.lastLoginIp,
      totpEnabled: !!user.totpEnabled,

      // Unified Profile (Personal + eCommerce Contact Info)
      profile: user.profile || {},

      // Domain Specific Data (References/Links)
      customer: (user as any).customerId ? (typeof (user as any).customerId === 'object' ? (user as any).customerId : { _id: (user as any).customerId }) : null,
      supplier: user.supplierId ? (typeof user.supplierId === 'object' ? user.supplierId : { _id: user.supplierId }) : null,
      warehouseId: (user as any).warehouseId
    }

    return {
      success: true,
      data: userData
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
