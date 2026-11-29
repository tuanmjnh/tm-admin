declare namespace Models {
  export interface ItemCategory {
    _id: string
    tenantId: string
    fullPath: LocalizedString
    title: LocalizedString
    slug: LocalizedString
    pid?: string | Models.ItemCategory
    ancestors?: Array<{ _id: string, title: LocalizedString, slug: LocalizedString }>

    banner?: string | Common.IFileAttach | null
    thumbnail?: string | Common.IFileAttach | null
    gallery?: { url: string, title: LocalizedString, excerpt: LocalizedString, badge: LocalizedString, link: string, sort: number }[]

    displayOrder: number

    attributes?: string[] | Models.Attribute[]
    tags?: Models.ITag[]

    description?: LocalizedString

    // SEO
    seo: Common.ISeoData
    sort: number
    isDeleted?: boolean
    history?: Common.IChangeData[] | null
    createdAt?: number
    updatedAt?: number
    deletedAt?: number
    searchString?: string
  }
}
