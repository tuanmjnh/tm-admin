import { createError } from 'h3'
import { User } from '../../models/User'
import { encryptSecret, decryptSecret } from './encryption'
import {
  createTotpSecret,
  buildOtpauthUrl,
  verifyTotpToken,
  generateRecoveryCodes,
  hashRecoveryCodes,
  matchRecoveryCode
} from './totp'

export interface TotpUserState {
  id: string
  email: string
  username: string
  totpEnabled: boolean
}

export async function getTotpState(userId: string): Promise<TotpUserState | null> {
  const user = await User.findById(userId).select('email username totpEnabled').lean()
  if (!user) return null
  return {
    id: user._id.toString(),
    email: user.email,
    username: user.username,
    totpEnabled: !!user.totpEnabled
  }
}

/** Generate (or replace) pending verification secret - 2FA not yet enabled */
export async function setupTotp(userId: string): Promise<{ otpauthUrl: string }> {
  const user = await User.findById(userId).select('email username totpEnabled')
  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'error.user_not_found', message: 'User not found' })
  }
  if (user.totpEnabled) {
    throw createError({ statusCode: 409, statusMessage: 'error.totpAlreadyEnabled', message: 'Two-factor authentication is already enabled' })
  }

  const secret = createTotpSecret()
  user.totpSecret = encryptSecret(secret)
  await user.save()

  const issuer = 'Nuxt4 CMS'
  const label = `${user.email} (${user.username})`
  return { otpauthUrl: buildOtpauthUrl(secret, label, issuer) }
}

/** Verify code -> enable 2FA + issue recovery codes (displayed once) */
export async function enableTotp(userId: string, code: string): Promise<string[]> {
  const user = await User.findById(userId).select('email username totpSecret totpEnabled recoveryCodes')
  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'error.user_not_found', message: 'User not found' })
  }
  if (user.totpEnabled) {
    throw createError({ statusCode: 409, statusMessage: 'error.totpAlreadyEnabled', message: 'Two-factor authentication is already enabled' })
  }
  if (!user.totpSecret) {
    throw createError({ statusCode: 400, statusMessage: 'error.totpNotSetup', message: 'Two-factor setup has not been started' })
  }

  const valid = await verifyTotpToken(decryptSecret(user.totpSecret), code)
  if (!valid) {
    throw createError({ statusCode: 400, statusMessage: 'error.invalidTotpCode', message: 'Invalid authentication code' })
  }

  const recoveryCodes = generateRecoveryCodes()
  user.totpEnabled = true
  user.recoveryCodes = hashRecoveryCodes(recoveryCodes)
  await user.save()

  return recoveryCodes
}

/** Disable 2FA - verify with TOTP code or an unused recovery code */
export async function disableTotp(userId: string, code: string): Promise<void> {
  const user = await User.findById(userId).select('totpEnabled totpSecret recoveryCodes')
  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'error.user_not_found', message: 'User not found' })
  }
  if (!user.totpEnabled) {
    throw createError({ statusCode: 400, statusMessage: 'error.totpNotEnabled', message: 'Two-factor authentication is not enabled' })
  }

  const valid = await verifyCodeOrRecovery(user, code)
  if (!valid) {
    throw createError({ statusCode: 400, statusMessage: 'error.invalidTotpCode', message: 'Invalid authentication code' })
  }

  user.totpEnabled = false
  user.totpSecret = null
  user.recoveryCodes = []
  await user.save()
}

/**
 * Verify during login flow: TOTP code or recovery code.
 * Returns 'totp' | 'recovery'; throws 400 if invalid.
 */
export async function verifyLoginCode(userId: string, code: string): Promise<'totp' | 'recovery'> {
  const user = await User.findById(userId).select('totpEnabled totpSecret recoveryCodes')
  if (!user || !user.totpEnabled) {
    throw createError({ statusCode: 400, statusMessage: 'error.totpNotEnabled', message: 'Two-factor authentication is not enabled' })
  }

  if (/^\d{6}$/.test(String(code || '').replace(/\s+/g, ''))) {
    if (user.totpSecret && await verifyTotpToken(decryptSecret(user.totpSecret), code)) {
      return 'totp'
    }
    throw createError({ statusCode: 400, statusMessage: 'error.invalidTotpCode', message: 'Invalid authentication code' })
  }

  const used = await consumeRecoveryCode(user, code)
  if (!used) {
    throw createError({ statusCode: 400, statusMessage: 'error.invalidTotpCode', message: 'Invalid authentication code' })
  }
  return 'recovery'
}

async function verifyCodeOrRecovery(
  user: any,
  code: string
): Promise<boolean> {
  if (user.totpSecret && await verifyTotpToken(decryptSecret(user.totpSecret), code)) {
    return true
  }
  return consumeRecoveryCode(user, code)
}

/** Match and consume recovery code (removes from hash list). Returns false if no match. */
async function consumeRecoveryCode(
  user: any,
  code: string
): Promise<boolean> {
  if (!user.recoveryCodes || !Array.isArray(user.recoveryCodes) || !user.recoveryCodes.length) {
    return false
  }

  const idx = matchRecoveryCode(code, user.recoveryCodes)
  if (idx < 0) return false

  user.recoveryCodes.splice(idx, 1)
  await User.updateOne({ _id: user._id }, { recoveryCodes: user.recoveryCodes })
  return true
}
