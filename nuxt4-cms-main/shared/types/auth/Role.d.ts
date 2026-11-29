export { }

declare global {
  namespace Models {
    interface Role {
      _id: string
      code: string
      title: string
      description?: string
      color?: string
      icon?: string
      allowedRoutes?: string[] | Models.SystemRoute[]
      types?: string[]
      isDefault: boolean
      history?: Common.IChangeData[] | null
      sort?: number
      isDeleted?: boolean
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}
