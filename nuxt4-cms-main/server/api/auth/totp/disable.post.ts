import { z } from 'zod'
import { disableTotp } from '~~/server/modules/totp/service'

const disableSchema = z.object({
  code: z.string().min(1, 'Code is required')
})

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  try {
    const body = await readBody(event)
    const { code } = disableSchema.parse(body)

    await disableTotp(currentUser.userId, code.trim())

    return {
      success: true,
      message: 'Two-factor authentication disabled'
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
