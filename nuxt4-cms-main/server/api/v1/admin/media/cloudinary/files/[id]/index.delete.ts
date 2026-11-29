import { cloudinaryService } from '~~/server/services/cloudinary.service'

export default defineEventHandler(async (event) => {
  // Check authentication
  const currentUser = event.context.user
  if (!currentUser)
    throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

  try {
    const publicId = getRouterParam(event, 'id')

    if (!publicId)
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Missing public ID' })

    // Decode the public_id (it might be URL encoded)
    const decodedPublicId = decodeURIComponent(publicId)

    await cloudinaryService.deleteResources([decodedPublicId])

    return {
      success: true,
      message: 'File deleted successfully',
      statusMessage: 'success'
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
