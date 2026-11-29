import { keywordService } from '~~/server/services/keywords.service'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    return await keywordService.getKeywordsList(query)
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
