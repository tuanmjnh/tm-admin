/// <reference path="./common/ui.d.ts" />
/// <reference path="./common/common.d.ts" />
/// <reference path="./common/cloudinary.d.ts" />

/// <reference path="./auth/User.d.ts" />
/// <reference path="./auth/UserSession.d.ts" />
/// <reference path="./auth/Role.d.ts" />
/// <reference path="./auth/WebAuthn.d.ts" />

/// <reference path="./system/SystemConfig.d.ts" />
/// <reference path="./system/SystemData.d.ts" />
/// <reference path="./system/SystemRoute.d.ts" />
/// <reference path="./system/Notification.d.ts" />
/// <reference path="./system/Connect.d.ts" />
/// <reference path="./system/Company.d.ts" />
/// <reference path="./system/Menu.d.ts" />
/// <reference path="./system/Media.d.ts" />
/// <reference path="./system/History.d.ts" />

/// <reference path="./products/Item.d.ts" />
/// <reference path="./products/ItemCategory.d.ts" />
/// <reference path="./common/Attribute.d.ts" />
/// <reference path="./inventory/Supplier.d.ts" />
/// <reference path="./common/Keywords.d.ts" />

/// <reference path="./content/Content.d.ts" />
/// <reference path="./content/ContentCategory.d.ts" />

/// <reference path="./commerce/Order.d.ts" />
/// <reference path="./commerce/Cart.d.ts" />
/// <reference path="./finance/Payment.d.ts" />
/// <reference path="./finance/PaymentTransaction.d.ts" />
/// <reference path="./commerce/CustomerSegment.d.ts" />
/// <reference path="./commerce/Customer.d.ts" />

/// <reference path="./inventory/Inventory.d.ts" />
/// <reference path="./inventory/InventoryTransaction.d.ts" />
/// <reference path="./inventory/Warehouse.d.ts" />
/// <reference path="./inventory/PurchaseOrder.d.ts" />

declare global {
  // Replace the fixed interface
  export type LocalizedString = Record<string, string>
  export type UrlMode = 'flat' | 'prefix' | 'category'
  export type PeriodType = 'daily' | 'weekly' | 'monthly'

  export interface RangeType {
    start: Date
    end: Date
  }

  export type MediaType = 'image' | 'video' | 'document' | 'other'

  export type StatusType = 'draft' | 'published' | 'scheduled' | 'archived'
  export type ItemStatusType = 'available' | 'sold' | 'defective'
  export interface IApiResponse<T = any> {
    data: T
    success: boolean
    message?: string
    stats?: {
      upserted: number
      modified: number
      failed?: number
      total?: number
    }
    nextCursor?: string | number | Date | null
    hasMore?: boolean
    total?: number
    pagination?: {
      total: number
      limit: number
      offset?: number
      page?: number
      pages?: number
      nextCursor?: string | number | null
    }
  }

  export interface IResponse<T> {
    success: boolean
    data: T
    message?: string
  }

  export interface IPagination {
    page: number
    limit: number
    total: number
    totalPages: number
  }

  export interface IListResponse<T> {
    success: boolean
    data: {
      items: T[]
      pagination: IPagination
    }
    message?: string
  }

  // Auth related types
  export interface IAuthTokens {
    accessToken: string
    refreshToken: string
  }

  export interface IAuthResponse {
    success: boolean
    data: {
      user: Models.User // Use Models.User to utilize namespace
      accessToken: string
      refreshToken: string
    }
    message?: string
  }

  export interface IUserResponse {
    success: boolean
    data: Models.User | { user: Models.User }
    message?: string
  }

  export interface BreadcrumbItem {
    label: string
    to?: string
  }
}

export type { LocalizedString, UrlMode, PeriodType }
