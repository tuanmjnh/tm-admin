import crypto from 'crypto'
import { cloudinaryService } from '~~/server/services/cloudinary.service'

export default defineEventHandler(async (event) => {
  // Check authentication
  const currentUser = event.context.user
  if (!currentUser)
    throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

  try {
    const query = getQuery(event)
    const { config, preset, folder: configFolder } = await cloudinaryService.getInstance()

    // Determine folder: Query param -> Config -> undefined (root)
    const folder = (query.folder as string) || (configFolder as string) || ''

    const timestamp = Math.round(Date.now() / 1000)

    // Signature generation
    // If folder is present, include it in signature
    const paramsToSign = `${folder && folder.toLowerCase() !== 'root' ? `folder=${folder}&` : ''}timestamp=${timestamp}&upload_preset=${preset}`

    const signature = crypto
      .createHash('sha1')
      .update(paramsToSign + config.api_secret)
      .digest('hex')

    return {
      signature,
      timestamp,
      cloudName: config.cloud_name,
      apiKey: config.api_key,
      preset,
      folder
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
