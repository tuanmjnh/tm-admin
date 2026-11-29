import { historyService } from '~~/server/services/history.service'
import { createWarehouseSchema } from '~~/shared/schemas/warehouse'
import { Warehouse } from '~~/server/models/Warehouse'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)

  // Ensure title/code uniqueness if changed
  const validated = createWarehouseSchema((k: string) => k).partial().parse(body)

  delete body.history
  delete body._id
  delete body.createdAt
  delete body.updatedAt

  try {
    const userId = event.context.user?.userId || 'system'
    const beforeDoc = await Warehouse.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'Warehouse not found' })

    const before = beforeDoc.toObject()

    const item = await Warehouse.findByIdAndUpdate(
      id,
      {
        $set: validated
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Warehouse not found' })

    // Log history
    await historyService.logChange({
      model: Warehouse,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.code === 11000)
      throw createError({ statusCode: 400, message: 'error.exist_key', statusMessage: 'Key already exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
