import { DocumentTemplate } from '~~/server/models/DocumentTemplate'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    await DocumentTemplate.findByIdAndDelete(id)
    return {
      success: true
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to delete document template'
    })
  }
})
