import { User } from '~~/server/models/User'
import { Role } from '~~/server/models/Role'
import { userService } from '~~/server/services/user.service'
import { createUserSchema } from '~~/shared/schemas/user'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    const body = await readBody(event)

    // Validate with Schema (Partial)
    const t = (key: string) => key
    const validationSchema = createUserSchema(t).partial()
    const validData = validationSchema.parse(body)
    const input = validData

    const user = await User.findById(id)
    if (!user) throw createError({ statusCode: 404, message: 'User not found', statusMessage: 'error.user_not_found' })

    const currentUser = event.context.user
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined

    // Resolve role if provided as code
    if (input.roleId && typeof input.roleId === 'string' && !input.roleId.match(/^[0-9a-fA-F]{24}$/)) {
      const roleDoc = await Role.findOne({ code: input.roleId.toUpperCase() })
      if (roleDoc) {
        input.roleId = roleDoc._id.toString()
      }
    }

    // Use unified service for all updates (Profile, Customer, StaffProfile, Warehouse/Supplier links)
    const updatedUserDoc = await userService.updateUser(id as string, input, currentUser.userId, ip)

    // Return populated user
    const finalUser = await User.findById(updatedUserDoc._id)
      .select('-password')
      .populate(['roleId', 'customerId'])
      .lean()

    return { success: true, data: finalUser }
  } catch (error: any) {
    if (error.name === 'ZodError')
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
