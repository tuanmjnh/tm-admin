<script setup lang="ts">
/**
 * Component: PushSettings
 * Allows users to enable/disable push notifications on their current device
 */
const {
  isSupported,
  isSubscribed,
  permission,
  isLoading,
  error,
  registerDevice,
  unregisterDevice,
  showTestNotification
} = useWebPush()

const deviceType = computed(() => {
  if (import.meta.client) {
    const ua = navigator.userAgent
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) return 'tablet'
    if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) return 'mobile'
    return 'desktop'
  }
  return 'desktop'
})

const togglePush = async () => {
  if (isSubscribed.value) {
    await unregisterDevice()
  } else {
    await registerDevice(deviceType.value)
  }
}

const statusColor: any = computed(() => {
  if (!isSupported.value) return 'error'
  if (isSubscribed.value) return 'success'
  if (permission.value === 'denied') return 'error'
  return 'neutral'
})

const statusText = computed(() => {
  if (!isSupported.value) return 'common.not_supported'
  if (isSubscribed.value) return 'notification.subscribed'
  if (permission.value === 'denied') return 'notification.permission_denied'
  return 'notification.not_subscribed'
})

const statusIcon = computed(() => {
  if (!isSupported.value) return 'i-lucide-octagon-x'
  if (isSubscribed.value) return 'i-lucide-check-circle'
  if (permission.value === 'denied') return 'i-lucide-ban'
  return 'i-lucide-bell-off'
})
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-center justify-between mb-1">
        <div class="flex items-center gap-3">
          <div class="p-2 rounded-lg bg-primary/10 text-primary">
            <UIcon name="i-lucide-bell-ring" class="flex w-5 h-5" />
          </div>
          <div class="flex items-center ">
            <h3 class="text-base font-semibold">{{ $t('notification.push_settings_title') }}</h3>
          </div>
        </div>
        <UBadge :color="statusColor" variant="soft" size="xs">
          {{ $t(statusText) }}
        </UBadge>
      </div>
      <p class="text-xs text-gray-500">{{ $t('notification.push_settings_desc') }}</p>
    </template>

    <div class="space-y-6">
      <!-- Error Alert -->
      <UAlert v-if="error" color="error" variant="soft" icon="i-lucide-alert-circle" :title="$t('common.error')"
        :description="error" class="mb-4" />

      <div class="flex items-start justify-between gap-4">
        <div class="flex-1">
          <h4 class="text-sm font-medium text-gray-900 dark:text-white">
            {{ $t('notification.enable_push_label') }}
          </h4>
          <p class="text-xs text-gray-500 mt-1">
            {{ $t('notification.enable_push_hint') }}
          </p>
        </div>
        <USwitch :model-value="isSubscribed" :loading="isLoading" :disabled="!isSupported"
          @update:model-value="togglePush" />
      </div>

      <USeparator />

      <div class="space-y-3">
        <h4 class="text-sm font-medium">{{ $t('notification.device_info') }}</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="p-3 rounded-lg border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50">
            <div class="text-[10px] uppercase text-gray-500 font-bold mb-1">{{ $t('notification.device_type') }}</div>
            <div class="flex items-center gap-2">
              <UIcon :name="deviceType === 'mobile' ? 'i-lucide-smartphone' : 'i-lucide-monitor'"
                class="w-4 h-4 text-primary" />
              <span class="text-sm capitalize">{{ deviceType }}</span>
            </div>
          </div>
          <div class="p-3 rounded-lg border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50">
            <div class="text-[10px] uppercase text-gray-500 font-bold mb-1">{{ $t('notification.status') }}</div>
            <div class="flex items-center gap-2"
              :class="statusColor === 'success' ? 'text-green-600 dark:text-green-400' : (statusColor === 'error' ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-400')">
              <UIcon :name="statusIcon" class="w-4 h-4" />
              <span class="text-sm font-medium">{{ $t(statusText) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- <div v-if="isSubscribed" class="flex justify-end pt-2">
        <UButton variant="ghost" color="neutral" size="xs" icon="i-lucide-send" @click="showTestNotification">
          {{ $t('notification.send_test') }}
        </UButton>
      </div> -->
    </div>

    <template v-if="!isSupported" #footer>
      <p class="text-xs text-red-500 text-center">
        {{ $t('notification.browser_not_supported') }}
      </p>
    </template>
  </UCard>
</template>
