export { }

declare global {
  namespace Models {
    interface Content {
      _id: string
      tenantId: string
      fullPath: Record<string, string>
      // Type-specific fields
      type: 'post' | 'page' | 'item' | 'project' | 'service'
      format: 'standard' | 'gallery' | 'video' | 'audio' | 'quote' | 'link' | 'dynamic'
      // Common fields
      title: Record<string, string> | string
      slug: Record<string, string> | string
      content: Record<string, string> | string
      excerpt?: Record<string, string> | string
      featuredImage?: string
      thumbnail?: string | Common.IFileAttach | null

      // Dedicated to Page to make multi-level menu (eg: Service -> Web design)
      parent?: Models.Content | string | null
      children?: Models.Content[]
      // Page usually needs its own template (eg: 'full-width', 'landing', 'contact-form')
      template?: string

      // Format-specific fields
      gallery?: { url: string, title: LocalizedString, excerpt: LocalizedString, badge: LocalizedString, link: string, sort: number }[]
      media?: Common.IPostMediaData[]
      quote?: { text: Record<string, string> | string, author?: string }
      linkUrl?: string
      author: IAuthorSnapshot
      source?: ISource | null
      categories: (Category | string)[]
      tags?: ITag[]
      attributes?: { g: string, k: string, v: string }[]
      status: StatusType

      // SEO
      seo: Common.ISeoData

      // Stats
      views: number
      likes: number
      shares: number
      comments: number
      ratingCount: number
      ratingAverage: number

      // Display Settings
      display: {
        flags: string[] // ('featured' | 'hot' | 'new')
        priority: number
        showOnHome: boolean
      }
      sort: number
      publishedAt?: number | null
      scheduledAt?: number | null
      expiredAt?: number | null
      isDeleted?: boolean
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
      searchString?: string
    }

    interface IAuthorSnapshot {
      userId: string
      name: string
      avatar?: string
      url?: string
    }

    interface ISource {
      name: string
      url?: string
      license?: string
    }
  }
}
