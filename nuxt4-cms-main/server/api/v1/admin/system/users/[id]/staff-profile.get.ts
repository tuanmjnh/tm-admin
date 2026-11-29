import { StaffProfile } from '~~/server/models/StaffProfile'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) {
      throw createError({ statusCode: 400, message: 'User ID is required' })
    }

    const staffProfile = await StaffProfile.findOne({ userId: id }).lean()

    if (!staffProfile) {
      // Return default values if no profile exists
      return {
        success: true,
        data: {
          positionCode: 'staff',
          workStatus: 'probation',
          jobDescription: ''
        }
      }
    }

    return { success: true, data: staffProfile }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
