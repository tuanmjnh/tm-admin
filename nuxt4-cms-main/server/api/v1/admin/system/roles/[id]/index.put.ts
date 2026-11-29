import { Role } from '~~/server/models/Role'
import { userStatusCache } from '~~/server/services/user.service'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)

  delete body.history
  delete body._id
  delete body.createdAt
  delete body.updatedAt

  try {
    const role = await Role.findById(id)
    if (!role) throw createError({ statusCode: 404, message: 'Role not found' })

    const before = role.toObject()

    const item = await Role.findByIdAndUpdate(
      id,
      {
        $set: body
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Role not found' })

    // Log history
    await historyService.logChange({
      model: Role,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    // Invalidate auth cache so users get new permissions immediately
    userStatusCache.clear()

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
