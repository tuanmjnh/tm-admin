import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  if (body.fcm_token) {
    await userService.addFcmToken(user.userId, body.fcm_token)
  }

  return { success: true }
})
