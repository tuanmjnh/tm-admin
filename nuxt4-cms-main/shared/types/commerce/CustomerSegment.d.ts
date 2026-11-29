declare namespace Models {
  export interface CustomerSegment {
    _id: string
    title: string
    code: string
    description?: string

    defaultDiscountPercent: number
    freeShipping: boolean

    thumbnail?: any // string or cloud file
    gallery?: any[] // array of string or cloud file

    autoJoinCriteria?: { minSpent: number, minOrders: number }
    sort?: number
    isDeleted?: boolean
    history?: Common.IChangeData[] | null
    createdAt?: number
    updatedAt?: number
    deletedAt?: number
  }
}
