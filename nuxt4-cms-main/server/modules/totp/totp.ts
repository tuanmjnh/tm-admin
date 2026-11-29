import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { generateSecret, generateURI, verify as verifyOtp } from 'otplib'

const RECOVERY_COUNT = 10
const RECOVERY_GROUP = 5
const EPOCH_TOLERANCE_SEC = 30

export function createTotpSecret(): string {
  return generateSecret({ length: 20 })
}

export function buildOtpauthUrl(secret: string, label: string, issuer = 'Nuxt4 CMS'): string {
  return generateURI({ issuer, label, secret })
}

export async function verifyTotpToken(secret: string, token: string): Promise<boolean> {
  const code = String(token || '').replace(/\s+/g, '')
  if (!/^\d{6}$/.test(code)) return false
  try {
    const result = await verifyOtp({ secret, token: code, epochTolerance: EPOCH_TOLERANCE_SEC })
    return result.valid
  } catch {
    return false
  }
}

/** Backup code format XXXXX-XXXXX (10 chars [A-Z0-9], displayed once). */
export function generateRecoveryCodes(count = RECOVERY_COUNT): string[] {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const codes: string[] = []
  for (let i = 0; i < count; i++) {
    let raw = ''
    for (let j = 0; j < RECOVERY_GROUP * 2; j++) {
      raw += alphabet.charAt(randomBytes(1).readUInt8(0) % alphabet.length)
    }
    codes.push(`${raw.slice(0, RECOVERY_GROUP)}-${raw.slice(RECOVERY_GROUP)}`)
  }
  return codes
}

export function normalizeRecoveryCode(code: string): string {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(normalizeRecoveryCode(code)).digest('hex')
}

export function hashRecoveryCodes(codes: string[]): string[] {
  return codes.map(hashRecoveryCode)
}

/** Returns matching hash index (constant-time), or -1 if none match. */
export function matchRecoveryCode(code: string, hashedCodes: string[]): number {
  const normalized = normalizeRecoveryCode(code)
  if (!normalized) return -1
  const candidate = Buffer.from(hashRecoveryCode(normalized), 'hex')
  for (let i = 0; i < hashedCodes.length; i++) {
    const stored = Buffer.from(hashedCodes[i] || '', 'hex')
    if (stored.length === candidate.length && timingSafeEqual(stored, candidate)) return i
  }
  return -1
}
