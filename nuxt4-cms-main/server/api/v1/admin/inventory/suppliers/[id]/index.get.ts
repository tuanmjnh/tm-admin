import { Supplier } from '~~/server/models/Supplier'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const item = await Supplier.findById(id).select('-history').lean()
    if (!item) throw createError({ statusCode: 404, statusMessage: 'error.no_exist', message: 'Supplier not found' })

    const users = await User.find({ supplierId: id, isDeleted: false })
      .select('username email profile isActive type')
      .lean()

    const data = {
      ...item,
      itemsSuppliedCount: item.itemsSupplied?.length || 0,
      users
    }
    delete (data as any).itemsSupplied

    return { success: true, data }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
