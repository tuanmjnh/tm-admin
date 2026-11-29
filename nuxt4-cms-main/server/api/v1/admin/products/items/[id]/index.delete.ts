import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  // TODO: Add admin check
  const id = event.context.params?.id

  try {
    const item = await Item.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date()
    })
    if (!item) throw createError({ statusCode: 404, message: 'Item not found', statusMessage: 'error.not_found' })
    return { success: true, message: 'Item deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
