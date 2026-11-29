export { }

declare global {
  namespace Models {
    interface Supplier {
      _id: string
      code?: string
      title: string
      phone?: string
      email?: string
      address?: string
      avatar?: string | Common.IAttachment | null
      description?: string
      rating?: number // 1-5
      status: 'active' | 'inactive'
      itemsSupplied?: (string | Item)[] // Reference to Item
      sort?: number
      history?: Common.IChangeData[] | null
      isDeleted: boolean
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
      users?: Models.User[]
    }
  }
}
