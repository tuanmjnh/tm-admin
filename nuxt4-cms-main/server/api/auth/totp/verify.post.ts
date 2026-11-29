import { z } from 'zod'
import { enableTotp } from '~~/server/modules/totp/service'

const verifySchema = z.object({
  code: z.string().min(6, 'Code must be at least 6 characters')
})

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  try {
    const body = await readBody(event)
    const { code } = verifySchema.parse(body)

    const recoveryCodes = await enableTotp(currentUser.userId, code.trim())

    return {
      success: true,
      data: {
        recoveryCodes
      }
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
