export { }
declare global {
  namespace Models {
    export interface Company {
      _id: string
      name: LocalizedString
      shortName?: LocalizedString
      slogan?: LocalizedString
      badge?: LocalizedString
      desc?: LocalizedString
      address?: {
        address: LocalizedString
        isDefault: boolean
        sort: number
      }[]
      phone?: string
      fax?: string
      email?: string
      website?: string
      hotline?: string
      taxCode?: string
      logo?: string | Common.IFileAttach | null
      favicon?: string | Common.IFileAttach | null
      banner?: string | Common.IFileAttach | null
      gallery?: {
        url: string
        title: LocalizedString
        subtitle: LocalizedString
        badge: LocalizedString
        link: string
        sort: number
      }[]
      mapEmbed?: string
      social?: Common.ISocialLink[]
      openingHours?: LocalizedString
      bankAccounts?: {
        bankName: string,
        number: string,
        owner: string,
        qrCode?: string | Common.IFileAttach | null
      }[]
      seo?: Common.ISeoData
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
