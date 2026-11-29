import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const { slug, excludeId, type } = await readBody(event)
    const exists = await contentService.checkSlug(slug, type || 'post', excludeId)
    return { success: true, data: { slug: exists } }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
