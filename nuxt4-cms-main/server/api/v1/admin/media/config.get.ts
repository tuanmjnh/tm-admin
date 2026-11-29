import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  try {
    // 1. Fetch relevant config items for Media module
    // We only expose non-sensitive or essential identification info
    const cloudName = configService.get('cloudinary_cloud_name')
    const uploadPreset = configService.get('cloudinary_upload_preset')
    const folder = configService.get('cloudinary_folder')
    const apiKey = configService.get('cloudinary_api_key')
    const apiSecret = configService.get('cloudinary_api_secret')

    const isCloudinaryConnected = !!(cloudName && apiKey && apiSecret)

    return {
      success: true,
      data: {
        cloudinary: {
          connected: isCloudinaryConnected,
          cloudName,
          uploadPreset,
          folder
        },
        image_storage_mode: configService.get('image_storage_mode')
      }
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
