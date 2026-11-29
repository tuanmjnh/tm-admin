import { googleService } from '~~/server/services/google.service'

export default defineEventHandler(async (event) => {
  const provider = getRouterParam(event, 'id')

  if (provider === 'google') {
    const { clientId, clientSecret, redirectUri } = await googleService.getCredentials()
    // console.log(clientId, clientSecret, redirectUri)
    if (!clientId) {
      throw createError({
        statusCode: 400,
        message: 'Google connection not configured. Please add Client ID in System Settings.'
      })
    }

    // Construct redirect URI dynamically based on request or config
    const reqUrl = getRequestURL(event)
    const redirect = redirectUri || `${reqUrl.protocol}//${reqUrl.host}/api/v1/admin/settings/connect/${provider}/callback`
    // console.log(redirect)
    const url = googleService.getAuthUrl(clientId, redirect)

    return sendRedirect(event, url)
  }

  throw createError({
    statusCode: 400,
    message: `Provider ${provider} not supported`
  })
})
