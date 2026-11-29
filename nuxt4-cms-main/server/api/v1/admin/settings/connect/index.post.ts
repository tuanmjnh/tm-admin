import { cloudinaryService } from '~~/server/services/cloudinary.service'
import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  // Ensure latest config is loaded from DB
  await configService.load(true)

  const body = await readBody(event)
  const { provider, ...credentials } = body

  if (!provider) {
    throw createError({ statusCode: 400, message: 'Provider is required' })
  }

  const currentUser = event.context.user

  if (provider === 'cloudinary') {
    const connect = await cloudinaryService.connect(
      credentials,
      currentUser,
      getRequestIP(event, { xForwardedFor: true })
    )

    return { success: true, connect }
  }

  throw createError({ statusCode: 400, message: `Provider ${provider} not supported for manual connection` })
})
