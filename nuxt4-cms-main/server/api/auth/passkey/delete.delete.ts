import { deletePasskey } from '~~/server/modules/webauthn/service'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  const query = getQuery(event)
  const body = event.method === 'DELETE' ? await readBody(event).catch(() => ({})) : {}
  const credentialId = (query.credentialId as string) || (body?.credentialId as string)

  if (!credentialId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missingFields',
      message: 'credentialId is required'
    })
  }

  try {
    await deletePasskey(currentUser.userId, credentialId)

    return {
      success: true,
      message: 'Passkey deleted'
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
