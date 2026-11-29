import { SystemData } from '~~/server/models/SystemData'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    delete body.history
    delete body._id

    // Check code uniqueness if exists
    if (body.code) {
      const exists = await SystemData.findOne({ code: body.code, type: body.type })
      if (exists) throw createError({ statusCode: 409, statusMessage: 'error.exist', message: 'Code already exists' })
    }

    const payload = { ...body }
    if (payload.meta && typeof payload.meta === 'object' && !Array.isArray(payload.meta)) {
      const cleanedMeta: Record<string, any> = {}
      Object.entries(payload.meta).forEach(([key, value]) => {
        if (value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '')) {
          cleanedMeta[key] = value
        }
      })
      if (Object.keys(cleanedMeta).length > 0) {
        payload.meta = cleanedMeta
      } else {
        delete payload.meta
      }
    }

    const item = await SystemData.create({
      ...payload
    })

    // Log history
    await historyService.logChange({
      model: SystemData,
      docId: item._id.toString(),
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
