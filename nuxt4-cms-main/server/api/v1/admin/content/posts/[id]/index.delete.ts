import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'ID is required' })

    const currentUser = event.context.user
    const ip = getRequestIP(event, { xForwardedFor: true }) || null

    await contentService.deleteContent(id, currentUser, ip)

    return { success: true, message: 'Post deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
