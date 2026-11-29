import { startAuthentication } from '~~/server/modules/webauthn/service'

export default defineEventHandler(async (event) => {
  try {
    const result = await startAuthentication(event, null)

    return {
      success: true,
      data: result
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
