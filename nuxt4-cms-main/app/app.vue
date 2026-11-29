<script setup lang="ts">
const appConfig = useAppConfig()
const { setLocale } = useContentLocale()
const { fetchNotify } = useNotify()
const { stopLoading } = useLoading()

// Initialize Configuration
const { fetchPublicConfig } = useSystemConfig()
const { fetchEssentials } = useSystemData()
useWebPush()

// Fetch essential data as soon as possible (blocks rendering until ready)
await Promise.all([
  fetchPublicConfig(),
  fetchEssentials()
])

// Set locale
setLocale()

// Manage SEO globally
const { setupGlobalSeo } = usePageSeo()
setupGlobalSeo()

onMounted(() => {
  fetchNotify()
  // Smooth transition
  setTimeout(() => {
    stopLoading()
  }, 200)
})
</script>

<template>
  <UApp :toaster="appConfig.toaster">
    <NuxtLoadingIndicator color="#primary" />
    <ClientOnly>
      <VitePwaManifest />
      <!-- <CommonLoadingOverlay /> -->
    </ClientOnly>

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>

    <!-- <ClientOnly>
      <AppSearch v-model="isSearchOpen" />
    </ClientOnly> -->
  </UApp>
</template>
