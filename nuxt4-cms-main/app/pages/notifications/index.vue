<script setup lang="ts">
import { formatDistanceToNow } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'
import { useDebounceFn } from '@vueuse/core'

const { t, locale } = useI18n()
const dateLocale = computed(() => locale.value === 'vi' ? vi : enUS)
const {
  notifications,
  loading,
  pagination,
  canLoadMore,
  fetchNotifications,
  fetchNotificationDetails,
  broadcastNotification,
  deleteNotification,
  detailItems,
  canLoadMoreDetails
} = useAdminNotification()
const { getNotifyIcon } = useNotify()
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])
const showConfirmModal = ref(false)
const formComponent = ref()
// Modal State
const isFormOpen = ref(false)
const formRef = ref()
const isDetailsOpen = ref(false)
const activeTaskId = ref<string | null>(null)
// State
const filter = reactive({
  q: '',
  type: null,
  priority: null,
  sort: { createdAt: -1 } as Record<string, 1 | -1>
})

const openDetails = async (item: any) => {
  isDetailsOpen.value = true
  activeTaskId.value = item.correlationId || item._id
  await fetchNotificationDetails(activeTaskId.value!, {}, true)
}

const onLoadMoreDetails = async () => {
  if (activeTaskId.value) {
    await fetchNotificationDetails(activeTaskId.value!)
  }
}

// Fetch Data
const refresh = async () => {
  await fetchNotifications(filter, true)
}

const onLoadMore = async () => {
  if (canLoadMore.value && !loading.list) await fetchNotifications(filter)
}

// Filters
const handleFilterChange = () => {
  refresh()
}

const handleSearch = useDebounceFn((search: string) => {
  if (search !== undefined) filter.q = search
  refresh()
}, 500)

// onMounted
onMounted(async () => {
  await refresh()
})

// Remove watch
// watch(() => [filter.type, filter.priority], refresh)

// Search is handled by debounce

// Columns
const columns = computed(() => [
  {
    key: 'title',
    label: t('notification.title'),
    sortable: true,
    class: 'min-w-[300px] w-full',
    sort: filter.sort?.title
  }
])

const detailColumns = computed(() => [
  {
    key: 'recipientId',
    label: t('notification.recipients'),
    class: 'w-full'
  }
])

// Actions
const openBroadcast = () => {
  isFormOpen.value = true
}

const onSubmitBroadcast = async (data: any) => {
  const success = await broadcastNotification(data)
  if (success) {
    isFormOpen.value = false
    // refresh()
  }
}

const openDelete = () => {
  if (itemsSelected.value.length === 0) return
  showConfirmModal.value = true
}

const onConfirmDelete = async () => {
  const ids = itemsSelected.value.map(i => i._id)
  await deleteNotification(ids)
  itemsSelected.value = []
  showConfirmModal.value = false
  refresh()
}

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = filter.sort?.[col.key] || filter.sort?.createdAt
  // Simplified sort toggling
  filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  // Should map 'title' to actual DB field if different? 'title' is fine.
  refresh()
}

// Helper formats
const formatDate = (date: string | number) => {
  if (!date) return ''
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: dateLocale.value })
}

const getPriorityColor = (p: string) => {
  switch (p) {
    case 'high': return 'error'
    case 'normal': return 'info'
    case 'low': return 'neutral'
    default: return 'neutral'
  }
}

const getTypeColor = (t: string) => {
  switch (t) {
    case 'order': return 'success'
    case 'system': return 'primary'
    case 'security': return 'warning'
    default: return 'neutral'
  }
}

// Dropdown util
const getDropdownItems = (item: any) => [
  [
    {
      label: t('common.details'),
      icon: 'i-lucide-eye',
      onClick: () => openDetails(item)
    }
  ],
  [
    {
      label: t('common.delete'),
      icon: 'i-lucide-trash',
      class: 'text-red-500',
      onClick: () => {
        itemsSelected.value = [item]
        openDelete()
      }
    }
  ]
]

const handleUpdateItems = (items: any[]) => {
  // Client side reordering not persisted for notifications usually
}
</script>

<template>
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('notification.title_admin') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('notification.description_admin') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip :text="itemsSelected.length" color="error" size="2xl" :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.delete')"
            :ui="{ label: 'hidden md:block' }" @click="openDelete" />
        </UChip>
      </template>
      <UButton icon="i-lucide-send" variant="soft" color="primary" :label="$t('notification.broadcast')"
        class="hidden md:flex" @click="openBroadcast" />
    </div>
  </div>

  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="handleSearch('')" />
        </UTooltip>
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
              { value: 'user', label: $t('notification.user') }
            ]" class="w-full" @change="handleFilterChange" />
          </UFormField>

          <UFormField :label="$t('common.priority')">
            <USelect v-model="filter.priority" :items="[
              { value: null, label: $t('common.all') },
              { value: 'high', label: $t('notification.high') },
              { value: 'normal', label: $t('notification.normal') },
              { value: 'low', label: $t('notification.low') }
            ]" class="w-full" @change="handleFilterChange" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <!-- Grid List -->
  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="notifications" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-notifications-list-view-mode" selectable hideHeader
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @update:items="handleUpdateItems" @click="openDetails">
      <template #title="{ item }">
        <div class="flex items-center gap-3 w-full">
          <div class="flex p-2 rounded bg-gray-100 dark:bg-gray-800 shrink-0">
            <UIcon :name="getNotifyIcon(item.type)" class="w-5 h-5 text-gray-500" />
          </div>
          <div class="flex-1 min-w-0 flex flex-col gap-1">
            <div class="flex justify-between items-start">
              <span class="font-medium text-gray-900 dark:text-white line-clamp-1">{{ item.title }}</span>
              <span class="text-xs text-gray-400 whitespace-nowrap ml-2">{{ formatDate(item.createdAt) }}</span>
            </div>

            <div class="flex items-center gap-2 flex-wrap text-xs">
              <UBadge size="xs" :color="getTypeColor(item.type)" variant="subtle">
                {{ $t(`notification.${item.type}`) }}
              </UBadge>
              <UBadge size="xs" :color="getPriorityColor(item.priority)" variant="outline">
                {{ $t(`notification.${item.priority}`) }}
              </UBadge>

              <span class="text-gray-300 dark:text-gray-700">|</span>

              <div class="text-gray-500 flex gap-1 items-center" :title="$t('notification.read_count')">
                <UIcon name="i-lucide-users" class="w-3 h-3" />
                {{ item.stats?.totalSent || 0 }}
              </div>
              <div class="text-gray-500 flex gap-1 items-center" :title="$t('notification.read_count')">
                <UIcon name="i-lucide-check-check" class="w-3 h-3 text-green-500" />
                {{ item.stats?.totalRead || 0 }}
              </div>
            </div>

            <div class="text-sm text-gray-500 line-clamp-2 mt-1">{{ item.message }}</div>
          </div>
        </div>
      </template>

      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Molecular Mobile View -->
      <template #mobile-content="{ item }">
        <div class="flex gap-3 py-2">
          <div class="p-2 rounded bg-gray-100 dark:bg-gray-800 h-fit shrink-0">
            <UIcon :name="getNotifyIcon(item.type)" class="w-5 h-5 text-gray-500" />
          </div>
          <div class="flex-1 min-w-0 flex flex-col gap-1">
            <div class="flex justify-between items-start">
              <div class="text-sm font-medium text-gray-900 dark:text-white line-clamp-2">{{ item.title }}</div>
              <span class="text-xs text-gray-400 whitespace-nowrap ml-2">{{ formatDate(item.createdAt) }}</span>
            </div>
            <div class="flex justify-between items-center text-sm">
              <!-- Left: Type Badge -->
              <UBadge size="xs" :color="getTypeColor(item.type)" variant="subtle">
                {{ $t(`notification.${item.type}`) }}
              </UBadge>

              <!-- Right: Stats -->
              <div class="flex items-center gap-3 text-xs text-gray-500">
                <div class="flex items-center gap-1">
                  <UIcon name="i-lucide-users" class="w-3 h-3" />
                  <span>{{ item.stats?.totalSent || 0 }}</span>
                </div>
                <div class="flex items-center gap-1">
                  <UIcon name="i-lucide-check-check" class="w-3 h-3 text-green-500" />
                  <span>{{ item.stats?.totalRead || 0 }} / {{ item.stats?.totalSent || 0 }}</span>
                </div>
                <div v-if="item.priority === 'high'" class="flex items-center gap-1 text-red-500">
                  <UIcon name="i-lucide-alert-circle" class="w-3 h-3" />
                  <!-- <UBadge size="xs" :color="getPriorityColor(item.priority)" variant="outline">
                    {{ $t(`notification.${item.priority}`) }}
                  </UBadge> -->
                </div>
              </div>
            </div>
            <!-- Message -->
            <div class="text-sm text-gray-500 line-clamp-2 mb-1 truncate">{{ item.message }}</div>
          </div>
        </div>
      </template>
      <template #last-item>
        <div class="pb-16 md:pb-12" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ notifications.length || 0 }} {{ $t('common.records') }}</span>

      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-if="!canLoadMore && notifications.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <UButton icon="i-lucide-send" variant="soft" color="primary" :label="$t('notification.broadcast')"
        @click="openBroadcast" class="md:hidden" />
    </div>
  </div>
  <!-- Create/Broadcast Modal -->
  <LazyBaseResponsiveModal v-model="isFormOpen" :title="$t('notification.broadcast_title')" :loading="loading.action">
    <template #body>
      <LazyNotificationFormBase ref="formComponent" :loading="loading.action" @submit="onSubmitBroadcast" />
    </template>
    <template #footer>
      <UButton color="primary" variant="soft" :label="$t('notification.broadcast')" :loading="loading.action"
        @click="formComponent?.submit()" />
    </template>
  </LazyBaseResponsiveModal>

  <!-- Details Modal -->
  <LazyBaseResponsiveSlideover v-model="isDetailsOpen" :title="$t('notification.details')"
    :description="$t('notification.details_users')" size="lg">
    <template #body>
      <div v-if="loading.details && detailItems.length === 0" class="p-4 flex justify-center">
        <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary-500" />
      </div>
      <div v-else-if="!loading.details && detailItems.length === 0" class="p-4 text-center text-gray-500">
        {{ $t('common.no_data') }}
      </div>
      <div v-else class="flex flex-col h-full min-h-0">
        <LazyGridList :items="detailItems" :columns="detailColumns" :loading="loading.list"
          :can-load-more="canLoadMoreDetails" hide-header gridCols="grid-cols-1" @load-more="onLoadMoreDetails">
          <!-- Item slot matching col key 'recipientId' -->
          <template #recipientId="{ item: notif }">
            <div class="flex items-center gap-3 w-full py-1">
              <UAvatar size="sm" :src="getImage(notif.recipientId?.profile?.avatar)"
                :alt="notif.recipientId?.profile?.fullName || notif.recipientId?.username" />
              <div class="flex-1 min-w-0">
                <div class="font-medium text-sm text-gray-900 dark:text-white truncate">
                  {{ notif.recipientId?.profile?.fullName || notif.recipientId?.username ||
                    $t('common.unknown') }}
                </div>
                <div class="text-xs text-gray-500 truncate">{{ notif.recipientId?.email }}</div>
              </div>
              <div class="flex flex-col items-end gap-1 shrink-0">
                <UBadge v-if="notif.isRead" color="success" variant="subtle" size="xs">{{ $t('common.read') }}</UBadge>
                <UBadge v-else color="neutral" variant="subtle" size="xs">{{ $t('common.unread') }}</UBadge>
                <span v-if="notif.isRead" class="text-[10px] text-gray-400 whitespace-nowrap">{{
                  formatDate(notif.updatedAt) }}</span>
              </div>
            </div>
          </template>

          <template #mobile-content="{ item: notif }">
            <div class="flex items-center gap-3 w-full py-1">
              <UAvatar size="sm" :src="getImage(notif.recipientId?.profile?.avatar)"
                :alt="notif.recipientId?.profile?.fullName || notif.recipientId?.username" />
              <div class="flex-1 min-w-0">
                <div class="font-medium text-sm text-gray-900 dark:text-white">
                  {{ notif.recipientId?.profile?.fullName || notif.recipientId?.username ||
                    $t('common.unknown') }}
                </div>
                <div class="text-xs text-gray-500 truncate">{{ notif.recipientId?.email }}</div>
              </div>
              <div class="flex flex-col items-end gap-1 shrink-0">
                <UBadge v-if="notif.isRead" color="success" variant="subtle" size="xs">{{ $t('common.read') }}</UBadge>
                <UBadge v-else color="neutral" variant="subtle" size="xs">{{ $t('common.unread') }}</UBadge>
                <span v-if="notif.isRead" class="text-[10px] text-gray-400 whitespace-nowrap">{{
                  formatDate(notif.updatedAt) }}</span>
              </div>
            </div>
          </template>
          <template #last-item>
            <div class="pb-8 md:pb-6" />
          </template>
        </LazyGridList>
      </div>
    </template>

    <template #footer>
      <div v-if="detailItems.length > 0" class="flex items-center justify-between w-full">
        <div class="flex items-center gap-2">
          <div v-if="loading.details" class="flex items-center">
            <UIcon name="i-lucide-loader-2" class="animate-spin text-primary w-4 h-4" />
            <span class="ml-2 text-xs text-gray-500">{{ $t('common.loading') }}</span>
          </div>
        </div>
        <div class="text-sm text-gray-500 font-medium">
          {{ $t('common.total') }}: {{ detailItems.length }} {{ $t('common.records') }}
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Delete Confirmation -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc')" :cancel-label="$t('common.cancel')"
    :confirm-label="$t('confirm.delete_action')" color="error" @confirm="onConfirmDelete"
    @cancel="itemsSelected = []" />
</template>
