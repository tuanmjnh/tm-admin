import { contentService } from '~~/server/services/content.service'
import { createPostSchema } from '~~/shared/schemas/post'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const data = createPostSchema((k: string) => k).parse(body)

    const item = await contentService.createContent(
      'post',
      data,
      currentUser,
      getRequestIP(event, { xForwardedFor: true }) || null
    )

    return { success: true, data: item }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
