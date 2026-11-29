import { DocumentTemplate } from '~~/server/models/DocumentTemplate'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = {}
    if (query.type) {
      filter.type = query.type
    }
    const templates = await DocumentTemplate.find(filter).sort({ isDefault: -1, createdAt: -1 }).lean()
    return {
      success: true,
      data: templates
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to list document templates'
    })
  }
})
