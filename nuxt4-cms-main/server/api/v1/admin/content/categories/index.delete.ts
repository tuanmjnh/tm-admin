import { ContentCategory } from '~~/server/models/ContentCategory'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    if (typeof body.ids === 'string') body.ids = [body.ids]

    const result = await ContentCategory.deleteMany({ _id: { $in: body.ids } })

    return { success: true, message: 'Content categories deleted permanently', data: result.deletedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
