<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const { currentRights } = usePermission()
const { formatDate } = useDateTime()
const localePath = useLocalePath()
const {
  customers,
  canLoadMore,
  loading,
  fetchCustomers,
  toggleTrashCustomer,
  deleteCustomer
} = useAdminCustomer()
const { fetchSegments, segments } = useAdminCustomerSegment()
const segmentsOptions = computed(() => {
  return (segments.value || []).map(s => ({
    label: s.title,
    value: s._id
  }))
})

// State
const filter = reactive({
  search: '',
  isDeleted: false,
  customerSegment: []
})
const sorting = ref([{ id: 'createdAt', desc: true }])
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])
const showConfirmModal = ref(false)
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

// Details Slideover
const showDetails = ref(false)
const selectedItemForDetails = ref<any>(null)

const openDetails = (item: any) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

// Quick Edit
const isQuickEditOpen = ref(false)
const selectedIdForQuickEdit = ref<string | null>(null)
const selectedItemForQuickEdit = ref<any | null>(null)
const quickEditFormRef = ref()

const openQuickEdit = (item: any) => {
  selectedIdForQuickEdit.value = item._id as string
  selectedItemForQuickEdit.value = item
  isQuickEditOpen.value = true
}

// Debounce search input
const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  initData()
}, 500)

// Data Fetching
const fetchParams = computed(() => ({
  q: filter.search,
  isDeleted: filter.isDeleted,
  customerSegment: filter.customerSegment?.length ? filter.customerSegment : undefined,
  sort: sorting.value?.[0] ? { [sorting.value[0].id]: sorting.value[0].desc ? -1 : 1 } : undefined
}))

const initData = () => {
  fetchCustomers(fetchParams.value, true)
  itemsSelected.value = []
}

// Load More
const onLoadMore = () => {
  if (canLoadMore.value && !loading.value.list) {
    fetchCustomers(fetchParams.value, false)
  }
}

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = sorting.value.find(s => s.id === col.key)
  if (currentSort) {
    sorting.value = [{ id: col.key, desc: !currentSort.desc }]
  } else {
    sorting.value = [{ id: col.key, desc: true }]
  }
  initData()
}

watch([sorting, () => filter.isDeleted], () => {
  initData()
}, { deep: true })

onMounted(async () => {
  await fetchSegments({ limit: 100 })
  initData()
})

// Actions
const confirmAction = (type: 'trash' | 'restore' | 'delete', items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const handleBulkAction = (type: 'trash' | 'restore' | 'delete') => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return

  const ids = itemsSelected.value.map(i => i._id)
  let success = false
  if (actionType.value === 'trash') success = await toggleTrashCustomer(ids, true)
  else if (actionType.value === 'restore') success = await toggleTrashCustomer(ids, false)
  else if (actionType.value === 'delete') success = await deleteCustomer(ids)

  if (success) {
    itemsSelected.value = []
    initData()
  }

  showConfirmModal.value = false
}

const openHistory = (row: any) => {
  historyId.value = row._id
  showHistory.value = true
}

const showOrders = ref(false)
const ordersCustomerId = ref<string | null>(null)

const openOrders = (row: any) => {
  ordersCustomerId.value = row._id
  showOrders.value = true
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

const handleItemEdit = (item: any) => {
  navigateTo(localePath(`/commerce/customers/${item._id}/edit`))
}

const { setDuplicateData } = useDuplicateData()

const { getDropdownItems: getBaseDropdownItems } = useResourceActions({
  onDetails: (item) => openDetails(item),
  onQuickEdit: (item) => openQuickEdit(item),
  onEdit: (item) => handleItemEdit(item),
  onCopy: (item) => {
    setDuplicateData(item)
    navigateTo(localePath('/commerce/customers/create'))
  },
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

const getDropdownItems = (item: any) => {
  const items = getBaseDropdownItems(item)
  if (!filter.isDeleted) {
    const orderAction: any = {
      label: $t('customers.recent_orders'),
      icon: 'i-lucide-shopping-bag',
      ui: { itemLeadingIcon: 'text-primary' },
      onClick: () => openOrders(item)
    }
    if (items.length > 0) {
      if (Array.isArray(items[0])) (items[0] as any[]).push(orderAction)
    } else {
      items.push([orderAction])
    }
  }
  return items
}

const columns = computed(() => {
  return [
    {
      key: 'code',
      label: $t('common.code'),
      sortable: true,
      class: 'w-32 font-mono'
    },
    {
      key: 'profile',
      label: $t('common.name'),
      sortable: true,
      class: 'min-w-[200px]'
    },
    {
      key: 'email',
      label: $t('users.email'),
      sortable: true,
      class: 'min-w-[200px]'
    },
    {
      key: 'gender',
      label: $t('users.gender'),
      sortable: true,
      class: 'w-30'
    },
    {
      key: 'segment',
      label: $t('customers.segment'),
      sortable: false,
      class: 'w-30'
    },
    {
      key: 'loyaltyPoints',
      label: $t('customers.loyalty_points'),
      sortable: true,
      class: 'w-35 text-right'
    },
    {
      key: 'status',
      label: $t('common.status'),
      sortable: false,
      class: 'w-30'
    },
    {
      key: 'createdAt',
      label: $t('common.created_at'),
      sortable: true,
      class: 'w-22 hidden lg:block'
    }
  ]
})

const detailsActions = computed(() => {
  if (!selectedItemForDetails.value) return []
  return [
    [
      {
        label: $t('common.view_details'),
        icon: 'i-lucide-external-link',
        to: localePath(`/commerce/customers/${selectedItemForDetails.value?._id}`),
        target: '_blank'
      },
      {
        label: $t('customers.recent_orders'),
        icon: 'i-lucide-shopping-bag',
        onClick: () => openOrders(selectedItemForDetails.value)
      }
    ],
    [
      {
        label: $t('common.quick_edit'),
        icon: 'i-lucide-rocket',
        onClick: () => {
          openQuickEdit(selectedItemForDetails.value)
          showDetails.value = false
        }
      },
      {
        label: $t('common.edit'),
        icon: 'i-lucide-pencil',
        onClick: () => {
          handleItemEdit(selectedItemForDetails.value)
          showDetails.value = false
        }
      }
    ]
  ]
})
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('customers.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('customers.desc') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="`${$t('common.move_trash')}`"
            @click="handleBulkAction('trash')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="`${$t('common.restore')}`"
            @click="handleBulkAction('restore')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="`${$t('common.delete')}`"
            @click="handleBulkAction('delete')" />
        </UChip>
      </template>
      <UButton v-if="currentRights.create && !filter.isDeleted" :to="localePath('/commerce/customers/create')"
        icon="i-lucide-plus" variant="soft" :disabled="loading.list" :label="`${$t('common.create')}`">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.search?.length" #trailing>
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
          <UFormField :label="$t('customers.segment')">
            <USelectMenu v-model="filter.customerSegment" multiple :items="segmentsOptions"
              :placeholder="$t('customers.segment')" class="w-full" value-key="value" label-key="label"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" @change="initData">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.inactive') || 'Inactive', value: true }
            ]" class="w-full" @update:modelValue="initData" />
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

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="customers" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-customers-list-view-mode" selectable
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @click="openDetails">
      <!-- Custom Slots -->
      <template #code="{ item }">
        <span class="text-sm font-mono text-gray-600 dark:text-gray-400">
          {{ item.code || '-' }}
        </span>
      </template>

      <template #profile="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="md"
            class="ring-1 ring-gray-100 dark:ring-gray-800"
            @click.stop="openPreviewModal(item.userId?.profile?.avatar)" />
          <div class="flex flex-col min-w-0">
            <span class="text-sm font-semibold truncate">
              {{ item.userId?.profile?.fullName || item.userId?.username }}
            </span>
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] px-1 bg-gray-100 dark:bg-gray-800 rounded font-mono text-gray-500">{{
                item.code || '-' }}</span>
            </div>
          </div>
        </div>
      </template>
      <template #gender="{ item }">
        <span class="text-sm text-gray-400 capitalize">
          {{ $t(`common.${item.userId?.profile?.gender || 'other'}`) }}
        </span>
      </template>
      <template #email="{ item }">
        <div class="flex flex-col gap-0.5 text-sm">
          <div class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
            <UIcon name="i-lucide-mail" class="w-3.5 h-3.5 text-gray-400" />
            <span class="truncate">{{ item.userId?.email }}</span>
          </div>
          <div v-if="item.userId?.profile?.phone" class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
            <UIcon name="i-lucide-phone" class="w-3.5 h-3.5 text-gray-400" />
            <span>{{ item.userId?.profile?.phone }}</span>
          </div>
        </div>
      </template>

      <template #segment="{ item }">
        <UBadge v-if="item.customerSegment" color="primary" variant="subtle" size="sm">
          {{ item.customerSegment.title }}
        </UBadge>
      </template>

      <template #loyaltyPoints="{ item }">
        <div class="flex items-center gap-1">
          <UBadge color="secondary" variant="soft" size="sm">
            {{ $n(item.loyaltyPoints || 0) }}
          </UBadge>
          <UIcon name="i-lucide-award" class="size-3 text-orange-400" />
        </div>
      </template>

      <template #status="{ item }">
        <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none" with-dot
          :with-ping="item.isActive" />
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Grid Item (Desktop Card) -->
      <template #item="{ item }">
        <div @click="openDetails(item)"
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative cursor-pointer">
          <div class="flex items-start justify-between mb-4">
            <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="xl"
              class="ring-2 ring-gray-50 dark:ring-gray-800 group-hover:ring-primary-100 dark:group-hover:ring-primary-900 transition-all"
              @click.stop="openPreviewModal(item.userId?.profile?.avatar)" />
            <div class="flex flex-col items-end gap-2">
              <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none"
                with-dot :with-ping="item.isActive" hide-label />
              <UBadge v-if="item.customerSegment" color="primary" variant="subtle" size="xs">
                {{ item.customerSegment.title }}
              </UBadge>
            </div>
          </div>

          <div class="mb-4 min-w-0">
            <h3 class="text-base font-bold text-gray-900 dark:text-white truncate mb-0.5">
              {{ item.userId?.profile?.fullName || item.userId?.username }}
            </h3>
            <span class="text-xs font-mono text-gray-400 bg-gray-50 dark:bg-gray-800 px-1.5 py-0.5 rounded">
              {{ item.code || '-' }}
            </span>
          </div>

          <div class="space-y-2 mb-4">
            <div class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 group/link cursor-default">
              <div
                class="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 group-hover/link:bg-primary-50 dark:group-hover/link:bg-primary-900 group-hover/link:text-primary-600 transition-colors">
                <UIcon name="i-lucide-mail" class="w-3.5 h-3.5" />
              </div>
              <span class="truncate">{{ item.userId?.email }}</span>
            </div>
            <div v-if="item.userId?.profile?.phone"
              class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 group/link cursor-default">
              <div
                class="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 group-hover/link:bg-primary-50 dark:group-hover/link:bg-primary-900 group-hover/link:text-primary-600 transition-colors">
                <UIcon name="i-lucide-phone" class="w-3.5 h-3.5" />
              </div>
              <span>{{ item.userId?.profile?.phone }}</span>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-gray-50 dark:border-gray-800 mt-auto">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase tracking-tighter">
                {{ $t('customers.loyalty_points') }}
              </span>
              <span class="text-sm font-bold text-primary-600">
                {{ $n(item.loyaltyPoints || 0) }} pts
              </span>
            </div>
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <UButton icon="i-lucide-pencil" variant="ghost" color="neutral" size="xs"
                @click.stop="handleItemEdit(item)" />
              <UButton icon="i-lucide-shopping-bag" variant="ghost" color="primary" size="xs"
                @click.stop="openOrders(item)" />
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile/Grid Context -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="lg"
                class="ring-2 ring-primary-50 dark:ring-primary-950"
                @click.stop="openPreviewModal(item.userId?.profile?.avatar)" />
              <div class="flex flex-col min-w-0">
                <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {{ item.userId?.profile?.fullName || item.userId?.username }}
                </span>
                <span class="text-[10px] font-mono text-gray-500">
                  {{ item.code || '-' }}
                </span>
              </div>
            </div>
            <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none"
              with-dot :with-ping="item.isActive" hide-label class="pt-1" />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div class="flex flex-col gap-1">
              <span class="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
                {{ $t('customers.segment') }}
              </span>
              <UBadge v-if="item.customerSegment" color="primary" variant="soft" size="xs" class="w-fit">
                {{ item.customerSegment.title }}
              </UBadge>
              <span v-else class="text-xs text-gray-300">-</span>
            </div>
            <div class="flex flex-col gap-1 items-end">
              <span class="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
                {{ $t('customers.loyalty_points') }}</span>
              <div class="flex items-center gap-1">
                <span class="text-xs font-bold text-gray-700 dark:text-gray-200">
                  {{ $n(item.loyaltyPoints || 0) }}
                </span>
                <UIcon name="i-lucide-award" class="w-3 h-3 text-yellow-500" />
              </div>
            </div>
          </div>
          <USeparator />
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <UIcon name="i-lucide-mail" class="w-3.5 h-3.5 shrink-0" />
              <span class="truncate">{{ item.userId?.email }}</span>
            </div>
            <div v-if="item.userId?.profile?.gender"
              class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span>{{ $t(`common.${item.userId?.profile?.gender || 'other'}`) }}</span>
              <UIcon name="i-lucide-user" class="w-3.5 h-3.5 shrink-0" />
            </div>
          </div>

          <div class="flex items-center justify-between">
            <div v-if="item.userId?.profile?.phone"
              class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <UIcon name="i-lucide-phone" class="w-3.5 h-3.5 shrink-0" />
              <span>{{ item.userId?.profile?.phone }}</span>
            </div>
            <span class="text-[10px] text-gray-400 flex items-center gap-1">
              {{ formatDate(item.createdAt) }}
              <UIcon name="i-lucide-calendar" class="w-3 h-3" />
            </span>
          </div>
        </div>
      </template>

      <!-- Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { handleItemEdit(item); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.trash" color="error" variant="soft" square
          icon="i-lucide-trash" class="h-full rounded-none" @click="() => { confirmAction('trash', item); close() }" />
        <UButton v-if="filter.isDeleted && currentRights.trash" color="warning" variant="soft" square
          icon="i-lucide-rotate-ccw" class="h-full rounded-none"
          @click="() => { confirmAction('restore', item); close() }" />
      </template>
      <template #last-item>
        <div class="pb-12 md:pb-8" />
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
      <span>{{ customers.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && customers.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-3 md:hidden">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" size="sm" :label="$t('common.trash')"
            @click="handleBulkAction('trash')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" size="sm" :label="$t('common.restore')"
            @click="handleBulkAction('restore')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" size="sm" :label="$t('common.permanent')"
            @click="handleBulkAction('delete')" />
        </UChip>
      </template>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :to="localePath('/commerce/customers/create')" :disabled="loading.list"
        class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>

  <!-- Confirm Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.userId?.profile?.fullName || itemsSelected[0]?.userId?.username])"
    :confirm-label="$t(`confirm.${actionType}_action`)" :color="actionType === 'restore' ? 'warning' : 'error'"
    :loading="loading.action" @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <!-- Orders Modal -->
  <LazyCommerceCustomersOrdersModal v-if="ordersCustomerId" v-model="showOrders" :customer-id="ordersCustomerId" />

  <!-- History Modal -->
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/commerce/customers/${historyId}/history`" />

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('customers.details')"
    :description="selectedItemForDetails?.userId ? (selectedItemForDetails.userId.profile?.fullName || selectedItemForDetails.userId.username) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyCommerceCustomersCustomerDetails v-if="selectedItemForDetails" :customer-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <!-- Desktop Buttons -->
        <div class="hidden md:flex gap-2">
          <UButton color="neutral" variant="ghost" icon="i-lucide-external-link" :label="$t('common.view_details')"
            :to="localePath(`/commerce/customers/${selectedItemForDetails?._id}`)" target="_blank" />
          <UButton color="info" variant="soft" icon="i-lucide-shopping-bag" :label="$t('customers.recent_orders')"
            @click="openOrders(selectedItemForDetails)" />
          <UButton color="success" variant="soft" icon="i-lucide-rocket" :label="$t('common.quick_edit')"
            @click="openQuickEdit(selectedItemForDetails); showDetails = false" />
          <UButton color="primary" variant="soft" icon="i-lucide-pencil" :label="$t('common.edit')"
            @click="handleItemEdit(selectedItemForDetails); showDetails = false" />
        </div>

        <!-- Mobile Dropdown -->
        <div class="flex md:hidden w-full">
          <UDropdownMenu :items="detailsActions" :ui="{ content: 'w-48' }" class="w-full">
            <UButton block color="primary" variant="soft" icon="i-lucide-more-horizontal"
              :label="$t('common.actions')" />
          </UDropdownMenu>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Quick Edit Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="isQuickEditOpen" :title="$t('common.quick_edit')"
    :description="selectedItemForQuickEdit?.userId ? (selectedItemForQuickEdit.userId.profile?.fullName || selectedItemForQuickEdit.userId.username) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyCommerceCustomersQuickEdit v-if="selectedIdForQuickEdit" ref="quickEditFormRef"
        :item-id="selectedIdForQuickEdit" :item="selectedItemForQuickEdit" @close="isQuickEditOpen = false"
        @success="initData" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton :label="$t('common.cancel')" color="neutral" variant="ghost" @click="isQuickEditOpen = false" />
        <UButton color="primary" icon="i-lucide-save" variant="soft" :label="$t('common.update')"
          @click="quickEditFormRef?.submit()" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
