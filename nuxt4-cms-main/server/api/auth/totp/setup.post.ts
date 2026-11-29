import QRCode from 'qrcode'
import { setupTotp } from '~~/server/modules/totp/service'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user
  if (!currentUser?.userId) {
    throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })
  }

  try {
    const { otpauthUrl } = await setupTotp(currentUser.userId)
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      margin: 2,
      width: 256,
      errorCorrectionLevel: 'M'
    })

    return {
      success: true,
      data: {
        qrDataUrl,
        otpauthUrl
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
