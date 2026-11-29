export { }

declare global {
  namespace Models {
    interface Menu {
      _id: string
      title: LocalizedString
      slug: LocalizedString
      position: string | null
      isActive: boolean
      sort: number
      // items?: MenuItem[] // Virtual populated
      settings?: {
        autoAddPages: boolean
        showTitle: boolean
        defaultVisible: boolean
        permissionType: 'public' | 'guest' | 'auth' | 'auth_roles'
        defaultRoles: any[]
      }
      itemsCount?: number
      history?: Common.IChangeData[] | null
      isDeleted: boolean
      deletedAt?: number
      createdAt?: number
      updatedAt?: number
    }

    type MenuPermissionType = 'public' | 'guest' | 'auth' | 'auth_roles'

    interface MenuItem {
      _id: string
      menu: any
      pid?: any
      title: LocalizedString
      type: string // 'url' | 'post' | 'category' | 'tag' | 'page' | 'item'
      url?: LocalizedString
      refId?: string | null
      tags?: string[] | any[]
      target: string // '_self' | '_blank' | '_parent' | '_top'
      icon?: string
      cssClass?: string
      sort: number
      isVisible: boolean
      permission: {
        type: MenuPermissionType,
        roles: (Models.Role | string)[]
      },
      createdAt?: number
      updatedAt?: number
    }
  }
}
