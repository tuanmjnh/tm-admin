import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    const currentUser = event.context.user
    // Prevent deleting self
    if (currentUser && id === currentUser.userId)
      throw createError({ statusCode: 400, message: 'Cannot delete your own account', statusMessage: 'error.cannot_delete_self' })

    const user = await User.findByIdAndDelete(id)
    if (!user)
      throw createError({ statusCode: 404, message: 'User not found', statusMessage: 'error.user_not_found' })

    if (user.customerId)
      await Customer.findByIdAndDelete(user.customerId)

    return { success: true, message: 'User deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
