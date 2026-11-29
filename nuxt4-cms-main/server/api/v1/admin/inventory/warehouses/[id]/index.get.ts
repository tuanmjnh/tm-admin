import { Warehouse } from '~~/server/models/Warehouse'
import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  try {
    const warehouse = await Warehouse.findById(id).lean()
    if (!warehouse) throw createError({ statusCode: 404, message: 'Warehouse not found' })

    const users = await User.find({ warehouseId: id, isDeleted: false })
      .select('username email profile isActive type')
      .lean()

    return {
      success: true,
      data: {
        ...warehouse,
        users
      }
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})
