import { historyService } from '~~/server/services/history.service'
import { SystemData } from '~~/server/models/SystemData'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const body = await readBody(event)
    if (!id) throw createError({ statusCode: 400, message: 'ID required' })

    // Check if update code conflicts? (if code changed)
    if (body.code) {
      // If type is not in body, we must fetch the existing document to know its type
      let type = body.type
      if (!type) {
        const existing = await SystemData.findById(id).select('type').lean()
        if (!existing) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Not found' })
        type = (existing as any).type
      }

      const exists = await SystemData.findOne({
        code: body.code,
        type: type,
        _id: { $ne: id }
      }).select('_id').lean()
      if (exists) throw createError({ statusCode: 409, statusMessage: 'error.exist', message: 'Code already exists' })
    }

    const updateData = { ...body }
    delete updateData.history // Prevent direct history manipulation
    delete updateData._id

    if (updateData.meta && typeof updateData.meta === 'object' && !Array.isArray(updateData.meta)) {
      const cleanedMeta: Record<string, any> = {}
      Object.entries(updateData.meta).forEach(([key, value]) => {
        if (value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '')) {
          cleanedMeta[key] = value
        }
      })
      updateData.meta = Object.keys(cleanedMeta).length > 0 ? cleanedMeta : {}
    }

    const beforeDoc = await SystemData.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'SystemData not found' })

    const before = beforeDoc.toObject()

    const item = await SystemData.findByIdAndUpdate(
      id,
      {
        $set: updateData
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'SystemData not found' })

    // Log history
    await historyService.logChange({
      model: SystemData,
      docId: id as string,
      actor: event.context.user,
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
