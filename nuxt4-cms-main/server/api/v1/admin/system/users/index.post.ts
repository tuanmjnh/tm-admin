import { Role } from '~~/server/models/Role'
import { userService } from '~~/server/services/user.service'
import { createUserSchema } from '~~/shared/schemas/user'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // Validate with Shared Schema
    const t = (key: string) => key
    const validationSchema = createUserSchema(t)
    const data = validationSchema.parse(body)

    // Resolve role if code/name is provided instead of ID
    let finalRoleId = data.roleId
    if (!finalRoleId.match(/^[0-9a-fA-F]{24}$/)) {
      const roleDoc = await Role.findOne({ $or: [{ code: finalRoleId.toUpperCase() }, { name: finalRoleId }] }).lean()
      if (roleDoc) {
        finalRoleId = roleDoc._id.toString()
      } else {
        throw createError({ statusCode: 400, message: `Invalid role: ${finalRoleId}`, statusMessage: 'error.invalid_role' })
      }
    }

    const currentUser = event.context.user
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined

    // Use unified service for creation (Handles Customer record, StaffProfile, etc.)
    const newUser = await userService.createUser({
      ...data,
      roleId: finalRoleId
    }, currentUser?.userId, ip)

    return {
      success: true,
      data: newUser
    }
  } catch (error: any) {
    if (error.name === 'ZodError')
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
