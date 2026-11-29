import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })
    // Strict Admin Check
    // if (!user || (!user.isRoot && !user.roles?.some((r: any) => r.title === 'Admin' || r.title === 'Root')))
    //   throw createError({ statusCode: 403, statusMessage: 'error.forbidden', message: 'Access denied' })

    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]

    // Use bulk delete service logic
    const success = await notificationService.delete(ids)

    return { success: true, message: 'Notifications deleted permanently', data: ids.length }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
