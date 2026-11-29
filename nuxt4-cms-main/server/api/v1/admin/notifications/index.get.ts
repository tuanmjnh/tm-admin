import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    const query = getQuery(event)
    const limit = Number(query.limit) || 20

    let cursor: Date | null = null
    if (query.cursor) {
      const cVal = String(query.cursor)
      if (!isNaN(Number(cVal))) {
        cursor = new Date(Number(cVal))
      } else {
        cursor = new Date(cVal)
      }
    }

    const sort = query.sort ? JSON.parse(String(query.sort)) : { createdAt: -1 }

    const result: any = await notificationService.getTasks({
      cursor: query.cursor as string,
      limit,
      type: query.type as string,
      priority: query.priority as string,
      search: query.q as string,
      sort
    })

    return {
      success: true,
      data: result.data.map((item: any) => ({
        ...item,
        recipientCount: item.stats?.totalSent || 0,
        readCount: item.stats?.totalRead || 0
      })),
      pagination: {
        nextCursor: result.nextCursor,
        limit,
        total: result.total || 0
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
