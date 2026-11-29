<script setup lang="ts">
import { formatDistanceToNow } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'

const { t, locale } = useI18n()
const dateLocale = computed(() => locale.value === 'vi' ? vi : enUS)
const localePath = useLocalePath()

const {
  notify,
  unreadCount,
  isLoading,
  loadMore,
  markAsRead,
  markAllAsRead,
  refresh,
  getNotifyIcon,
  getNotifyColor
} = useNotify()

const isOpen = ref(false)

const handleNotifyClick = async (item: any) => {
  if (!item.isRead) {
    await markAsRead(item._id)
  }

  if (item.actionUrl) {
    const isExternal = item.actionUrl.startsWith('http') || item.actionUrl.startsWith('//')
    navigateTo(item.actionUrl, { external: isExternal })
    isOpen.value = false
  }
}

const handleMarkAllAsRead = async () => {
  await markAllAsRead()
}

const formatTime = (timestamp: number) => {
  return formatDistanceToNow(timestamp, { addSuffix: true, locale: dateLocale.value })
}
const viewAll = () => {
  navigateTo(localePath('/notify'))
  isOpen.value = false
}

onMounted(() => {
  refresh()
})
</script>

<template>
  <div>
    <UChip :text="unreadCount" :show="unreadCount > 0" size="2xl" color="error"
      :ui="{ base: 'text-[9px] text-white font-medium w-[12px] h-[12px] p-2' }">
      <UButton icon="i-lucide-bell" color="neutral" variant="ghost" @click="isOpen = true" />
    </UChip>

    <LazyBaseResponsiveSlideover v-if="isOpen" v-model="isOpen" :title="$t('notification.title')"
      :ui="{ body: 'p-3 sm:p-3 flex flex-col h-full' }">
      <template #header-right>
        <UTooltip :text="$t('notification.mark_all_read_tooltip')">
          <UButton v-if="unreadCount > 0" icon="i-lucide-check-check" size="sm" color="primary" variant="ghost"
            @click="handleMarkAllAsRead" />
        </UTooltip>
        <UTooltip :text="$t('common.refresh')">
          <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="ghost" :loading="isLoading"
            @click="refresh" />
        </UTooltip>
      </template>

      <template #body>
        <LazyGridList :items="notify" :columns="[]" :loading="isLoading" view-mode="grid" grid-cols="grid-cols-1"
          item-key="_id" hide-header @load-more="loadMore" @refresh="refresh" @click="handleNotifyClick">
          <template #mobile-content="{ item }">
            <div class="flex items-start gap-3" :class="{ 'opacity-100': !item.isRead, 'opacity-75': item.isRead }">
              <!-- Icon -->
              <div class="shrink-0 pt-0.5">
                <div class="relative">
                  <UIcon :name="getNotifyIcon(item.type)" class="w-5 h-5 text-gray-500 transform transition-transform"
                    :class="[getNotifyColor(item.priority), !item.isRead ? 'scale-110' : '']" />
                  <span v-if="!item.isRead"
                    class="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full ring-2 ring-white dark:ring-gray-900"></span>
                </div>
              </div>

              <!-- Content -->
              <div class="flex-1 min-w-0">
                <div class="flex justify-between items-start gap-2">
                  <span class="text-sm font-medium text-gray-900 dark:text-white line-clamp-2"
                    :class="{ 'font-bold': !item.isRead }">
                    {{ item.title }}
                  </span>
                  <span class="text-xs text-gray-400 whitespace-nowrap shrink-0">{{ formatTime(item.createdAt) }}</span>
                </div>

                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                  {{ item.message }}
                </p>
              </div>
            </div>
          </template>

          <template #empty>
            <div class="p-8 text-center">
              <UIcon name="i-lucide-inbox" class="w-12 h-12 mx-auto text-gray-400" />
              <p class="mt-2 text-sm text-gray-500">{{ $t('notification.no_notifications') }}</p>
            </div>
          </template>
        </LazyGridList>
      </template>
      <template #footer>
        <UButton :label="$t('notification.view_all')" color="neutral" variant="ghost" block size="sm"
          @click="viewAll" />
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
