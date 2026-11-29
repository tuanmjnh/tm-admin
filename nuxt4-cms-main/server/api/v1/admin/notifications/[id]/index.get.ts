import { User } from '~~/server/models/User'
import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, message: 'error.unauthorized' })

    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'ID required' })

    const query = getQuery(event)
    const limit = Number(query.limit) || 20
    const cursor = query.cursor as string

    // Fetch Task & Recipients using the unified service
    const taskDetails = await notificationService.getTaskDetails(id, { limit, cursor })
    if (!taskDetails) throw createError({ statusCode: 404, message: 'Notification task not found' })

    // Manual lookup for recipient user details (always in main DB)
    const recipientIds = taskDetails.recipients?.map((r: any) => r.recipientId) || []
    if (recipientIds.length > 0) {
      const users = await User.find({ _id: { $in: recipientIds } }).select('username email profile').lean()
      const userMap = users.reduce((acc: any, u: any) => {
        acc[u._id.toString()] = u
        return acc
      }, {})

      taskDetails.recipients = taskDetails.recipients.map((r: any) => ({
        ...r,
        recipientId: userMap[r.recipientId.toString()] || r.recipientId // Map user info into recipientId for UI
      }))
    }

    return {
      success: true,
      data: taskDetails,
      pagination: {
        nextCursor: taskDetails.nextCursor,
        limit
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message })
  }
})
