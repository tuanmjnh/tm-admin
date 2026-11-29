import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const { ids, permanently } = await readBody(event)
    if (!ids || !ids.length) throw createError({ statusCode: 400, message: 'IDs are required' })

    const currentUser = event.context.user
    const ip = getRequestIP(event, { xForwardedFor: true }) || null

    const result = await contentService.bulkDelete(
      ids,
      true, // isDeleted = true (soft delete)
      currentUser,
      ip,
      permanently === true // support optional hard delete
    )

    return {
      success: true,
      message: permanently ? 'Pages deleted permanently' : 'Pages moved to trash',
      count: result.count
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
