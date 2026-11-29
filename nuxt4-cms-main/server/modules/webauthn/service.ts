import { createError, getHeader, type H3Event } from 'h3'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type WebAuthnCredential as ServerWebAuthnCredential
} from '@simplewebauthn/server'
import WebAuthnCredential from '../../models/WebAuthnCredential'
import { challengeRegistry } from './registry'
import { base64urlDecode, base64urlEncode } from './utils'

export interface PasskeyInfo {
  id: string
  credentialId: string
  deviceName?: string
  transports: string[]
  createdAt: number
  lastUsedAt?: number | null
}

const RP_NAME = 'Nuxt4 CMS'
const TIMEOUT = 60000

function getOrigin(event: any): string {
  const origin = getHeader(event, 'origin')
  if (origin) return origin
  const referer = getHeader(event, 'referer')
  if (referer) {
    try {
      const u = new URL(referer)
      return `${u.protocol}//${u.host}`
    } catch { }
  }
  return 'http://localhost:3000'
}

function getRPID(event: any): string {
  const host = getHeader(event, 'host') || 'localhost'
  return host.split(':')[0] || 'localhost'
}

export async function startRegistration(
  event: any,
  userId: string,
  username: string,
  displayName: string
) {
  const origin = getOrigin(event)
  const rpId = getRPID(event)

  const existingCredentials = await WebAuthnCredential.find({ user: userId }).select('credentialId transports').lean()

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rpId,
    userID: new TextEncoder().encode(userId),
    userName: username,
    userDisplayName: displayName,
    timeout: TIMEOUT,
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred'
    },
    supportedAlgorithmIDs: [-7, -257], // ES256, RS256
    excludeCredentials: existingCredentials.map(c => ({
      id: c.credentialId,
      type: 'public-key' as const,
      transports: c.transports as any[]
    }))
  })

  challengeRegistry.store({
    challenge: options.challenge,
    userId,
    type: 'register',
    expiresAt: Date.now() + TIMEOUT
  })

  return {
    challenge: options.challenge,
    user: {
      id: options.user.id,
      name: username,
      displayName
    },
    rp: {
      id: rpId,
      name: RP_NAME
    },
    pubKeyCredParams: options.pubKeyCredParams,
    timeout: TIMEOUT,
    attestation: options.attestation,
    authenticatorSelection: options.authenticatorSelection
  }
}

export async function finishRegistration(
  event: any,
  userId: string,
  credential: any,
  deviceName?: string
) {
  const origin = getOrigin(event)
  const rpId = getRPID(event)

  const clientData = JSON.parse(new TextDecoder().decode(base64urlDecode(credential.response.clientDataJSON)))
  const storedChallenge = challengeRegistry.consume(clientData.challenge)

  if (!storedChallenge || storedChallenge.userId !== userId || storedChallenge.type !== 'register') {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.invalidChallenge',
      message: 'Invalid or expired challenge'
    })
  }

  const verification = await verifyRegistrationResponse({
    response: credential,
    expectedChallenge: storedChallenge.challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    requireUserVerification: false
  })

  if (!verification.verified || !verification.registrationInfo) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.registrationFailed',
      message: 'Registration verification failed'
    })
  }

  const { credential: regCredential, aaguid } = verification.registrationInfo
  const credentialIdB64 = regCredential.id
  const publicKeyB64 = base64urlEncode(regCredential.publicKey)
  const counter = regCredential.counter

  const existing = await WebAuthnCredential.findOne({ credentialId: credentialIdB64 })
  if (existing) {
    throw createError({
      statusCode: 409,
      statusMessage: 'error.credentialExists',
      message: 'Credential already registered'
    })
  }

  const transports = credential.response.transports || []

  const saved = await WebAuthnCredential.create({
    user: userId,
    credentialId: credentialIdB64,
    publicKey: publicKeyB64,
    counter,
    transports,
    deviceName: deviceName || 'Passkey',
    aaguid: aaguid || undefined,
    createdAt: Date.now()
  })

  return {
    id: saved._id.toString(),
    credentialId: saved.credentialId,
    deviceName: saved.deviceName,
    transports: saved.transports,
    createdAt: saved.createdAt,
    lastUsedAt: saved.lastUsedAt ?? undefined
  }
}

export async function startAuthentication(
  event: any,
  userId?: string | null
) {
  const origin = getOrigin(event)
  const rpId = getRPID(event)

  let allowCredentials: { id: string; type: 'public-key'; transports: any[] }[] = []
  if (userId) {
    const credentials = await WebAuthnCredential.find({ user: userId }).select('credentialId transports').lean()
    allowCredentials = credentials.map(c => ({
      id: c.credentialId,
      type: 'public-key' as const,
      transports: c.transports as any[]
    }))
  }

  const options = await generateAuthenticationOptions({
    rpID: rpId,
    timeout: TIMEOUT,
    allowCredentials,
    userVerification: 'preferred'
  })

  challengeRegistry.store({
    challenge: options.challenge,
    userId: userId ?? '',
    type: 'login',
    expiresAt: Date.now() + TIMEOUT
  })

  return {
    challenge: options.challenge,
    allowCredentials,
    timeout: TIMEOUT,
    userVerification: options.userVerification,
    rpId
  }
}

export async function finishAuthentication(
  event: any,
  credential: any
) {
  const origin = getOrigin(event)
  const rpId = getRPID(event)

  const clientData = JSON.parse(new TextDecoder().decode(base64urlDecode(credential.response.clientDataJSON)))
  const storedChallenge = challengeRegistry.consume(clientData.challenge)

  if (!storedChallenge || storedChallenge.type !== 'login') {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.invalidChallenge',
      message: 'Invalid or expired challenge'
    })
  }

  const credentialIdB64 = credential.id
  const storedCred = await WebAuthnCredential.findOne({ credentialId: credentialIdB64 })

  if (!storedCred) {
    throw createError({
      statusCode: 404,
      statusMessage: 'error.credentialNotFound',
      message: 'Credential not found'
    })
  }

  const publicKeyBytes = base64urlDecode(storedCred.publicKey)
  const serverCredential: ServerWebAuthnCredential = {
    id: storedCred.credentialId,
    publicKey: publicKeyBytes as any,
    counter: storedCred.counter,
    transports: storedCred.transports as any
  }

  const verification = await verifyAuthenticationResponse({
    response: credential,
    expectedChallenge: storedChallenge.challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    credential: serverCredential,
    requireUserVerification: false
  })

  if (!verification.verified) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.authenticationFailed',
      message: 'Authentication verification failed'
    })
  }

  storedCred.counter = verification.authenticationInfo.newCounter
  storedCred.lastUsedAt = Date.now()
  await storedCred.save()

  return {
    userId: storedCred.user.toString(),
    credential: {
      id: storedCred._id.toString(),
      credentialId: storedCred.credentialId,
      deviceName: storedCred.deviceName,
      createdAt: storedCred.createdAt,
      lastUsedAt: storedCred.lastUsedAt
    }
  }
}

export async function listPasskeys(userId: string): Promise<PasskeyInfo[]> {
  const creds = await WebAuthnCredential.find({ user: userId })
    .sort({ createdAt: -1 })
    .lean()

  return creds.map(c => ({
    id: c._id.toString(),
    credentialId: c.credentialId,
    deviceName: c.deviceName,
    transports: c.transports || [],
    createdAt: c.createdAt,
    lastUsedAt: c.lastUsedAt
  }))
}

export async function deletePasskey(userId: string, credentialId: string): Promise<void> {
  const result = await WebAuthnCredential.deleteOne({ user: userId, credentialId })
  if (result.deletedCount === 0) {
    throw createError({
      statusCode: 404,
      statusMessage: 'error.passkeyDeleteFailed',
      message: 'Passkey not found or could not be deleted'
    })
  }
}
