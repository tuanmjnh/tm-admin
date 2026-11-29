export { }

declare global {
  namespace Models {
    interface Warehouse {
      _id: string
      title: string
      code: string
      address?: string
      avatar?: string | Common.IAttachment | null
      phone?: string
      description?: string
      status: 'active' | 'inactive'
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
