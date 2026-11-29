export { }
declare global {
  namespace Models {
    export interface GoogleTokens {
      access_token: string
      refresh_token?: string
      expires_in: number
      expiry_date?: number
      token_type: string
      scope: string
      id_token?: string
    }

    export interface Connect {
      _id?: string
      key: string // Identifer (e.g. 'google')
      provider: string // Provider code (e.g. 'google', 'cloudinary')
      code?: string
      title: string
      clientID?: string
      credentials?: GoogleTokens | any
      authUri?: string
      redirectUris?: string[]
      profile?: {
        id?: string
        email?: string
        name?: string
        picture?: string
        [key: string]: any
      }
      config?: {
        connected: boolean
        connectedAt: number
        email?: string
        [key: string]: any
      }
      sort?: number
      isConnected?: boolean
      isActive?: boolean
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
