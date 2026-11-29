import { z } from 'zod'
import { finishRegistration } from '~~/server/modules/webauthn/service'

const registerFinishSchema = z.object({
  credential: z.any(),
  deviceName: z.string().optional()
})

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  try {
    const body = await readBody(event)
    const { credential, deviceName } = registerFinishSchema.parse(body)

    const result = await finishRegistration(event, currentUser.userId, credential, deviceName)

    return {
      success: true,
      data: result
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
