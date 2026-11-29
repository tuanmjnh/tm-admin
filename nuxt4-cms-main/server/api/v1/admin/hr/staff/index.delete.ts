import { StaffProfile } from '~~/server/models/StaffProfile'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]

    // Permanent delete staff profiles
    const result = await StaffProfile.deleteMany({ _id: { $in: ids } })

    return {
      success: true,
      message: 'Staff profiles deleted successfully',
      data: result.deletedCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
