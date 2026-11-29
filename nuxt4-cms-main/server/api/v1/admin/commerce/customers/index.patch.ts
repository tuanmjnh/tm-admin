import { customerService } from '~~/server/services/customer.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]
    const targetIsDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

    // Prevent deleting self
    if (ids.includes(currentUser.userId)) {
      const filteredIds = ids.filter((id: string) => id !== currentUser.userId)
      if (filteredIds.length === 0)
        throw createError({ statusCode: 400, message: 'Cannot delete yourself', statusMessage: 'error.validation' })
    }

    const result = await customerService.softDeleteCustomers(
      ids,
      targetIsDeleted,
      currentUser.userId,
      getRequestIP(event, { xForwardedFor: true }) || undefined
    )

    return {
      success: true,
      message: 'Customers ' + (targetIsDeleted ? 'deleted' : 'restored') + ' successfully',
      data: result.usersCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
