export { }

declare global {
  namespace Models {
    interface Option {
      _id?: string
      title: string
      code: string
      ui_type: 'text' | 'color' | 'image' | 'dropdown' | 'radio' | 'checkbox'
      values: ItemOptionValue[]
      isDeleted: boolean
      history?: Common.IChangeData[]
      createdAt?: number
      updatedAt?: number
      deletedAt?: number | null
    }
  }
}
