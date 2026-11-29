import { z } from 'zod'
import { authService } from '~~/server/services/auth.service'
import { userService } from '~~/server/services/user.service'
import { verifyLoginCode } from '~~/server/modules/totp/service'
import { User } from '~~/server/models/User'
import { setAuthCookies, formatAuthUser } from '~~/server/utils/authCookies'

const totpLoginSchema = z.object({
  pendingTotpToken: z.string().min(1, 'Pending TOTP token is required'),
  code: z.string().min(1, 'Authentication code is required'),
  deviceId: z.string().min(1, 'Device ID is required'),
  deviceType: z.enum(['pc', 'mobile', 'tablet', 'web']).optional().default('web')
})

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { pendingTotpToken, code, deviceId, deviceType } = totpLoginSchema.parse(body)

    const challenge = authService.verifyTotpChallenge(pendingTotpToken)
    if (!challenge || !challenge.userId) {
      throw createError({
        statusCode: 401,
        statusMessage: 'error.invalidTotpChallenge',
        message: 'Invalid or expired two-factor challenge'
      })
    }

    await verifyLoginCode(challenge.userId, code.trim())

    const user = await User.findById(challenge.userId).populate([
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
