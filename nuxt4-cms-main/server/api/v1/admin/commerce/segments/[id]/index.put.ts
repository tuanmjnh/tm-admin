import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)

  try {
    const before = await CustomerSegment.findById(id)
    if (!before) throw createError({ statusCode: 404, message: 'Segment not found' })

    const currentUser = event.context.user

    delete body.history
    delete body._id
    delete body.createdAt
    delete body.updatedAt

    const item = await CustomerSegment.findByIdAndUpdate(
      id,
      {
        $set: body
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Segment not found' })

    // Log history
    await historyService.logChange({
      model: CustomerSegment,
      docId: id as string,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
