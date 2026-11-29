import { userService } from '~~/server/services/user.service'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    // Get user from context (set by auth middleware)
    const currentUser = event.context.user

    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    // Use service to get auth data
    const cachedData = await userService.getUserForAuth(currentUser.userId)
    if (!cachedData || !cachedData.isActive)
      throw createError({ statusCode: 404, message: 'User not found or inactive', statusMessage: 'error.not_found' })

    const user = await User.findById(currentUser.userId)
      .select('-password')
      .populate({
        path: 'roleId',
        populate: {
          path: 'allowedRoutes',
          select: 'permissions'
        }
      })
      .populate({
        path: 'customerId',
        populate: { path: 'customerSegment' }
      })

    if (!user) throw createError({ statusCode: 404, message: 'User not found' })

    // Build response with user data
    const userData: any = {
      id: user._id,
      email: user.email,
      username: user.username,
      type: user.type,
      isRoot: user.isRoot,
      roles: user.roleId ? [user.roleId] : [], // Compatibility
      role: user.roleId,
      profile: user.profile || {},

      // Domain Specific Data (References/Links)
      customer: user.customerId && typeof user.customerId === 'object' ? user.customerId : null,
      supplier: user.supplierId && typeof user.supplierId === 'object' ? user.supplierId : null
    }

    return {
      success: true,
      data: userData
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
