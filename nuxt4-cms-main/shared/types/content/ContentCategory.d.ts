declare namespace Models {
  export interface ContentCategory {
    _id: string
    tenantId: string
    fullPath: LocalizedString
    title: LocalizedString
    slug: LocalizedString
    description?: LocalizedString
    pid?: string | Models.ContentCategory | null
    ancestors?: Array<{ _id: string, title: LocalizedString, slug: LocalizedString }>
    type: string // 'news', 'tutorial', 'case-study', 'event', 'promotion', 'review', etc.
    image?: string | Common.IFileAttach | null
    banner?: string | Common.IFileAttach | null
    thumbnail?: string | Common.IFileAttach | null
    gallery?: { url: string, title: LocalizedString, excerpt: LocalizedString, badge: LocalizedString, link: string, sort: number }[]
    attributes?: string[] | Models.Attribute[]
    tags?: Models.ITag[]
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
