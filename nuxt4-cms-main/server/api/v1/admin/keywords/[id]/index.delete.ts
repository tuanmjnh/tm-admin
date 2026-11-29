import { keywordService } from '~~/server/services/keywords.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id') as string
    await keywordService.deleteKeywords(id)
    return { success: true, message: 'Keywords deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
