import { ContentCategory } from '~~/server/models/ContentCategory'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    if (typeof body.ids === 'string') body.ids = [body.ids]
    const targetIsDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

    // Soft delete content categories
    const result = await ContentCategory.updateMany(
      { _id: { $in: body.ids } },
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
            action: targetIsDeleted ? 'delete' : 'restore'
          }
        }
      }
    )

    return {
      success: true,
      message: 'Categories ' + (targetIsDeleted ? 'deleted' : 'restored') + ' successfully',
      data: result.modifiedCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
