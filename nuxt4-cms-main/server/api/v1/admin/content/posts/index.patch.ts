import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const { ids, isDeleted, status } = await readBody(event)
    if (!ids || !ids.length) throw createError({ statusCode: 400, message: 'IDs are required' })

    const currentUser = event.context.user
    const ip = getRequestIP(event, { xForwardedFor: true }) || null

    let result
    if (status) {
      result = await contentService.bulkUpdateStatus(ids, status, currentUser, ip)
    } else {
      result = await contentService.bulkDelete(ids, !!isDeleted, currentUser, ip)
    }

    return {
      success: true,
      message: status ? 'Status updated successfully' : 'Items updated successfully',
      count: result.count
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
