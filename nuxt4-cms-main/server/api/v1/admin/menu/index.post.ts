import { historyService } from '~~/server/services/history.service'
import { Menu } from '~~/server/models/Menu'
import { createMenuSchema } from '~~/shared/schemas/menu'

export default defineEventHandler(async (event) => {
  try {
    const body = await readValidatedBody(event, body => createMenuSchema((k: string) => k).partial().parse(body))
    const currentUser = event.context.user
    // Check if position is already taken (except for custom)
    if (body.position !== 'custom' && body.isActive) {
      const existing = await Menu.findOne({ position: body.position, isActive: true })
      if (existing) {
        // Deactivate existing menu at this position
        await Menu.findByIdAndUpdate(existing._id, { isActive: false })
      }
    }

    const menu = await Menu.create({ ...body })
    // Log history
    await historyService.logChange({
      model: Menu,
      docId: menu._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: menu.toObject(),
      action: 'create'
    })

    return { success: true, data: menu }
  } catch (error: any) {
    console.log(error)
    if (error.name === 'ZodError')
      throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
