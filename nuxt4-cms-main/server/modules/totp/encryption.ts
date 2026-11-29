import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { createError } from 'h3'

const ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH = 32
const IV_LENGTH = 12
const SALT_LENGTH = 16

function getMasterKey(): Buffer {
  let config: any = {}
  try {
    const fn = (globalThis as any).useRuntimeConfig
    if (typeof fn === 'function') {
      config = fn()
    }
  } catch { }

  const masterKey = (config.configEncryptionKey as string) ||
    process.env.CONFIG_ENCRYPTION_KEY ||
    (config.jwtSecret as string) ||
    process.env.JWT_SECRET ||
    'nuxt4-cms-default-encryption-salt-2026'

  return scryptSync(masterKey, 'nuxt4-cms-salt', KEY_LENGTH)
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return plaintext

  const masterKey = getMasterKey()

  try {
    const iv = randomBytes(IV_LENGTH)
    const cipher = createCipheriv(ALGORITHM, masterKey, iv)

    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final()
    ])

    const authTag = cipher.getAuthTag()

    return [
      masterKey.toString('base64').slice(0, SALT_LENGTH),
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64')
    ].join(':')
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: 'error.encryptionFailed',
      message: 'Failed to encrypt secret value'
    })
  }
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext || !ciphertext.includes(':')) return ciphertext

  const masterKey = getMasterKey()

  try {
    const parts = ciphertext.split(':')

    if (parts.length !== 4) {
      return ciphertext
    }

    const [, ivB64, authTagB64, encryptedB64] = parts as [string, string, string, string]

    const iv = Buffer.from(ivB64, 'base64')
    const authTag = Buffer.from(authTagB64, 'base64')
    const encrypted = Buffer.from(encryptedB64, 'base64')

    const decipher = createDecipheriv(ALGORITHM, masterKey, iv)
    decipher.setAuthTag(authTag)

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ])

    return decrypted.toString('utf8')
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: 'error.decryptionFailed',
      message: 'Failed to decrypt secret value'
    })
  }
}
