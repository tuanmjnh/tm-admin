import { MenuItem } from '~~/server/models/MenuItem'
import { createMenuItemSchema } from '~~/shared/schemas/menu'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  try {
    const menuId = getRouterParam(event, 'id')
    if (!menuId)
      throw createError({ statusCode: 400, message: 'Menu ID required', statusMessage: 'error.validation' })

    const body = await readValidatedBody(event, body => createMenuItemSchema((k: string) => k).partial().parse(body))
    const currentUser = event.context.user
    // Get max sort order
    const lastItem = await MenuItem.findOne({ menu: menuId, pid: body.pid || null })
      .sort({ sort: -1 })

    const sort = (lastItem?.sort || 0) + 1

    const item = await MenuItem.create({
      ...body,
      menu: menuId,
      sort
    })

    // Log history
    await historyService.logChange({
      model: MenuItem,
      docId: item._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    return { success: true, data: item }
  } catch (error: any) {
    console.log(error)
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
