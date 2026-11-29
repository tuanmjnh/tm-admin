import { historyService } from '~~/server/services/history.service'
import { Connect } from '~~/server/models/Connect'
import { createConnectSchema } from '~~/shared/schemas/connect'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const body = await readBody(event)
    const validated = createConnectSchema((k: string) => k).partial().parse(body)

    delete body.history
    delete body._id
    delete body.createdAt
    delete body.updatedAt

    const beforeDoc = await Connect.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'Connect not found' })

    const before = beforeDoc.toObject()

    const item = await Connect.findByIdAndUpdate(
      id,
      {
        $set: validated
      },
      { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Connect not found' })

    // Log history
    await historyService.logChange({
      model: Connect,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: before,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item, message: 'Connection updated successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
