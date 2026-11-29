import { contentService } from '~~/server/services/content.service'
import { createPostSchema } from '~~/shared/schemas/post'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })

  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const data = createPostSchema((k: string) => k).partial().parse(body)

    const item = await contentService.updateContent(
      id,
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
