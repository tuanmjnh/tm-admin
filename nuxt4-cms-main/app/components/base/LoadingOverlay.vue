<script setup lang="ts">
const { isLoading } = useLoading()
const appConfig = useAppConfig()
</script>

<template>
  <Transition enter-active-class="transition duration-300 ease-out" enter-from-class="opacity-0"
    enter-to-class="opacity-100" leave-active-class="transition duration-500 ease-in" leave-from-class="opacity-100"
    leave-to-class="opacity-0">
    <div v-if="isLoading"
      class="fixed inset-0 z-9999 flex flex-col items-center justify-center bg-white/10 dark:bg-linear-to-b dark:from-gray-900/40 dark:to-gray-950/60 backdrop-blur-xl">
      <div class="relative flex flex-col items-center p-8 rounded-3xl">
        <!-- Logo with Pulse and Ring -->
        <div class="relative mb-8 group">
          <div class="absolute inset-0 bg-primary-500/20 blur-xl rounded-full animate-pulse"></div>
          <div
            class="relative p-1 rounded-2xl bg-linear-to-tr from-gray-100 to-gray-50 dark:from-gray-800 dark:to-gray-900 shadow-2xl">
            <img src="/pwa-192x192.png" alt="Logo" class="w-20 h-20 rounded-xl" />
          </div>
        </div>

        <!-- Spinner & Text -->
        <div class="flex flex-col items-center gap-3">
          <UIcon name="i-lucide-loader-2" class="w-8 h-8 text-primary-500 animate-spin" />

          <div class="flex flex-col items-center">
            <h2 class="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
              {{ appConfig.system?.site_name || 'Nuxt4 CMS' }}
            </h2>
            <p class="text-xs text-gray-500 dark:text-gray-400 font-medium animate-pulse">
              {{ $t('common.loading') }}...
            </p>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
