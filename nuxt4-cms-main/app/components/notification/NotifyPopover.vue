<script setup lang="ts">
import { formatDistanceToNow } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'
import { useInfiniteScroll } from '@vueuse/core'

const { t, locale } = useI18n()
const dateLocale = computed(() => locale.value === 'vi' ? vi : enUS)

const localePath = useLocalePath()

const {
  notify,
  unreadCount,
  isLoading,
  hasMore,
  loadMore,
  markAsRead,
  markAllAsRead,
  refresh,
  getNotifyIcon,
  getNotifyColor
} = useNotify()

const containerRef = ref<HTMLElement | null>(null)

useInfiniteScroll(containerRef, () => {
  if (hasMore.value && !isLoading.value) {
    loadMore()
  }
}, { distance: 10 })

const handleNotifyClick = async (notify: any) => {
  // Mark as read
  if (!notify.isRead) {
    await markAsRead(notify._id)
  }

  // Navigate to action URL if exists
  if (notify.actionUrl) {
    navigateTo(notify.actionUrl)
  }
}

const handleMarkAllAsRead = async () => {
  await markAllAsRead()
}

const formatTime = (timestamp: number) => {
  return formatDistanceToNow(timestamp, { addSuffix: true, locale: dateLocale.value })
}

const getIconColor = (priority: string) => {
  const colors: Record<string, string> = {
    low: 'text-gray-500',
    normal: 'text-blue-500',
    high: 'text-red-500'
  }
  return colors[priority] || 'text-blue-500'
}
</script>

<template>
  <UPopover :popper="{ placement: 'bottom-end' }">
    <UChip :text="unreadCount" :show="unreadCount > 0" size="2xl" color="error"
      :ui="{ base: 'text-[9px] text-white font-medium w-[12px] h-[12px]' }">
      <UButton icon="i-lucide-bell" color="neutral" variant="ghost" />
    </UChip>

    <template #content>
      <div class="w-96 max-h-[600px] flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-bell" class="w-5 h-5" />
            <h3 class="font-semibold text-lg">{{ $t('notification.title') }}</h3>
            <UBadge v-if="unreadCount > 0" :label="unreadCount.toString()" color="error" size="sm"
              :ui="{ base: 'text-white' }" />
          </div>

          <div class="flex items-center gap-2">
            <UTooltip :text="$t('notification.mark_all_read_tooltip')">
              <UButton v-if="unreadCount > 0" icon="i-lucide-check-check" size="sm" color="primary" variant="ghost"
                @click="handleMarkAllAsRead" />
            </UTooltip>
            <UTooltip :text="$t('common.refresh')">
              <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="ghost" :loading="isLoading"
                @click="refresh" />
            </UTooltip>
          </div>
        </div>

        <!-- Notify List -->
        <div ref="containerRef" class="flex-1 overflow-y-auto">
          <div v-if="isLoading && notify.length === 0" class="p-8 text-center">
            <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin mx-auto text-gray-400" />
            <p class="mt-2 text-sm text-gray-500">{{ $t('common.loading') }}</p>
          </div>

          <div v-else-if="notify.length === 0" class="p-8 text-center">
            <UIcon name="i-lucide-inbox" class="w-12 h-12 mx-auto text-gray-400" />
            <p class="mt-2 text-sm text-gray-500">{{ $t('notification.no_notifications') }}</p>
          </div>

          <div v-else>
            <div v-for="n in notify" :key="n._id"
              class="border-b border-gray-200 dark:border-gray-800 last:border-b-0 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors cursor-pointer"
              :class="{ 'bg-blue-50 dark:bg-blue-950': !n.isRead }" @click="handleNotifyClick(n)">
              <div class="p-4">
                <div class="flex items-start gap-3">
                  <div class="shrink-0">
                    <UIcon :name="getNotifyIcon(n.type)" class="w-5 h-5" :class="getNotifyColor(n.priority)" />
                  </div>

                  <div class="flex-1 min-w-0">
                    <div class="flex items-start justify-between gap-2">
                      <h4 class="font-medium text-sm" :class="{ 'font-semibold': !n.isRead }">
                        {{ n.title }}
                      </h4>
                      <UBadge v-if="!n.isRead" color="info" size="xs" variant="solid">
                        {{ $t('common.new') }}
                      </UBadge>
                    </div>

                    <p class="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                      {{ n.message }}
                    </p>

                    <div class="flex items-center gap-2 mt-2">
                      <UIcon name="i-lucide-clock" class="w-3 h-3 text-gray-400" />
                      <span class="text-xs text-gray-500">
                        {{ formatTime(n.createdAt) }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Loading Spinner -->
            <div v-if="isLoading" class="p-4 text-center border-t border-gray-200 dark:border-gray-800">
              <UIcon name="i-lucide-loader-2" class="w-5 h-5 animate-spin mx-auto text-gray-400" />
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-3 border-t border-gray-200 dark:border-gray-800">
          <UButton :label="$t('notification.view_all')" color="neutral" variant="ghost" block size="sm"
            @click="navigateTo(localePath('/notify'))" />
        </div>
      </div>
    </template>
  </UPopover>
</template>
