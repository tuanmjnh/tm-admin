import { Menu } from '~~/server/models/Menu'
import { MenuItem } from '~~/server/models/MenuItem'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'Menu ID is required', statusMessage: 'error.validation' })
    const menu = await Menu.findOne({ _id: id, isDeleted: false }).select('-history').lean()
    if (!menu) throw createError({ statusCode: 404, message: 'Menu not found', statusMessage: 'error.not_found' })

    // Get items
    const menuData = menu as any
    const items = await MenuItem.find({ menu: menuData._id })
      .sort({ sort: 1 })
      .lean()
    return {
      success: true,
      data: {
        menu,
        items
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
