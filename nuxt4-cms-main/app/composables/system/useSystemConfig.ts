import { createSystemConfigSchema } from '~~/shared/schemas/systemConfig'

export const useSystemConfig = () => {
  const nuxtApp = useNuxtApp()
  const appConfig = useAppConfig()
  let toast: any
  try {
    if (getCurrentInstance()) toast = useToast()
  } catch (e) { }
  const { t } = nuxtApp.$i18n as any
  const schema = createSystemConfigSchema(t)

  const fetchPublicConfig = async () => {
    try {
      const data = await $api<Record<string, any>>('/api/v1/public/system/config')
      if (data) appConfig.system = { ...appConfig.system, ...data } // Deep merge config
    } catch (error: any) {
      if (toast) toast.add({
        title: t('error.title'),
        description: t(error.statusMessage, 'Failed to fetch system config'),
        color: 'error'
      })
    }
  }

  const fetchSystemConfig = (params?: any) => {
    try {
      // return useAPI('/api/v1/admin/system/config/list', {
      //   method: 'POST',
      //   body: { ...params, ...{ limit: 0 } }
      // })
      // @ts-ignore
      return useAPI<{ data: Models.SystemConfig[], success: boolean }>('/api/v1/admin/system/config')
    } catch (error: any) {
      if (toast) toast.add({
        title: t('error.title'),
        description: t(error.statusMessage, 'Failed to fetch system config'),
        color: 'error'
      })
    }
  }

  const fetchDefaultConfig = async () => {
    try {
      const { data } = await $api<{ data: Record<string, any>, success: boolean }>('/api/v1/admin/system/config/defaults')
      return data
    } catch (error: any) {
      if (toast) toast.add({
        title: t('error.title'),
        description: t(error.statusMessage, 'Failed to fetch default config'),
        color: 'error'
      })
      return null
    }
  }

  const updateSystemConfig = async (items: any | any[]) => {
    try {
      const payload = Array.isArray(items) ? items : [items]

      const formattedPayload = payload.map(item => ({
        key: item.key,
        value: item.inputType === 'number' ? Number(item.value) : item.value,
        group: item.group,
        subGroup: item.subGroup,
        type: item.type,
        isPublic: item.isPublic,
        description: item.description,
        sort: item.sort
      }))

      await $api('/api/v1/admin/system/config', {
        method: 'POST',
        body: formattedPayload
      })

      if (toast) toast.add({ title: t('success.update'), color: 'success' })

      // Update app config locally for public items
      for (const item of payload) {
        if (item.isPublic) {
          appConfig.system = { ...appConfig.system, [item.key]: item.value }
        }
      }
      return true
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: t(error.statusMessage, 'Failed to update system config'), color: 'error' })
      return false
    }
  }

  const isModuleEnabled = (module: string) => {
    if (!appConfig.system.enabled_modules) return true
    return appConfig.system.enabled_modules.includes(module)
  }

  const systemConfig = computed(() => appConfig.system)
  const siteName = computed(() => appConfig.system.site_name)
  const siteIcon = computed(() => appConfig.system.site_icon)
  const siteFavicon = computed(() => appConfig.system.site_favicon)
  const imageStorageMode = computed(() => appConfig.system.image_storage_mode || 'string' as 'string' | 'object')
  const syncAttributesMode = computed(() => appConfig.system.sync_attributes_mode || 'local')
  const syncKeywordsMode = computed(() => appConfig.system.sync_keywords_mode || 'local')
  const enabledModules = computed(() => appConfig.system.enabled_modules || [])

  const showFinance = computed(() => isModuleEnabled('finance'))
  const showCommerce = computed(() => isModuleEnabled('products') || isModuleEnabled('cart'))
  const showContent = computed(() => isModuleEnabled('posts') || isModuleEnabled('pages'))
  const showProducts = computed(() => isModuleEnabled('products'))

  return {
    fetchPublicConfig,
    updateSystemConfig,
    fetchSystemConfig,
    fetchDefaultConfig,
    isModuleEnabled,
    schema,
    systemConfig,
    siteName,
    siteIcon,
    siteFavicon,
    imageStorageMode,
    syncAttributesMode,
    syncKeywordsMode,
    enabledModules,
    showFinance,
    showCommerce,
    showContent,
    showProducts
  }
}
