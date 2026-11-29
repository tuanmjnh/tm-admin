import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    const refreshToken = getCookie(event, 'auth_refresh_token')
    if (!refreshToken) throw createError({ statusCode: 401, message: 'Refresh token is required', statusMessage: 'error.token_required' })
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    const userAgent = getRequestHeader(event, 'user-agent')

    const { accessToken } = await userService.refreshToken(refreshToken, userAgent, ip)

    return {
      success: true,
      data: {
        accessToken
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
