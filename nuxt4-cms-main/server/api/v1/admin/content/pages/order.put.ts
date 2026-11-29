import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const updates = await readBody(event)
    if (!Array.isArray(updates)) throw createError({ statusCode: 400, message: 'Updates array required' })

    const result = await contentService.bulkUpdateOrder(updates, 'page')

    return { success: true, data: result.count }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
