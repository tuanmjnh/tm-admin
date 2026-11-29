import { SystemData } from '~~/server/models/SystemData'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // Expect body: { ids: string[], isDeleted: boolean }
    if (body.ids && typeof body.isDeleted === 'boolean') {
      const targetIsDeleted = body.isDeleted
      const currentUser = event.context.user

      const result = await SystemData.updateMany(
        { _id: { $in: body.ids } },
        {
          $set: {
            isDeleted: targetIsDeleted,
            deletedAt: targetIsDeleted ? Date.now() : null
          },
          $push: {
            history: {
              at: Date.now(),
              by: currentUser?.userId,
              ip: getRequestIP(event, { xForwardedFor: true }),
              action: targetIsDeleted ? 'delete' : 'restore'
            }
          }
        }
      )
      return {
        success: true,
        data: { count: result.modifiedCount },
        message: targetIsDeleted ? 'Moved to trash' : 'Restored'
      }
    }

    throw createError({ statusCode: 400, message: 'Invalid request body', statusMessage: 'error.validation' })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
