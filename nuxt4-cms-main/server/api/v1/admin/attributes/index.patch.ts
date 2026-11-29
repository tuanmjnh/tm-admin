import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })

    const targetIsDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

    const result = await attributeService.updateAttributesStatus(
      body.ids,
      targetIsDeleted,
      event.context.user,
      getRequestIP(event, { xForwardedFor: true }) || null
    )

    return {
      success: true,
      message: 'Attributes ' + (targetIsDeleted ? 'deleted' : 'restored') + ' successfully',
      data: result.modifiedCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
