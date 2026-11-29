import { startRegistration } from '~~/server/modules/webauthn/service'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  const user = await User.findById(currentUser.userId).select('email username profile')
  if (!user) {
    throw createError({ statusCode: 404, message: 'User not found', statusMessage: 'error.user_not_found' })
  }

  const displayName = user.profile?.fullName || user.username || user.email
  const result = await startRegistration(event, user._id.toString(), user.email, displayName)

  return {
    success: true,
    data: result
  }
})
