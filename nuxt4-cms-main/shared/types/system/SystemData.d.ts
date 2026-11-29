export { }
declare global {
  namespace Models {
    export interface SystemData {
      _id: string
      title: LocalizedString
      code: string
      type: string
      group?: string
      description?: LocalizedString
      meta?: any // For custom fields like icon, color, etc.
      image?: string | Common.IFileAttach | null
      sort: number
      isDeleted?: boolean
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}
