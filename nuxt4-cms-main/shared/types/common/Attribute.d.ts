export { }

declare global {
  namespace Models {
    interface Attribute {
      _id?: string
      title: string
      code: string
      slug?: string
      type: string // 'content' | 'item'
      values: string[]
      sort?: number
      history?: Common.IChangeData[] | null
      isDeleted?: boolean
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
    interface AttributeValue {
      k: string
      v: string
      g?: string
    }
  }
}
