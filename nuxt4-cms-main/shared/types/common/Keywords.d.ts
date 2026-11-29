export { }

declare global {
  namespace Models {
    interface ITag {
      title: string
      slug: string
    }

    interface Keywords {
      _id?: string
      title: string
      slug: string
      type: 'tag' | 'keyword' | 'hashtag'
      scope: 'item' | 'content' | 'share'
      description?: string
      color?: string
      count?: number
      history?: Common.IChangeData[] | null
      isDeleted?: boolean
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}
