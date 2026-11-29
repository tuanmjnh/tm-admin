import { bufToB64url, b64urlToBuf } from '~/utils/webauthn'

type CredentialResponseJSON = {
  clientDataJSON: string
  attestationObject: string
  transports?: string[]
}

type SerializedCredential = {
  id: string
  rawId: string
  type: 'public-key'
  response: CredentialResponseJSON
}

export const usePasskey = () => {
  const { user } = useAuth()
  const { t } = useI18n()

  const list = async (): Promise<PasskeyInfo[]> => {
    const res = await $fetch<{ success: boolean; data: PasskeyInfo[] }>('/api/auth/passkey/list')
    return res.data || []
  }

  const register = async (deviceName?: string): Promise<PasskeyInfo> => {
    if (!user.value) throw new Error('Not authenticated')

    const startRes = await $fetch<{ success: boolean; data: PasskeyRegisterStartResponse }>(
      '/api/auth/passkey/register/start',
      { method: 'POST' }
    )
    const options = startRes.data

    const publicKey: PublicKeyCredentialCreationOptions = {
      challenge: b64urlToBuf(options.challenge),
      rp: options.rp,
      user: {
        id: b64urlToBuf(options.user.id),
        name: options.user.name,
        displayName: options.user.displayName
      },
      pubKeyCredParams: options.pubKeyCredParams,
      timeout: options.timeout,
      attestation: options.attestation,
      authenticatorSelection: options.authenticatorSelection
    }

    const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
    if (!credential) throw new Error(t('profile.passkeyCreateFailed'))

    const attResponse = credential.response as AuthenticatorAttestationResponse
    const serialized: SerializedCredential = {
      id: credential.id,
      rawId: bufToB64url(credential.rawId),
      type: 'public-key',
      response: {
        clientDataJSON: bufToB64url(attResponse.clientDataJSON),
        attestationObject: bufToB64url(attResponse.attestationObject),
        transports: typeof attResponse.getTransports === 'function' ? attResponse.getTransports() : undefined
      }
    }

    const finishRes = await $fetch<{ success: boolean; data: PasskeyInfo }>(
      '/api/auth/passkey/register/finish',
      {
        method: 'POST',
        body: {
          credential: serialized,
          deviceName: deviceName || undefined
        }
      }
    )
    return finishRes.data
  }

  const remove = async (credentialId: string): Promise<void> => {
    await $fetch(`/api/auth/passkey/delete?credentialId=${encodeURIComponent(credentialId)}`, {
      method: 'DELETE'
    })
  }

  return { list, register, remove }
}
