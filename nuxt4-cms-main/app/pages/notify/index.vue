<script setup lang="ts">
import { formatDistanceToNow } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'
import { useDebounceFn } from '@vueuse/core'

const { locale } = useI18n()
const dateLocale = computed(() => locale.value === 'vi' ? vi : enUS)

const {
  notify,
  isLoading,
  markAsRead,
  markAllAsRead,
  refresh,
  loadMore,
  getNotifyIcon,
  getNotifyColor,
  isUnreadOnly,
  filter,
  hasMore,
  deleteNotify
} = useNotify()

// const { currentRights } = usePermission()

const tabs = computed(() => [
  { label: $t('notification.all'), key: 'all' },
  { label: $t('notification.unread'), key: 'unread' }
])

const columns = [
  { key: 'details', label: '', class: 'flex-1', slot: 'details' }
]

const itemsSelected = ref<any[]>([])
const showConfirmModal = ref(false)
const actionType = ref<'delete'>('delete')

const handleSearch = useDebounceFn(() => {
  refresh()
}, 500)

watch(() => [filter.type, filter.priority], () => {
  refresh()
})

const onTabChange = (index: number) => {
  const item = tabs.value[index]
  if (item.key === 'unread') {
    isUnreadOnly.value = true
  } else {
    isUnreadOnly.value = false
  }
  refresh()
}

const handleMarkAllAsRead = async () => {
  await markAllAsRead()
  refresh()
}

const handleMarkAsRead = async (notify: any) => {
  if (!notify.isRead) {
    await markAsRead(notify._id)
  }
}

const handleNotifyClick = async (notify: any) => {
  await handleMarkAsRead(notify)
  if (notify.actionUrl) {
    const isExternal = notify.actionUrl.startsWith('http') || notify.actionUrl.startsWith('//')
    navigateTo(notify.actionUrl, { external: isExternal })
  }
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

// Bulk Actions
const confirmAction = (type: 'delete', items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const handleBulkAction = (type: 'delete') => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  try {
    const ids = itemsSelected.value.map(item => item._id!)
    if (actionType.value === 'delete') await deleteNotify(ids)
  } catch (e: any) {
    // Error handled in store
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    refresh()
  }
}

// Dropdown Actions
const getDropdownItems = (item: any) => {
  const items = []

  // Group 1: Mark as read
  if (!item.isRead) {
    items.push([{
      label: $t('notification.mark_as_read'),
      icon: 'i-lucide-check',
      onClick: () => handleMarkAsRead(item)
    }])
  }

  // Group 2: Actions
  const actionGroup = []
  actionGroup.push({
    label: $t('common.delete'),
    icon: 'i-lucide-trash',
    ui: { itemLeadingIcon: 'text-error' },
    onClick: () => confirmAction('delete', item)
  })

  if (actionGroup.length) items.push(actionGroup)

  return items
}

onMounted(() => {
  refresh()
})
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('notification.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('notification.description') }}
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <template v-if="itemsSelected.length">
        <UButton color="error" variant="soft" icon="i-lucide-trash"
          :label="`${$t('common.delete')} (${itemsSelected.length})`" class="hidden md:flex"
          @click="handleBulkAction('delete')">
        </UButton>
      </template>
      <UButton icon="i-lucide-refresh-cw" color="neutral" variant="ghost" :loading="isLoading" @click="refresh" />
      <UButton icon="i-lucide-check-check" color="primary" variant="soft" :label="$t('notification.mark_all_read')"
        @click="handleMarkAllAsRead" class="hidden md:flex" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.search?.length" #trailing>
        <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
          @click="filter.search = ''; handleSearch()" />
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('common.type')">
            <USelect v-model="filter.type" :items="[
              { value: null, label: $t('common.all-types') },
              { value: 'system', label: $t('notification.system') },
              { value: 'order', label: $t('notification.order') },
              { value: 'purchase_order', label: $t('notification.purchase_order') },
              { value: 'user', label: $t('notification.user') }
            ]" class="w-full" />
          </UFormField>

          <UFormField :label="$t('common.priority')">
            <USelect v-model="filter.priority" :items="[
              { value: null, label: $t('common.all') },
              { value: 'high', label: $t('notification.high') },
              { value: 'normal', label: $t('notification.normal') },
              { value: 'low', label: $t('notification.low') }
            ]" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>
  </div>

  <!-- Content -->
  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="notify" :columns="columns" :loading="isLoading" hide-header selectable
      v-model:selected="itemsSelected" :action-options="getDropdownItems" @load-more="loadMore"
      @click="handleNotifyClick" @refresh="refresh">
      <!-- Desktop Details Slot -->
      <template #details="{ item }">
        <!-- Icon -->
        <div class="shrink-0 mt-1">
          <div class="p-2 rounded-full bg-gray-100 dark:bg-gray-800"
            :class="{ 'bg-blue-100 dark:bg-blue-900/30': !item.isRead }">
            <UIcon :name="getNotifyIcon(item.type)" class="flex w-5 h-5" :class="getNotifyColor(item.priority)" />
          </div>
        </div>

        <!-- Text Content -->
        <div class="flex-1 min-w-0">
          <h4 class="text-sm font-medium text-gray-900 dark:text-white" :class="{ 'font-semibold': !item.isRead }">
            {{ item.title }}
            <span v-if="!item.isRead" class="inline-block w-2 h-2 ml-2 rounded-full bg-blue-500 align-middle"></span>
          </h4>
          <p class="text-sm text-gray-600 dark:text-gray-300 line-clamp-2">
            {{ item.message }}
          </p>
        </div>
        <div class="flex items-center justify-end gap-2 w-32">
          <div class="text-xs text-gray-500 whitespace-nowrap">
            {{ formatTime(item.createdAt) }}
          </div>
          <!-- <div class="hidden group-hover:block">
            <UTooltip :text="$t('notification.mark_as_read')">
              <UButton icon="i-lucide-check" color="neutral" variant="ghost" size="xs" :disabled="item.isRead"
                @click.stop="handleMarkAsRead(item)" />
            </UTooltip>
          </div> -->
        </div>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Desktop Actions Slot -->
      <!-- <template #actions="{ item }">
        <div class="flex items-center justify-end gap-2 w-32 group/actions">
          <div class="text-xs text-gray-500 whitespace-nowrap group-hover:hidden">
            {{ formatTime(item.createdAt) }}
          </div>
          <div class="hidden group-hover:block">
            <UButton icon="i-lucide-check" color="neutral" variant="ghost" size="xs" :disabled="item.isRead"
              title="Mark as read" @click.stop="handleMarkAsRead(item)" />
          </div>
        </div>
      </template> -->

      <!-- Mobile Content Slot -->
      <template #mobile-content="{ item }">
        <div class="flex gap-4 p-4">
          <!-- Icon -->
          <div class="shrink-0 mt-1">
            <div class="p-2 rounded-full bg-gray-100 dark:bg-gray-800"
              :class="{ 'bg-blue-100 dark:bg-blue-900/30': !item.isRead }">
              <UIcon :name="getNotifyIcon(item.type)" class="flex w-5 h-5" :class="getNotifyColor(item.priority)" />
            </div>
          </div>

          <!-- Content -->
          <div class="flex-1 min-w-0">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h4 class="text-sm font-medium text-gray-900 dark:text-white"
                  :class="{ 'font-semibold': !item.isRead }">
                  {{ item.title }}
                  <span v-if="!item.isRead"
                    class="inline-block w-2 h-2 ml-2 rounded-full bg-blue-500 align-middle"></span>
                </h4>
                <p class="text-sm text-gray-600 dark:text-gray-300 line-clamp-2">
                  {{ item.message }}
                </p>
              </div>
              <div class="absolute right-4 top-4 text-xs text-gray-500 whitespace-nowrap normal-case"
                v-if="item.createdAt">
                {{ formatTime(item.createdAt) }}
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!item.isRead" color="primary" variant="soft" square icon="i-lucide-check"
          class="h-full rounded-none" @click="() => { handleMarkAsRead(item); close() }" />
        <UButton color="error" variant="soft" square icon="i-lucide-trash" class="h-full rounded-none"
          @click="() => { confirmAction('delete', item); close() }" />
      </template>

      <template #last-item>
        <div class="pb-16 md:pb-12" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ notify.length || 0 }} {{ $t('common.records') }}</span>

      <div v-if="isLoading" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-if="!hasMore && notify.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <UButton icon="i-lucide-check-check" color="primary" variant="soft" :label="$t('notification.mark_all_read')"
        @click="handleMarkAllAsRead" class="md:hidden" />
    </div>
  </div>

  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')" color="error"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.title])"
    :loading="isLoading" @confirm="onExecuteAction" @cancel="itemsSelected = []" />
</template>
