import { ItemCategory } from '~~/server/models/ItemCategory'
import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    // Check if items exist in category
    const itemCount = await Item.countDocuments({ categories: id })
    if (itemCount > 0) {
      throw createError({ statusCode: 400, message: 'Cannot delete category containing items' })
    }

    // Check children
    const childCount = await ItemCategory.countDocuments({ pid: id }) // Use pid instead of parent_id
    if (childCount > 0) {
      throw createError({ statusCode: 400, message: 'Cannot delete category containing sub-categories' })
    }

    const itemCategory = await ItemCategory.findByIdAndDelete(id)
    if (!itemCategory) throw createError({ statusCode: 404, message: 'Category not found' })
    return { success: true, message: 'Deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
