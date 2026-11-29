import { historyService } from '~~/server/services/history.service'
import { createSupplierSchema } from '~~/shared/schemas/supplier'
import { Supplier } from '~~/server/models/Supplier'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const validated = createSupplierSchema((k: string) => k).parse(body)
  try {
    const currentUser = event.context.user
    const item = await Supplier.create({ ...validated })
    // Log history
    await historyService.logChange({
      model: Supplier,
      docId: item._id,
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
