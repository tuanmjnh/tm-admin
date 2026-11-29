import { userService } from '~~/server/services/user.service'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    // Get user from context (set by auth middleware)
    const currentUser = event.context.user

    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    const body = await readBody(event)

    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    const user = await userService.updateUser(currentUser.userId, body, currentUser.userId, ip)

    // Return updated user
    const updatedUser = await User.findById(user._id)
      .select('-password')
      .populate('roleId')
      .populate({
        path: 'customerId',
        populate: { path: 'customerSegment' }
      })

    if (!updatedUser) throw createError({ statusCode: 500, message: 'Failed to retrieve updated user', statusMessage: 'error.server_error' })

    // Build response structure
    const userData: any = {
      id: updatedUser._id,
      email: updatedUser.email,
      username: updatedUser.username,
      type: updatedUser.type,
      isRoot: updatedUser.isRoot,
      roles: updatedUser.roleId ? [updatedUser.roleId] : [], // Compatibility
      role: updatedUser.roleId,
      profile: updatedUser.profile || {},

      // Domain Specific Data (References/Links)
      customer: updatedUser.customerId && typeof updatedUser.customerId === 'object' ? updatedUser.customerId : null,
      supplier: updatedUser.supplierId && typeof updatedUser.supplierId === 'object' ? updatedUser.supplierId : null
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
