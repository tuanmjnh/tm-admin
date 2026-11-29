import { createKeywordSchema } from '~~/shared/schemas/keyword'
import { keywordService } from '~~/server/services/keywords.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id') as string
    const data = await readValidatedBody(event, body => createKeywordSchema((k: string) => k).partial().parse(body))

    const keywords = await keywordService.updateKeyword(
      id,
      data,
      event.context.user,
      getRequestIP(event, { xForwardedFor: true }) || null
    )

    return { success: true, data: keywords }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
