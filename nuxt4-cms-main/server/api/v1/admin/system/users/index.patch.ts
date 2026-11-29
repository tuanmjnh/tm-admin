import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    if (typeof body.ids === 'string') body.ids = [body.ids]
    const targetIsDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

    // Prevent deleting self (optional but good practice)
    if (body.ids.includes(currentUser.userId)) {
      // filter out self
      body.ids = body.ids.filter((id: string) => id !== currentUser.userId)
      if (body.ids.length === 0) {
        throw createError({ statusCode: 400, message: 'Cannot delete yourself', statusMessage: 'error.validation' })
      }
    }

    // Soft delete users
    const result = await User.updateMany(
      { _id: { $in: body.ids } },
      {
        $set: {
          isDeleted: targetIsDeleted,
          deletedAt: targetIsDeleted ? Date.now() : null,
          isActive: !targetIsDeleted // Also set active to false
        },
        $push: {
          history: {
            at: Date.now(),
            by: currentUser.userId,
            ip: getRequestIP(event, { xForwardedFor: true }),
            action: targetIsDeleted ? 'delete' : 'restore'
          }
        }
      })

    return { success: true, message: 'Users ' + (targetIsDeleted ? 'deleted' : 'restored') + ' successfully', data: result.modifiedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
