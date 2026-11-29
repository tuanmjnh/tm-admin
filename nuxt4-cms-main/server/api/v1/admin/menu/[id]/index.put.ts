import { historyService } from '~~/server/services/history.service'
import { Menu } from '~~/server/models/Menu'
import { createMenuSchema } from '~~/shared/schemas/menu'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'ID required', statusMessage: 'error.validation' })
    const body = await readValidatedBody(event, body => createMenuSchema((k: string) => k).partial().parse(body))

    // Remove system fields
    delete (body as any)._id
    delete (body as any).createdAt
    delete (body as any).updatedAt
    delete (body as any).history

    // Handle active position conflict
    if (body.position && body.isActive && body.position !== 'custom') {
      await Menu.updateMany(
        { position: body.position, _id: { $ne: id } },
        { isActive: false }
      )
    }

    const beforeDoc = await Menu.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'Menu not found' })

    const before = beforeDoc.toObject()

    // Use .set() and .save() to trigger pre-save hooks (like searchString, slug)
    beforeDoc.set(body)
    const item = await beforeDoc.save()

    if (!item) throw createError({ statusCode: 404, message: 'Menu not found' })

    // Log history
    await historyService.logChange({
      model: Menu,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
