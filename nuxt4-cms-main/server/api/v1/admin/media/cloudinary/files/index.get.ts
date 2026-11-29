import { cloudinaryService } from '~~/server/services/cloudinary.service'

export default defineEventHandler(async (event) => {
  // Check authentication
  const currentUser = event.context.user
  if (!currentUser)
    throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

  try {
    const query = getQuery(event)

    const next_cursor = query.next_cursor as string
    const max_results = Number(query.max_results) || 20
    const folder = query.folder as string

    // Use Service
    const result = await cloudinaryService.listResources(folder, max_results, next_cursor)

    return result
  } catch (error: any) {
    if (error.statusCode) throw error
    const message = error.error?.message || error.message || 'error.server_error'
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message })
  }
})
