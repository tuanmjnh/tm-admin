import { historyService } from '~~/server/services/history.service'
import { MenuItem } from '~~/server/models/MenuItem'
import { createMenuItemSchema } from '~~/shared/schemas/menu'

export default defineEventHandler(async (event) => {
  try {
    const itemId = getRouterParam(event, 'itemId')
    if (!itemId)
      throw createError({ statusCode: 400, message: 'Item ID required', statusMessage: 'error.validation' })

    const body = await readValidatedBody(event, body => createMenuItemSchema((k: string) => k).partial().parse(body))

    // Remove system fields to prevent overwrite if they sneaked in (though schema might allow them as optional)
    delete (body as any)._id
    delete (body as any).createdAt
    delete (body as any).updatedAt
    delete (body as any).history

    const before = await MenuItem.findById(itemId)
    if (!before) throw createError({ statusCode: 404, message: 'MenuItem not found' })

    const item = await MenuItem.findByIdAndUpdate(
      itemId,
      {
        $set: body
      }, { returnDocument: 'after' }
    )
    if (!item) throw createError({ statusCode: 404, message: 'MenuItem not found' })

    // Log history
    await historyService.logChange({
      model: MenuItem,
      docId: itemId as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    if (!item)
      throw createError({ statusCode: 404, message: 'Item not found', statusMessage: 'error.not_found' })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
