import { Warehouse } from '~~/server/models/Warehouse'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) {
      throw createError({ statusCode: 400, message: 'Warehouse ID is required' })
    }

    const warehouse = await Warehouse.findById(id).lean()
    if (!warehouse) {
      throw createError({ statusCode: 404, message: 'Warehouse not found' })
    }

    const users = await User.find({ warehouseId: id, isDeleted: false })
      .select('_id username email profile.fullName profile.avatar profile.phone type')
      .populate('roles', 'title code')
      .lean()

    return {
      success: true,
      data: users
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
