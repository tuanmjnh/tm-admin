export { }

declare global {
  namespace Models {
    interface SystemConfig {
      _id: string
      key: string
      value: any
      type: 'string' | 'number' | 'boolean' | 'json' | 'image'
      isPublic: boolean
      inputType: 'text' | 'password' | 'textarea' | 'number' | 'switch' | 'json' | 'select' | 'select_multiple' | 'image'
      description?: string
      group?: string
      subGroup?: string
      options?: { value: string | number, label: string, description?: string }[]
      sort?: number
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }

    interface IConfigMeta {
      key: string
      label: string
      group: 'branding' | 'system' | 'localization' | 'mail' | 'security' | 'storage' | 'social' | 'provider' | 'notifications' | 'other'
      subGroup?: string
      type: 'string' | 'number' | 'boolean' | 'json' | 'image'
      inputType: 'text' | 'password' | 'textarea' | 'number' | 'switch' | 'json' | 'icon' | 'select' | 'select_multiple' | 'image'
      isPublic: boolean
      description?: string
      sort?: number
      preserve?: boolean
      options?: { value: string | number, label: string, description?: string }[]
    }
  }
}
