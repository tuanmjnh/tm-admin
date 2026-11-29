import { User } from '~~/server/models/User'
import { StaffProfile } from '~~/server/models/StaffProfile'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    const user = await User.findOne({ _id: id, isDeleted: false })
      .select('-password -history')
      .populate(['roleId', 'customerId'])
      .lean()

    if (!user)
      throw createError({ statusCode: 404, message: 'User not found', statusMessage: 'error.user_not_found' })

    const staffProfile = await StaffProfile.findOne({ userId: id }).lean()

    // Flatten Customer data into User object
    const userData: any = user
    if (staffProfile) {
      userData.staffProfile = staffProfile
    }
    const customer = userData.customerId as any

    if (customer && typeof customer === 'object') {
      userData.name = customer.fullName
      userData.fullName = customer.fullName // Redundant but safe
      userData.phone = customer.phone
      userData.avatar = customer.avatar
      userData.bio = customer.note
      userData.gender = customer.gender
      userData.birthday = customer.birthday

      // Simplify customerId to just ID if needed, or keep object.
      // Schema says customerId: string. But usually populated returns object.
      // Frontend form maps fields anyway.
      userData.customerId = customer._id.toString()
    }

    return { success: true, data: userData }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
