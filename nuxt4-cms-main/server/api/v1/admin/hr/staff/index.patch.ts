import { StaffProfile } from '~~/server/models/StaffProfile'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = (event.context as any).user
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]
    const targetIsDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

    // Soft delete or restore staff profiles
    const result = await StaffProfile.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          isDeleted: targetIsDeleted,
          deletedAt: targetIsDeleted ? Date.now() : null
        },
        $push: {
          history: {
            at: Date.now(),
            by: currentUser.userId,
            ip: getRequestIP(event, { xForwardedFor: true }),
            action: targetIsDeleted ? 'trash' : 'restore'
          }
        }
      })

    return {
      success: true,
      message: 'Staff profiles ' + (targetIsDeleted ? 'trashed' : 'restored') + ' successfully',
      data: result.modifiedCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
