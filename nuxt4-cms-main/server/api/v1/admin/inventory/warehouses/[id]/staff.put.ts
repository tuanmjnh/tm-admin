import { User } from '~~/server/models/User'
import { Warehouse } from '~~/server/models/Warehouse'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    const body = await readBody(event)

    if (!id) {
      throw createError({ statusCode: 400, message: 'Warehouse ID is required' })
    }

    const warehouse = await Warehouse.findById(id).lean()
    if (!warehouse) {
      throw createError({ statusCode: 404, message: 'Warehouse not found' })
    }

    const { userIds } = body
    if (!Array.isArray(userIds)) {
      throw createError({ statusCode: 400, message: 'userIds must be an array' })
    }

    // Remove warehouse assignment from users not in the list
    await User.updateMany(
      { warehouseId: id, _id: { $nin: userIds } },
      { $unset: { warehouseId: 1 } }
    )

    // Assign warehouse to selected users
    if (userIds.length > 0) {
      await User.updateMany(
        { _id: { $in: userIds } },
        { $set: { warehouseId: id } }
      )
    }

    // Return updated user list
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
