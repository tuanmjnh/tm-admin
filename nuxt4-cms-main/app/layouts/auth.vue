<script setup lang="ts">
const appConfig = useAppConfig()
const localePath = useLocalePath()
const { isThemeCustomizerOpen, isSettingsOpen } = useDashboard()

const { systemConfig } = useSystemConfig()
const siteName = computed(() => systemConfig.value?.site_name || appConfig.system.site_name || 'Nuxt4 CMS')
const siteIcon = computed(() => systemConfig.value?.site_icon || appConfig.system.site_icon || 'i-lucide-layout-dashboard')

const icon = computed(() => siteIcon.value)
</script>

<template>
  <UDashboardGroup>
    <UDashboardPanel :ui="{ body: 'flex flex-col h-full overflow-y-auto' }">
      <template #header>
        <UDashboardNavbar>
          <template #left>
            <div class="size-5 flex items-center justify-center shrink-0">
              <MediaVisual v-if="icon" :src="icon" size="w-full h-full" inner-class="text-primary-500" />
              <UIcon v-else name="i-lucide-layout-dashboard" class="w-full h-full text-primary-500" />
            </div>
            <ULink as="button" :to="'/'">{{ siteName }}</ULink>
          </template>
          <template #right>
            <UButton icon="i-lucide-palette" color="neutral" variant="ghost" @click="isThemeCustomizerOpen = true" />
            <UButton icon="i-lucide-settings" color="neutral" variant="ghost" @click="isSettingsOpen = true" />
            <LazyDashboardThemeCustomizer />
            <LazyDashboardSettingsSlideover />
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <slot />
      </template>
      <template #footer>
        <footer
          class="py-4 text-center text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800">
          <p class="mt-1">{{ systemConfig?.site_description || appConfig.system.site_description }}</p>
          <div class="mt-2 flex justify-center gap-4 text-xs">
            <NuxtLink :to="localePath('/chinh-sach-bao-mat')"
              class="hover:text-primary transition-colors underline decoration-dotted underline-offset-4">
              {{ $t('common.privacy_policy') || 'Privacy Policy' }}
            </NuxtLink>
            <NuxtLink :to="localePath('/dieu-khoan')"
              class="hover:text-primary transition-colors underline decoration-dotted underline-offset-4">
              {{ $t('common.terms_of_service') || 'Terms ' }}
            </NuxtLink>
          </div>
          <p v-if="appConfig.system.keywords" class="mt-2 text-[10px] text-gray-400">
            {{ appConfig.system.keywords }}
          </p>
        </footer>
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
