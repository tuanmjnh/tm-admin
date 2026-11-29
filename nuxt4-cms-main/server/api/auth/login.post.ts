import { z } from 'zod'
import { userService } from '~~/server/services/user.service'

const loginSchema = z.object({
  usernameOrEmail: z.string().min(1, 'Username or Email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  deviceId: z.string().min(1, 'Device ID is required')
})

export default defineEventHandler(async (event) => {
  try {
    // Parse and validate request body
    const body = await readBody(event)
    const { usernameOrEmail, password, deviceType = 'web', deviceId } = loginSchema.extend({
      deviceType: z.enum(['pc', 'mobile', 'tablet', 'web']).optional()
    }).parse(body)

    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    const userAgent = getRequestHeader(event, 'user-agent')

    // Use unified service for login
    const loginResult = await userService.login(
      usernameOrEmail,
      password,
      deviceType,
      deviceId,
      userAgent,
      ip
    )

    // Two-factor authentication required
    if ((loginResult as any).totpRequired) {
      return {
        success: true,
        data: loginResult
      }
    }

    const { user, accessToken, refreshToken } = loginResult

    // Set Refresh Token as HTTP-Only Cookie
    setCookie(event, 'auth_refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 // 7 days
    })
    setCookie(event, 'auth_logged_in', 'true', {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 // 7 days
    })

    return {
      success: true,
      data: {
        user: {
          id: user._id.toString(),
          email: user.email,
          username: user.username,
          name: user.profile?.fullName || user.username,
          profile: user.profile,
          role: user.roleId,
          roles: user.roleId ? [user.roleId] : [], // Compatibility with permissions composable
          avatar: user.profile?.avatar || null,
          type: user.type,
          customerId: (user as any).customerId?._id || (user as any).customerId,
          supplierId: user.supplierId,
          warehouseId: (user as any).warehouseId,
          isRoot: user.isRoot
        },
        accessToken
      }
    }
  } catch (error: any) {
    if (error.name === 'ZodError')
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
