export { }

declare global {
  namespace Models {
    interface SystemRoute {
      _id: string
      path: string
      name: string
      label?: string
      icon?: string
      permissions?: string[]
      sort: number
      isVisible: boolean
      parent?: SystemRoute | string
      children?: SystemRoute[]
      history?: Common.IChangeData[] | null
      isDeleted: boolean
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}
