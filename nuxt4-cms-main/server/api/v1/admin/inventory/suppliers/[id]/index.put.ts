import { historyService } from '~~/server/services/history.service'
import { Supplier } from '~~/server/models/Supplier'
import { createSupplierSchema } from '~~/shared/schemas/supplier'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)
  const validated = createSupplierSchema((k: string) => k).partial().parse(body)

  delete body.history
  delete body._id
  delete body.createdAt
  delete body.updatedAt
  try {
    const before = await Supplier.findById(id)
    if (!before) throw createError({ statusCode: 404, message: 'Supplier not found' })

    const item = await Supplier.findByIdAndUpdate(
      id,
      {
        $set: validated
      }, { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Supplier not found' })

    // Log history
    await historyService.logChange({
      model: Supplier,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })
    if (!item) throw createError({ statusCode: 404, message: 'Supplier not found' })
    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
