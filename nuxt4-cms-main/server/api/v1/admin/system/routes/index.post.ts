import { historyService } from '~~/server/services/history.service'
import { SystemRoute } from '~~/server/models/SystemRoute'
import { routeService } from '~~/server/services/route.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const route = await SystemRoute.create({ ...body })
    // Log history
    await historyService.logChange({
      model: SystemRoute,
      docId: route._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: route.toObject(),
      action: 'create'
    })
    await routeService.reload() // Reload cache
    return { success: true, data: route }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
