export { }

declare global {
  namespace Models {
    interface WebAuthnCredential {
      _id: string
      user: string | Models.User
      credentialId: string
      publicKey: string
      counter: number
      transports: string[]
      deviceName?: string
      aaguid?: string | null
      createdAt: number
      lastUsedAt?: number | null
    }
  }

  interface PasskeyInfo {
    id: string
    credentialId: string
    deviceName?: string
    transports: string[]
    createdAt: number
    lastUsedAt?: number | null
  }

  interface PasskeyRegisterStartResponse {
    challenge: string
    user: {
      id: string
      name: string
      displayName: string
    }
    rp: {
      id: string
      name: string
    }
    pubKeyCredParams: Array<{ type: 'public-key', alg: number }>
    timeout: number
    attestation?: AttestationConveyancePreference
    authenticatorSelection?: AuthenticatorSelectionCriteria
  }

  interface PasskeyLoginStartResponse {
    challenge: string
    allowCredentials: Array<{
      id: string
      type: 'public-key'
      transports?: AuthenticatorTransport[]
    }>
    timeout: number
    userVerification?: UserVerificationRequirement
    rpId?: string
  }

  interface TotpChallengeResponse {
    totpRequired: true
    pendingTotpToken: string
    user: {
      id: string
      email: string
      username: string
      name: string
    }
  }
}
