import { z } from 'zod'
import { finishAuthentication } from '~~/server/modules/webauthn/service'
import { userService } from '~~/server/services/user.service'
import { User } from '~~/server/models/User'
import { setAuthCookies, formatAuthUser } from '~~/server/utils/authCookies'

const passkeyLoginSchema = z.object({
  credential: z.any(),
  deviceId: z.string().min(1, 'Device ID is required'),
  deviceType: z.enum(['pc', 'mobile', 'tablet', 'web']).optional().default('web')
})

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { credential, deviceId, deviceType } = passkeyLoginSchema.parse(body)

    const { userId } = await finishAuthentication(event, credential)

    const user = await User.findById(userId).populate([
      {
        path: 'roleId',
        populate: { path: 'allowedRoutes', select: 'permissions' }
      },
      { path: 'customerId', select: '_id code' }
    ])

    if (!user || !user.isActive) {
      throw createError({
        statusCode: 404,
        statusMessage: 'error.user_not_found',
        message: 'User not found or inactive'
      })
    }

    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    const userAgent = getRequestHeader(event, 'user-agent')

    const { accessToken, refreshToken } = await userService.issueUserSession(
      user,
      deviceType,
      deviceId,
      userAgent,
      ip
    )

    setAuthCookies(event, refreshToken)

    return {
      success: true,
      data: {
        user: formatAuthUser(user),
        accessToken
      }
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
