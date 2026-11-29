import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async () => {
  try {
    const defaults = configService.getDefaults()
    const flatDefaults = { ...defaults.public, ...defaults.private }
    return { success: true, data: flatDefaults }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      message: error.message,
      statusMessage: 'error.server_error'
    })
  }
})
