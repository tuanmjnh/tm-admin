import { historyService } from '~~/server/services/history.service'
import { Role } from '~~/server/models/Role'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const currentUser = event.context.user
  try {
    const role = await Role.create({ ...body })
    // Log history
    await historyService.logChange({
      model: Role,
      docId: role._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: role.toObject(),
      action: 'create'
    })
    return { success: true, data: role }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
