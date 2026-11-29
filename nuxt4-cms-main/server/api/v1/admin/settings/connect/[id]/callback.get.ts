import { googleService } from '~~/server/services/google.service'
import { Connect } from '~~/server/models/Connect'

export default defineEventHandler(async (event) => {
  const provider = getRouterParam(event, 'id')
  const query = getQuery(event)
  const code = query.code as string
  const error = query.error as string

  if (provider === 'google') {
    if (error) {
      throw createError({
        statusCode: 400,
        message: `Google Auth Error: ${error}`
      })
    }

    if (!code) {
      throw createError({
        statusCode: 400,
        message: 'No code provided'
      })
    }

    const { clientId, clientSecret, redirectUri: configRedirectUri } = await googleService.getCredentials()

    if (!clientId || !clientSecret) {
      throw createError({
        statusCode: 500,
        message: 'Google connection configuration missing (Client ID/Secret)'
      })
    }

    const reqUrl = getRequestURL(event)
    const redirectUri = configRedirectUri || `${reqUrl.protocol}//${reqUrl.host}/api/v1/admin/settings/connect/${provider}/callback`

    try {
      // 1. Exchange code for tokens
      const tokens = await googleService.exchangeCodeForToken(code, clientId, clientSecret, redirectUri)

      // 2. Get User Profile
      const profile = await googleService.getUserProfile(tokens.access_token)

      const currentUser = event.context.user

      // 3. Update or Create Connect Record
      await Connect.findOneAndUpdate(
        { key: 'google' },
        {
          title: 'Google',
          key: 'google',
          provider: 'google',
          credentials: {
            ...tokens,
            expiry_date: Date.now() + (tokens.expires_in * 1000)
          },
          config: {
            connected: true,
            connectedAt: Date.now(),
            email: profile.email
          },
          isConnected: true,
          profile: profile,
          $push: {
            history: {
              at: Date.now(),
              by: currentUser?.userId,
              ip: getRequestIP(event, { xForwardedFor: true }),
              action: 'connect'
            }
          }
        },
        { upsert: true, returnDocument: 'after' }
      ).lean()

      const successHtml = `
        <html>
          <body style="background: #111; color: #fff; display: flex; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif;">
            <div style="text-align: center;">
              <h2>Connection Successful!</h2>
              <p>Closing window...</p>
              <script>
                window.opener.postMessage({ type: 'oauth-connect', provider: '${provider}', status: 'success' }, window.location.origin);
                setTimeout(() => window.close(), 1000);
              </script>
            </div>
          </body>
        </html>
      `
      return successHtml
    } catch (err: any) {
      console.error('Google Callback Error:', err)
      const errorHtml = `
        <html>
          <body style="background: #111; color: #fff; display: flex; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif;">
            <div style="text-align: center; color: #ff4444;">
              <h2>Connection Failed</h2>
              <p>${err.message}</p>
              <button onclick="window.close()" style="margin-top: 20px; padding: 8px 16px; cursor: pointer;">Close Window</button>
              <script>
                window.opener.postMessage({ type: 'oauth-connect', provider: '${provider}', status: 'error', message: '${err.message}' }, window.location.origin);
              </script>
            </div>
          </body>
        </html>
      `
      return errorHtml
    }
  }

  throw createError({
    statusCode: 400,
    message: `Provider ${provider} not supported`
  })
})
