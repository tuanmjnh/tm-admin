import { listPasskeys } from '~~/server/modules/webauthn/service'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  try {
    const passkeys = await listPasskeys(currentUser.userId)

    return {
      success: true,
      data: passkeys
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
