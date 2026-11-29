import { historyService } from '~~/server/services/history.service'
import { SystemRoute } from '~~/server/models/SystemRoute'
import { routeService } from '~~/server/services/route.service'
import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const body = await readBody(event)
    const currentUser = event.context.user

    delete body.history
    delete body._id
    delete body.createdAt
    delete body.updatedAt

    const beforeDoc = await SystemRoute.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'SystemRoute not found' })

    const before = beforeDoc.toObject()

    const item = await SystemRoute.findByIdAndUpdate(
      id,
      {
        $set: body
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'SystemRoute not found' })

    // Log history
    await historyService.logChange(
      SystemRoute,
      id as string,
      event.context.user?.userId || 'system',
      getRequestIP(event, { xForwardedFor: true }) || null,
      before,
      item.toObject(),
      'update'
    )

    await routeService.reload() // Reload cache

    // Notify Root/Admin if permissions changed
    if (body.permissions && currentUser) {
      await notificationService.sendToAdmins({
        title: 'System Permission Change',
        message: `Permissions updated for route ${item.path} by ${currentUser.username || 'Admin'}.`,
        type: 'system',
        priority: 'high',
        actionUrl: `/system/routes`
      })
    }

    return { success: true, message: 'Route updated successfully', data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
