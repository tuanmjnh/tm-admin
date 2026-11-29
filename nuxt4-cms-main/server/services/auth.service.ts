/**
 * Auth Service - Handles authentication, tokens, and permissions
 */

import jwt from 'jsonwebtoken'
import { configService } from '~~/server/services/config.service'
import { User } from '~~/server/models/User'
import { createError } from 'h3'

export interface JWTPayload {
  userId: string
  email: string
  username: string
  name: string
  roles: string[]
  deviceType?: 'pc' | 'mobile' | 'tablet' | 'web'
  sessionId?: string
}

export const authService = {
  /**
   * JWT Helpers
   */
  generateAccessToken(payload: JWTPayload): string {
    const config = useRuntimeConfig()
    const { exp, iat, nbf, jti, ...cleanPayload } = payload as any
    const expiresIn = (configService.get('jwt_expire') || config.jwtExpire || '1h') as string | number
    return jwt.sign(cleanPayload, config.jwtSecret as jwt.Secret, {
      expiresIn: expiresIn as jwt.SignOptions['expiresIn']
    })
  },

  generateRefreshToken(payload: JWTPayload): string {
    const config = useRuntimeConfig()
    const { exp, iat, nbf, jti, ...cleanPayload } = payload as any
    const expiresIn = (configService.get('jwt_refresh_expire') || config.jwtRefreshExpire || '7d') as string | number
    return jwt.sign(cleanPayload, config.jwtRefreshSecret as jwt.Secret, {
      expiresIn: expiresIn as jwt.SignOptions['expiresIn']
    })
  },

  verifyAccessToken(token: string): JWTPayload | null {
    try {
      const config = useRuntimeConfig()
      return jwt.verify(token, config.jwtSecret as string) as JWTPayload
    } catch (error) {
      return null
    }
  },

  verifyRefreshToken(token: string): JWTPayload | null {
    try {
      const config = useRuntimeConfig()
      return jwt.verify(token, config.jwtRefreshSecret as string) as JWTPayload
    } catch (error) {
      return null
    }
  },

  /**
   * TOTP Challenge Tokens (Short-lived, 5 mins)
   */
  signTotpChallenge(payload: { userId: string; deviceType?: string; deviceId?: string }): string {
    const config = useRuntimeConfig()
    return jwt.sign({ ...payload, purpose: 'totp' }, config.jwtSecret as jwt.Secret, {
      expiresIn: '5m'
    })
  },

  verifyTotpChallenge(token: string): { userId: string; deviceType?: string; deviceId?: string } | null {
    try {
      const config = useRuntimeConfig()
      const payload = jwt.verify(token, config.jwtSecret as string) as any
      if (payload.purpose !== 'totp' || !payload.userId) return null
      return payload
    } catch {
      return null
    }
  },

  /**
   * Permission logic
   */
  hasPermission(path: string, method: string, userPermissions: string[]): boolean {
    if (!userPermissions || userPermissions.length === 0) return false
    if (userPermissions.includes('*')) return true

    const pathOnly = path.split('?')[0] ?? ''
    const methodUpper = method.toUpperCase()

    return userPermissions.some(permission => {
      let reqMethod = 'ALL'
      let reqPath = permission

      const methodMatch = permission.match(/^([A-Za-z]+):(\/.*)$/)
      if (methodMatch) {
        reqMethod = (methodMatch[1] ?? 'ALL').toUpperCase()
        reqPath = methodMatch[2] ?? ''
      }

      if (reqMethod !== 'ALL' && reqMethod !== methodUpper) return false
      if (reqPath === pathOnly || pathOnly.startsWith(reqPath + '/')) return true

      if (reqPath.endsWith('*')) {
        const prefix = reqPath.slice(0, -1)
        return pathOnly.startsWith(prefix)
      }

      // Handle parameterized routes /:id
      if (reqPath.includes('/:')) {
        const regexStr = reqPath
          .replace(/\./g, '\\.')
          .replace(/\/\*$/, '/.*')
          .replace(/\/:[^/]+/g, '/[^/]+')
        const regex = new RegExp(`^${regexStr}$`)
        return regex.test(pathOnly)
      }

      return false
    })
  },

  /**
   * Root verification (Double check)
   */
  async ensureRoot(userId: string) {
    if (userId === 'system-seed') return true
    const user = await User.findById(userId).select('isRoot').lean()
    if (!user || !user.isRoot) {
      throw createError({ statusCode: 403, message: 'Forbidden: Root verification failed' })
    }
    return true
  }
}
