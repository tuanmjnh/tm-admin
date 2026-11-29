import { MenuItem } from '~~/server/models/MenuItem'

export default defineEventHandler(async (event) => {
  try {
    const itemId = getRouterParam(event, 'itemId')
    if (!itemId)
      throw createError({ statusCode: 400, message: 'Item ID required', statusMessage: 'error.validation' })

    // Check for children
    const children = await MenuItem.find({ pid: itemId })
    if (children.length > 0) {
      // Move children to parent of deleted item (or root)
      const item = await MenuItem.findById(itemId)
      await MenuItem.updateMany(
        { pid: itemId },
        { pid: item?.pid || null }
      )
    }

    await MenuItem.findByIdAndUpdate(itemId, {
      isDeleted: true,
      deletedAt: new Date()
    })

    return { success: true, message: 'Item deleted' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
