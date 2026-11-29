import { z } from 'zod'
import * as nuxtUiLocales from '@nuxt/ui/locale'

export const useContentLocale = () => {
  const nuxtApp = useNuxtApp()
  const { t } = nuxtApp.$i18n as any
  const localePath = useLocalePath()
  const { systemConfig } = useSystemConfig()

  const contentLocaleCookie = useCookie<string>('content-locale', {
    maxAge: 31536000
  })

  // Computed: Get default content locale (first enabled locale)
  const defaultContentLocale = computed(() => {
    const enabledCodes = systemConfig.value?.content_locales || []
    const systemDefault = systemConfig.value?.content_locale

    // Ensure systemDefault is in enabledCodes
    if (systemDefault && enabledCodes.includes(systemDefault)) {
      return systemDefault
    }
    return enabledCodes[0] || 'vi'
  })

  // Initialize and validate
  const initLocale = () => {
    const enabledCodes = systemConfig.value?.content_locales || []
    const current = contentLocaleCookie.value

    // If current locale is empty or not in allowed list, reset to default
    if (!current || !enabledCodes.includes(current)) {
      setLocale(defaultContentLocale.value)
    }
  }

  const setLocale = (code?: string) => {
    const enabledCodes = systemConfig.value?.content_locales || []

    // Priority: Explicit code > Saved cookie > System default
    let targetCode = code || contentLocaleCookie.value || defaultContentLocale.value

    // Safety: ensure targetCode is in allowed list
    if (!enabledCodes.includes(targetCode)) {
      targetCode = defaultContentLocale.value
    }

    contentLocaleCookie.value = targetCode
  }

  // Watch for changes in enabled locales to auto-correct current locale
  watch(() => systemConfig.value?.content_locales, (newLocales) => {
    if (newLocales && Array.isArray(newLocales)) {
      const current = contentLocaleCookie.value
      if (current && !newLocales.includes(current)) {
        setLocale(defaultContentLocale.value)
      }
    }
  }, { deep: true })

  // Initialize on composable call
  initLocale()

  // Computed: Get full locale objects for enabled locales from @nuxt/ui/locale
  const contentLocales = computed(() => {
    const enabledCodes = systemConfig.value?.content_locales || []
    const allNuxtUiLocales = Object.values(nuxtUiLocales) as any[]

    return allNuxtUiLocales
      .filter((l: any) => enabledCodes.includes(l.code))
      .sort((a: any, b: any) => {
        // Maintain order from config
        const indexA = enabledCodes.indexOf(a.code)
        const indexB = enabledCodes.indexOf(b.code)
        return indexA - indexB
      })
      .map((l: any) => ({
        label: l.name || l.code,
        code: l.code
      }))
  })

  /**
   * Initialize localized field with empty strings for all enabled locales
   */
  const initLocalizedField = (fallback: string = ''): Record<string, string> => {
    return contentLocales.value.reduce((acc: any, l: any) => {
      acc[l.code] = fallback
      return acc
    }, {} as Record<string, string>)
  }

  /**
   * Initialize localized array field with empty arrays for all enabled locales
   */
  const initLocalizedArrayField = (fallback: any[] = []): Record<string, any[]> => {
    return contentLocales.value.reduce((acc: any, l: any) => {
      acc[l.code] = [...fallback]
      return acc
    }, {} as Record<string, any[]>)
  }

  /**
   * Get localized value from a localized object
   * Falls back to current locale, then default locale, then first available value
   */
  const getLocalizedValue = (value: string | Record<string, string> | undefined, code?: string): string => {
    if (!value) return ''
    if (typeof value === 'string') return value

    const currentCode = code || contentLocaleCookie.value
    const defaultCode = defaultContentLocale.value

    // Try current locale first, then default, then first available value
    return value[currentCode] || value[defaultCode] || Object.values(value)[0] || ''
  }

  const getSlug = (obj: any) => getLocalizedValue(obj)
  const getPath = (obj: any) => {
    if (!obj) return ''
    const fullPath = getLocalizedValue(obj.fullPath)
    if (fullPath) return fullPath
    return getLocalizedValue(obj.slug)
  }
  const getUrl = (obj: any) => {
    // Specific handling for tags
    if (obj?.type === 'tag' || obj?.type === 'keyword') {
      return `/tag/${obj.slug}`
    }
    const path = getPath(obj)
    if (!path) return '/'
    return path.startsWith('/') ? path : `/${path}`
  }

  /**
   * Get localized link path
   */
  const getLocaleLink = (value: string | Record<string, string> | undefined, code?: string): string => {
    return localePath(getLocalizedValue(value, code))
  }

  /**
   * Auto-fill empty localized fields with the first non-empty value
   */
  const autoFillLocalizedField = (obj: any) => {
    if (!obj || typeof obj !== 'object') return obj

    const newVal = { ...obj }
    const codes = contentLocales.value.map(l => l.code)

    const isEmpty = (val: any) => {
      if (!val) return true
      if (Array.isArray(val)) return val.length === 0
      if (typeof val === 'string') return val.trim().length === 0
      return false
    }

    // Find first non-empty value
    const found = codes.find(c => !isEmpty(newVal[c]))

    if (found) {
      const fillVal = newVal[found]
      codes.forEach(c => {
        if (isEmpty(newVal[c])) {
          newVal[c] = Array.isArray(fillVal) ? [...fillVal] : fillVal
        }
      })
    }

    return newVal
  }

  /**
   * Build Zod schema for localized fields
   * Automatically fills empty fields before validation
   */
  const buildLocalizedSchema = (required = true) => {
    const strictSchema = z.object(
      contentLocales.value.reduce((acc, l) => {
        let s = z.string()
        if (required) s = s.min(1, t('error.required'))
        acc[l.code] = s
        return acc
      }, {} as Record<string, any>)
    )

    return z.preprocess((val) => {
      if (typeof val === 'object' && val !== null) {
        return autoFillLocalizedField(val)
      }
      return val
    }, strictSchema)
  }

  // Computed: Get full locale objects from @nuxt/ui/locale (used by ULocaleSelect)
  const allowLocales = computed(() => {
    const enabledCodes = systemConfig.value?.content_locales || []
    const allNuxtUiLocales = Object.values(nuxtUiLocales) as any[]
    return allNuxtUiLocales.filter((l: any) => enabledCodes.includes(l.code))
  })

  // Computed: Binding helper for ULocaleSelect or other language selectors
  const currentLocale = computed({
    get: () => contentLocaleCookie.value,
    set: (val: any) => {
      const code = (val && typeof val === 'object') ? (val.code || val.value) : val
      if (code) {
        setLocale(code)
      }
    }
  })

  return {
    contentLocale: contentLocaleCookie,
    contentLocales,
    allowLocales,
    currentLocale,
    defaultContentLocale,
    getLocalizedValue,
    getLocaleLink,
    setLocale,
    getSlug,
    getPath,
    getUrl,
    initLocalizedField,
    initLocalizedArrayField,
    autoFillLocalizedField,
    buildLocalizedSchema
  }
}
