import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    const refreshToken = getCookie(event, 'auth_refresh_token')
    if (refreshToken) await userService.logout(refreshToken)

    // Clear cookies
    deleteCookie(event, 'auth_refresh_token')
    deleteCookie(event, 'auth_token')
    deleteCookie(event, 'auth_logged_in')

    return { success: true, message: 'Logout successfully' }
  } catch (error) {
    // Ignore errors during logout
    return { success: true, message: 'Logout successfully' }
  }
})
