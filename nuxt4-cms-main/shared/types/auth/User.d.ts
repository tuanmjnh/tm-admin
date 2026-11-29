export { }

declare global {
  namespace Models {

    // Standard Web Push Subscription Structure
    interface PushSubscription {
      endpoint?: string
      keys?: {
        p256dh: string
        auth: string
      }
      fcmToken?: string
      deviceType: string, // 'mobile', 'desktop' to customize content
      createdAt: number
    }

    interface User {
      _id: string
      email: string
      username: string

      // User Type & Customer Link
      type: string
      isRoot?: boolean
      warehouseId?: string | Warehouse | null
      supplierId?: string | Supplier | null

      // Authorization
      roleId: string | Role | null

      // Profile
      profile?: Common.IProfile
      // Authentication & Security
      salt?: string
      lastLoginAt?: number
      lastLoginIp?: string
      lastChangePassAt?: number

      // Status
      isActive: boolean
      isDeleted: boolean
      deletedAt?: number
      totpEnabled?: boolean

      // FCM Tokens
      pushSubscriptions?: PushSubscription[]

      // History & Audit
      history?: Common.IChangeData[] | null

      // Timestamps
      createdAt?: number
      updatedAt?: number
    }
  }
}
