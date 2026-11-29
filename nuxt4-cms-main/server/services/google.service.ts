import { Connect } from '~~/server/models/Connect'
import { configService } from '~~/server/services/config.service'

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USER_INFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo'

interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
  id_token?: string;
}

export const googleService = {
  async getCredentials() {
    return {
      clientId: configService.get('google_client_id'),
      clientSecret: configService.get('google_client_secret'),
      redirectUri: configService.get('google_redirect_uri')
    }
  },

  async getStoredToken() {
    return await Connect.findOne({ key: 'google' })
  },

  getAuthUrl(clientId: string, redirectUri: string) {
    const scopes = [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/spreadsheets.readonly',
      'https://www.googleapis.com/auth/documents.readonly',
      'https://mail.google.com/'
    ]

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline', // Important for refresh_token
      prompt: 'consent' // Force consent to ensure refresh_token is returned
    })

    return `${GOOGLE_AUTH_URL}?${params.toString()}`
  },

  async exchangeCodeForToken(code: string, clientId: string, clientSecret: string, redirectUri: string) {
    // @ts-ignore
    const response = await $fetch<GoogleTokenResponse>(GOOGLE_TOKEN_URL, {
      method: 'POST',
      body: {
        code: code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      }
    })
    return response
  },

  async refreshAccessToken(refreshToken: string, clientId: string, clientSecret: string) {
    const response = await $fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      body: {
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      }
    })
    return response
  },

  async getUserProfile(accessToken: string) {
    return await $fetch<any>(GOOGLE_USER_INFO_URL, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      } as any
    })
  },

  async getValidToken() {
    const config = await this.getStoredToken()

    if (!config || !config.credentials) {
      throw createError({ statusCode: 500, message: 'Google account not connected in CMS' })
    }

    const tokens = config.credentials
    let accessToken = tokens.access_token
    const refreshToken = tokens.refresh_token

    const expiryDate = tokens.expiry_date || ((config.config?.connectedAt || Date.now()) + (tokens.expires_in * 1000))

    // Refresh if less than 1 minute remaining
    if (Date.now() > (expiryDate - 60000)) {
      if (!refreshToken) {
        throw createError({ statusCode: 401, message: 'Google token expired and no refresh token available' })
      }

      try {
        const { clientId, clientSecret } = await this.getCredentials()
        if (!clientId || !clientSecret) {
          throw new Error('System credentials missing')
        }

        const newTokens: any = await this.refreshAccessToken(refreshToken, clientId, clientSecret)

        // Update DB record
        config.credentials = {
          ...tokens,
          ...newTokens,
          expiry_date: Date.now() + (newTokens.expires_in * 1000)
        }

        if (!config.provider) config.provider = 'google'

        config.markModified('credentials')
        await config.save()

        accessToken = newTokens.access_token
      } catch (err: any) {
        console.error('Failed to refresh Google token:', err.message)
        throw createError({ statusCode: 401, message: 'Failed to refresh Google token' })
      }
    }

    return accessToken
  }
}
