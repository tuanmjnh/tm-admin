import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)

    if (!body.ids || (Array.isArray(body.ids) && body.ids.length === 0))
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'ID is required' })

    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]
    const { isActive } = body

    if (typeof isActive !== 'boolean')
      throw createError({
        statusCode: 400,
        statusMessage: 'error.validation',
        message: 'isActive status is required and must be a boolean'
      })

    // Optional: Prevent locking self?
    // if (!isActive && ids.includes(currentUser.userId)) { ... }

    const result = await User.updateMany(
      { _id: { $in: ids } },
      {
        $set: { isActive },
        $push: {
          history: {
            at: Date.now(),
            by: currentUser.userId,
            ip: getRequestIP(event, { xForwardedFor: true }) || null,
            action: isActive ? 'unlock_user' : 'lock_user'
          }
        }
      }
    )

    return { success: true, modifiedCount: result.modifiedCount, isActive }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
