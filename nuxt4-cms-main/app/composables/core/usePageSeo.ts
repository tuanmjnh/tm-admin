export const usePageSeo = () => {
  const { siteName, siteFavicon, systemConfig } = useSystemConfig()
  const { locale, t, te } = useI18n()
  const route = useRoute()

  // Computed properties for SEO
  const faviconHref = computed(() => getFaviconHref(siteFavicon.value))

  /**
   * Main setup function to initialize global SEO settings
   * Called once in app.vue
   */
  const setupGlobalSeo = () => {
    const baseTitle = computed(() => siteName.value || 'Nuxt4 CMS')

    useHead({
      title: () => getRouteTitle(),
      // Title template for the whole app: "Page Name | Site Name" or just "Site Name"
      titleTemplate: (titleChunk?: string) => {
        return titleChunk && titleChunk !== baseTitle.value
          ? `${titleChunk} | ${baseTitle.value}`
          : baseTitle.value
      },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ],
      link: [
        { rel: 'icon', href: faviconHref }
      ],
      htmlAttrs: {
        lang: locale.value
      }
    })

    useSeoMeta({
      // Default Fallback Title (Dynamic based on route)
      title: () => getRouteTitle() || baseTitle.value,
      ogTitle: () => getRouteTitle() || baseTitle.value,
      ogSiteName: () => baseTitle.value,
      twitterTitle: () => getRouteTitle() || baseTitle.value,

      // Robots
      robots: 'noindex, nofollow' // Default for CMS/Admin dashboard
    })
  }

  /**
   * Breadcrumbs and Route Utilities (Merged from useRouteUtils)
   */
  const getBreadcrumbs = (path: string) => {
    const pathSegments = path.split('/').filter(segment => segment !== '')
    const items = [{ label: t('common.home'), to: '/' }]

    let currentPath = ''
    for (const segment of pathSegments) {
      currentPath += `/${segment}`

      // Check if segment is a MongoDB ID (24 hex characters)
      if (/^[a-f\d]{24}$/i.test(segment)) {
        items.push({ label: t('common.edit'), to: currentPath })
        continue
      }

      const routeKey = `route.${segment}`
      if (te(routeKey)) {
        items.push({ label: t(routeKey), to: currentPath })
      } else {
        items.push({ label: segment.charAt(0).toUpperCase() + segment.slice(1), to: currentPath })
      }
    }
    return items
  }

  const getRouteTitle = () => {
    // Normalize path by removing trailing slash (except for root)
    const normalizedPath = route.path.length > 1 ? route.path.replace(/\/$/, '') : route.path
    if (normalizedPath === '/' || normalizedPath === '') return t('common.home')

    const breadcrumbs = getBreadcrumbs(route.path)
    if (breadcrumbs.length > 0) {
      const lastItem = breadcrumbs[breadcrumbs.length - 1]
      return lastItem?.label || ''
    }
    return ''
  }

  return {
    faviconHref,
    setupGlobalSeo,
    getBreadcrumbs,
    getRouteTitle
  }
}
