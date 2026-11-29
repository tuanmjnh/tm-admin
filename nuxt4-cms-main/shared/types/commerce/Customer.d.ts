export { }

declare global {
  namespace Models {
    interface CustomerMetrics {
      totalOrders: number
      totalSpent: number
      lastOrderAt?: number
    }

    interface Customer extends Common.IProfile {
      _id: string
      code?: string
      userId: string | User
      email?: string
      username?: string

      // eCommerce / CRM
      customerSegment?: string | CustomerSegment | null
      loyaltyPoints?: number
      metrics?: CustomerMetrics
      addresses?: Address[]
      note?: string

      // Status
      isActive: boolean
      isDeleted: boolean
      deletedAt?: number
      hasUser?: boolean

      // Support for List view (User with customerId)
      profile?: Common.IProfile
      customerId?: any

      // History
      history?: Common.IChangeData[] | null

      // Timestamps
      createdAt?: number
      updatedAt?: number
    }
  }
}
