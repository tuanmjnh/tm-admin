import { googleService } from '~~/server/services/google.service'

export default defineEventHandler(async (event) => {
  const provider = getRouterParam(event, 'id')

  if (provider === 'google') {
    const config = await googleService.getStoredToken()

    // Support both new structure (credentials) and legacy (config.tokens)
    const tokens = config.credentials || config.config?.tokens
    if (!tokens) {
      throw createError({ statusCode: 400, message: 'Google account not connected or missing tokens' })
    }

    let accessToken = tokens.access_token
    const refreshToken = tokens.refresh_token
    // Fallback if expiry_date is not stored: use connectedAt + expires_in
    let expiryDate = tokens.expiry_date || (config.config?.connectedAt + (tokens.expires_in * 1000))

    // Check if token expired (1 minute buffer)
    if (Date.now() > expiryDate - 60000) {
      if (!refreshToken) {
        throw createError({ statusCode: 401, message: 'Token expired and no refresh token available. Please reconnect.' })
      }
      try {
        const { clientId, clientSecret } = await googleService.getCredentials()
        if (!clientId || !clientSecret) {
          throw new Error('System credentials missing')
        }

        const newTokens: any = await googleService.refreshAccessToken(refreshToken, clientId, clientSecret)

        // Update DB
        config.credentials = {
          ...tokens,
          ...newTokens,
          expiry_date: Date.now() + (newTokens.expires_in * 1000)
        }

        // Ensure provider is set if missing
        if (!config.provider) config.provider = provider

        config.markModified('credentials')
        await config.save()

        accessToken = newTokens.access_token
      } catch (err) {
        console.error(err)
        throw createError({ statusCode: 401, message: 'Failed to refresh token. Please reconnect.' })
      }
    }

    return { accessToken }
  }

  throw createError({
    statusCode: 400,
    message: `Provider ${provider} not supported`
  })
})
