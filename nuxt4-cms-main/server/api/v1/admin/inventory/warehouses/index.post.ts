import { historyService } from '~~/server/services/history.service'
import { createWarehouseSchema } from '~~/shared/schemas/warehouse'
import { Warehouse } from '~~/server/models/Warehouse'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  const body = await readBody(event)
  const validated = createWarehouseSchema((k: string) => k).parse(body)

  try {
    const currentUser = event.context.user
    const warehouse = await Warehouse.create({ ...validated })
    // Log history
    await historyService.logChange({
      model: Warehouse,
      docId: warehouse._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: warehouse.toObject(),
      action: 'create'
    })
    return { success: true, data: warehouse }
  } catch (error: any) {
    if (error.code === 11000)
      throw createError({ statusCode: 400, statusMessage: 'error.exist_key', message: 'Key already exists' })
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
