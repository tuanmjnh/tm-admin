<script setup lang="ts">
const route = useRoute()
const appConfig = useAppConfig()
const { formatDate } = useDateTime()
const localePath = useLocalePath()
const { t, locale } = useI18n()
const { systemConfig } = useSystemConfig()

const siteName = computed(() => systemConfig.value?.site_name || appConfig.system.site_name || 'Nuxt4 CMS')
const siteIcon = computed(() => systemConfig.value?.site_icon || appConfig.system.site_icon || 'i-lucide-layout-dashboard')

// Fetch Customer Menu
const { data: menuData } = await useAsyncData<any>('menu-customer', () =>
  $api('/api/v1/public/menus/sidebar-customer')
)

// Map menu items to navigation format
const items = computed(() => {
  if (!menuData.value?.data?.items) return []

  return menuData.value.data.items.map((item: any) => {
    // Extract localized title and url
    // Assumes LocalizedString structure { en: '...', vi: '...' }
    // We can use a helper or simple fallback
    const label = item.title?.[locale.value] || item.title?.['en'] || item.title
    const url = item.url?.[locale.value] || item.url?.['en'] || item.url
    return {
      label,
      icon: item.icon || 'i-lucide-circle',
      to: url ? localePath(url) : undefined,
      active: route.path === url // Simple active check
      // children: ... if hierarchy supported
    }
  })
})

const open = ref(false)

// Breadcrumbs
const { getBreadcrumbs } = usePageSeo()
const breadcrumbItems = computed(() => getBreadcrumbs(route.path))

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
        <LazyDashboardMobileIconMenu v-if="open" v-model:open="open" :items="items" class="flex-1 min-h-0" />
        <UNavigationMenu v-else :collapsed="collapsed" :items="items" orientation="vertical" />
      </template>

      <template #footer="{ collapsed }">
        <div class="text-xs text-gray-500 dark:text-gray-400 flex flex-col justify-center items-center w-full">
          <p>{{ $t('common.version') }}: <span class="font-bold">{{ appConfig.system.site_version }}</span></p>
          <p>&copy; {{ formatDate(new Date(), 'yyyy') }} {{ appConfig.system.copyright }}</p>
        </div>
      </template>
    </UDashboardSidebar>

    <UDashboardSearch :groups="groups" :color-mode="false" :placeholder="$t('common.search_description')" />

    <UDashboardPanel :ui="{ root: 'px-3', body: 'gap-3 p-0 sm:p-0' }">
      <template #header>
        <UDashboardNavbar :title="siteName" :ui="{ root: 'p-0 sm:p-0' }">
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

      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
