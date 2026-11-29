import { Menu } from '~~/server/models/Menu'
import { MenuItem } from '~~/server/models/MenuItem'

export default defineEventHandler(async (event) => {
  const position = getRouterParam(event, 'position')

  if (!position) {
    throw createError({ statusCode: 400, message: 'Position is required' })
  }

  const menu = await Menu.findOne({ position, isActive: true }).lean()

  if (!menu) throw createError({ statusCode: 404, message: 'Menu not found' })

  const items = await MenuItem.find({ menu: menu._id as any, isVisible: true })
    .sort('sort')
    .lean()

  return {
    success: true,
    data: {
      menu,
      items
    }
  }
})
