import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const items = Array.isArray(body) ? body : [body]

    const result = await configService.setMany(items)

    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
