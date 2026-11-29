<script setup lang="ts">
const route = useRoute()
const router = useRouter()
// const { startLoading, stopLoading } = useLoading()
// const { isNotificationsSlideoverOpen } = useDashboard()
const appConfig = useAppConfig()
const { formatDate } = useDateTime()
const localePath = useLocalePath()
// const isPageLoading = ref(false)

// Start loading when accessing admin layout
// startLoading()
// router.beforeEach((to, from, next) => {
//   if (to.path !== from.path) isPageLoading.value = true
//   next()
// })

// router.afterEach(() => {
//   setTimeout(() => {
//     isPageLoading.value = false
//   }, 200)
// })
onMounted(async () => {
  const { hasPermission } = usePermission()
  const { user } = useAuth()

  const promises: Promise<any>[] = []

  // Centralized keywords fetch (if has permission)
  if (hasPermission('POST:/api/v1/admin/keywords/list')) {
    promises.push(useAdminKeyword().fetchKeywords())
  }

  // Centralized system data types fetch (if has permission)
  if (hasPermission('POST:/api/v1/admin/system/data/list')) {
    promises.push(useSystemData().fetchTypes())
  }

  // Centralized roles fetch (if has permission)
  if (hasPermission('POST:/api/v1/admin/system/roles/list')) {
    promises.push(useAdminRole().fetchOptions())
  }

  // Navigation fetch - Only for system users in admin layout
  if (user.value && user.value.type !== 'customer' && user.value.type !== 'supplier') {
    promises.push(useNavMenu().fetchNavigation())
  }

  await Promise.all(promises)
})

const safePath = (path: string | undefined): string | undefined => {
  if (!path) return undefined
  if (path.startsWith('http')) return path
  const resolved = router.resolve(path)
  return resolved.matched.length > 0 ? localePath(path) : undefined
}

const isActiveRoute = (routePath: string) => {
  const activePath = safePath(routePath)
  if (!activePath) return false
  if (routePath === '/') return route.path === activePath
  return route.path === activePath || route.path.startsWith(activePath + '/')
}

const { navItems } = useNavMenu()
const { getLocalizedValue } = useContentLocale()
const { systemConfig } = useSystemConfig()

const siteName = computed(() => systemConfig.value?.site_name || appConfig.system.site_name || 'Nuxt4 CMS')
const siteIcon = computed(() => systemConfig.value?.site_icon || appConfig.system.site_icon || 'i-lucide-layout-dashboard')

// Map routes to NavigationMenu items
const mapItemToNav = (item: any): any => {
  const isSystem = item._source === 'system' || (!!item.path && !item.url) // Fallback for children of system routes

  // Recursively map children, propagating the source type
  const children = item.children?.map((child: any) => mapItemToNav({ ...child, _source: isSystem ? 'system' : 'menu' })).filter(Boolean)
  const label = isSystem ? $t(`route.${item.label?.toLowerCase()}`, item.label) : getLocalizedValue(item.title)
  const icon = item.icon || 'i-lucide-circle'

  // If item handles children (is a folder) and has visible children, return it
  if (children && children.length > 0) {
    return {
      label,
      icon,
      children: children,
      defaultOpen: isSystem ? isActiveRoute(item.path) : false
    }
  }

  // Handle Logic
  if (isSystem) {
    // If item has no visible children, check if it's a valid page (leaf)
    // We resolve the route to see if it matches a component
    const resolved = router.resolve(item.path)

    // Check if the resolved route is valid (not 404) and strictly matches (or implies index)
    // Simple check: if matched has more than 1 record (layout + page), or if it's the root admin page
    // const hasPage = resolved.matched.length > 0 && resolved.matched.some((m) => {
    //   return m.path === item.path || (item.path === '/' && m.path === '/')
    // })

    const isLeaf = resolved.matched.length > 0 && resolved.matched[resolved.matched.length - 1]?.components?.default

    if (isLeaf) {
      return {
        label,
        icon,
        to: safePath(item.path),
        active: isActiveRoute(item.path),
        defaultOpen: isActiveRoute(item.path)
      }
    }
    return null
  } else {
    // Menu Item Logic
    const url = getLocalizedValue(item.url)
    if (!url) return null

    return {
      label,
      icon,
      to: url.startsWith('http') ? url : safePath(url),
      target: item.target,
      active: isActiveRoute(url), // approximate check
      defaultOpen: isActiveRoute(url)
    }
  }
}

const items = computed(() => navItems.value.map(mapItemToNav).filter(Boolean))
// Breadcrumbs
const { getBreadcrumbs } = usePageSeo()
const breadcrumbItems = computed(() => getBreadcrumbs(route.path))

const open = ref(false)
const groups = computed(() => [{
  id: 'links',
  label: $t('common.navigation'),
  items: items.value.flatMap((item: any) => {
    const result: any[] = []
    const flatten = (node: any) => {
      if (node.to) result.push({ ...node, onSelect: () => { open.value = false } })
      if (node.children) node.children.forEach(flatten)
    }
    flatten(item)
    return result
  })
}])
</script>

<template>
  <UDashboardGroup>
    <UDashboardSidebar v-model:open="open" collapsible resizable class="bg-gray-50/50 dark:bg-gray-950/50">
      <template #header="{ collapsed }">
        <LazyDashboardTeamsMenu :collapsed="collapsed" :title="siteName" :icon="siteIcon" />
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton :collapsed="collapsed" :label="$t('common.search')" />
        <LazyDashboardMobileIconMenu v-if="open" :items="items" v-model:open="open" class="flex-1 min-h-0" />
        <UNavigationMenu v-else :collapsed="collapsed" :items="items" orientation="vertical" />
      </template>

      <template #footer="{ collapsed }">
        <div class="text-[10px] text-gray-500 dark:text-gray-400 flex flex-col justify-center items-center w-full gap-2"
          :class="{ 'opacity-0': collapsed }">
          <div class="flex flex-wrap justify-center gap-2">
            <NuxtLink :to="localePath('/chinh-sach-bao-mat')"
              class="hover:text-primary transition-colors underline decoration-dotted underline-offset-4">
              {{ $t('common.privacy_policy') || 'Privacy' }}
            </NuxtLink>
            <NuxtLink :to="localePath('/dieu-khoan')"
              class="hover:text-primary transition-colors underline decoration-dotted underline-offset-4">
              {{ $t('common.terms_of_service') || 'Terms' }}
            </NuxtLink>
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            <div>
              {{ $t('common.version') }}:
              <span class="font-bold">{{ appConfig.system.site_version }}</span>
            </div>
            <div>
              &copy; {{ formatDate(new Date(), 'yyyy') }} {{ appConfig.system.copyright }}
            </div>
          </div>
        </div>
      </template>
    </UDashboardSidebar>

    <UDashboardSearch :groups="groups" :color-mode="false" :placeholder="$t('common.search_description')" />

    <UDashboardPanel :ui="{ root: 'px-3', body: 'gap-3 p-0 sm:p-0' }">
      <template #header>
        <!-- <div class="hidden md:block">
          Sidebar cho PC
        </div>

        <div class="block md:hidden">
          Menu Hamburger cho Mobile
        </div> -->
        <!-- <ClientOnly>
          {{ deviceType }}
        </ClientOnly> -->
        <UDashboardNavbar :title="siteName" :ui="{ root: 'p-0 sm:p-0' }">
          <!-- <template #leading>
            <UDashboardSidebarCollapse />
          </template> -->
          <template #left>
            <UDashboardSidebarCollapse />
            <UBreadcrumb :items="breadcrumbItems" class="hidden md:block" />
            <LazyDashboardTeamsMenu :title="siteName" :icon="siteIcon" class="flex md:hidden" />
          </template>
          <template #right>
            <LazyDashboardThemeCustomizer />
            <LazyDashboardSettingsSlideover />
            <LazyNotificationNotifySlideover />
            <LazyDashboardUserMenu />
          </template>
        </UDashboardNavbar>
      </template>
      <!-- <template #body>
        <div v-if="isPageLoading" class="h-full flex items-center justify-center min-h-[200px]">
          <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary-500" />
        </div>
        <div v-else>
          <slot />
        </div>
      </template> -->
      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
