import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  try {
    const currentUser = event.context.user
    const item = await CustomerSegment.create({
      ...body
    })

    // Log history
    await historyService.logChange({
      model: CustomerSegment,
      docId: item._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.code === 11000) throw createError({ statusCode: 400, message: 'error.exist_code', statusMessage: 'Code already exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
