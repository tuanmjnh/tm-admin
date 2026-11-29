export const useWebsite = () => {
  const appConfig = useAppConfig()
  const { locale, defaultLocale } = useI18n()

  const getBaseUrl = () => {
    const url = appConfig.system?.website_url || ''
    return url.replace(/\/$/, '')
  }

  const websiteUrl = (slug?: string) => {
    const base = getBaseUrl()
    const path = slug ? (slug.startsWith('/') ? slug : `/${slug}`) : ''
    return `${base}${path}`
  }

  const localeWebsiteUrl = (slug?: string) => {
    const base = getBaseUrl()
    const path = slug ? (slug.startsWith('/') ? slug : `/${slug}`) : '/'

    // If strategy is no_prefix (as in nuxt.config.ts), default locale has no prefix
    // We manually construct the path to avoid "No match found" warnings from localePath()
    // since the CMS app doesn't have the website's routes.
    const isDefault = locale.value === defaultLocale
    const prefix = isDefault ? '' : `/${locale.value}`

    return `${base}${prefix}${path}`
  }

  return {
    websiteUrl,
    localeWebsiteUrl
  }
}
