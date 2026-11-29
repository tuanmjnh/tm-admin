export { }

declare global {

  namespace Common {
    export interface IFileAttach extends Cloudinary.IFileAttach { }

    export interface ISocialLink {
      platform: string
      url: string
      icon?: string
      color?: string
      sort?: number
      showInFloat?: boolean
    }

    export interface ISeoData {
      title?: Record<string, string> | string
      description?: Record<string, string> | string
      keywords?: Record<string, string[]> | string[]
      image?: string | Common.IFileAttach | null
      ogType?: string
      robots?: string
    }

    export interface IAuditUser {
      _id: string
      username?: string
      email?: string
      avatar?: string | Common.IFileAttach | null
      fullName?: string
    }

    export interface IChangeData {
      at: number
      by: string | IAuditUser
      ip: string | null
      action: string
      changes?: any
    }

    export interface IPostMediaData {
      _id?: string
      type: 'video' | 'audio' | 'iframe' | 'embed'
      url: string // Youtube/Vimeo link, MP4/MP3 file, or Iframe/Embed code
      duration?: number // Duration (seconds)
      thumbnail?: string // Thumbnail image
      title?: string // Media title
      excerpt?: string // Media short description
    }

    export interface IBankAccount {
      bankName?: string
      number?: string
      owner?: string
      qrCode?: string | Common.IFileAttach | null
      isActive?: boolean
      isDefault?: boolean
      sort?: number
    }

    export interface IProfile {
      fullName?: string
      phone?: string
      avatar?: string | Common.IFileAttach | null
      gender?: 'male' | 'female' | 'other'
      birthday?: number
      address?: string
      bio?: string
      city?: string
      country?: string
      social?: ISocialLink[]
      bankAccounts?: IBankAccount[]
    }

    export interface IAddress {
      _id?: string | null
      title: string
      recipientName: string
      phone: string
      street: string
      ward?: string
      // district?: string
      city: string
      country: string
      isDefault: boolean
      sort?: number
    }
  }
}
