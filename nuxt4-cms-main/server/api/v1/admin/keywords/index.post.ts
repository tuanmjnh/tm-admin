import { createKeywordSchema } from '~~/shared/schemas/keyword'
import { keywordService } from '~~/server/services/keywords.service'

export default defineEventHandler(async (event) => {
  try {
    const data = await readValidatedBody(event, body => createKeywordSchema((k: string) => k).partial().parse(body))

    const keywords = await keywordService.createKeyword(
      data,
      event.context.user,
      getRequestIP(event, { xForwardedFor: true }) || null
    )

    return { success: true, data: keywords }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, statusMessage: 'error.validation', message: error.errors })
    if (error.code === 11000) throw createError({ statusCode: 400, statusMessage: 'error.exist_slug', message: 'Slug already exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
