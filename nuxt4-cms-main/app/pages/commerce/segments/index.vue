<script setup lang="ts">
const {
  segments,
  loading,
  pagination,
  canLoadMore,
  fetchSegments,
  saveSegment,
  saveSortSegment,
  toggleTrashSegment,
  deleteSegment
} = useAdminCustomerSegment()
const { currentRights } = usePermission()
const { setDuplicateData } = useDuplicateData()

// State
const filter = reactive({
  search: '',
  isDeleted: false,
  freeShipping: 'all' as 'all' | 'yes' | 'no',
  sort: { sort: 1 } as Record<string, 1 | -1>
})
const viewMode = ref<'list' | 'grid'>('list')

// Confirm Modal State
const showConfirmModal = ref(false)
const itemsSelected = ref<any[]>([])
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')

const confirmAction = (type: 'trash' | 'restore' | 'delete', items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  try {
    const ids = itemsSelected.value.map(i => i._id)
    if (actionType.value === 'trash') await toggleTrashSegment(ids, true)
    else if (actionType.value === 'restore') await toggleTrashSegment(ids, false)
    else if (actionType.value === 'delete') await deleteSegment(ids)
    itemsSelected.value = []
  } finally {
    showConfirmModal.value = false
    actionType.value = 'trash'
  }
}

// Fetch Data
const refresh = async () => {
  await fetchSegments({
    isDeleted: filter.isDeleted,
    q: filter.search,
    freeShipping: filter.freeShipping,
    sort: filter.sort
  }, true)
}

const onLoadMore = async () => {
  if (canLoadMore.value && !loading.value.list) {
    await fetchSegments({
      isDeleted: filter.isDeleted,
      q: filter.search,
      freeShipping: filter.freeShipping,
      sort: filter.sort
    })
  }
}

onMounted(async () => {
  await refresh()
})

watch(() => filter.isDeleted, refresh)
watch(() => filter.search, refresh)
watch(() => filter.freeShipping, refresh)

// Filtered Items (Now primarily server-side, but keep as computed for easier list access)
const filteredSegments = computed(() => segments.value)

// Columns
const columns = computed(() => {
  return [
    {
      key: 'title',
      label: $t('common.title'),
      sortable: true,
      class: 'min-w-[200px]',
      sort: filter.sort?.title
    },
    {
      key: 'settings',
      label: $t('common.settings'),
      sortable: false,
      class: 'w-100'
    }
  ]
})

// Modal State
const isOpen = ref(false)
const selectedSegment = ref<any>(null)
const formRef = ref()

// Actions
const openCreate = () => {
  selectedSegment.value = null
  isOpen.value = true
}

const openEdit = (segment: any) => {
  selectedSegment.value = segment
  isOpen.value = true
}

const openCopy = (segment: any) => {
  const { _id, createdAt, updatedAt, ...rest } = segment
  const copyData = {
    ...rest,
    title: `${segment.title} (Copy)`,
    code: segment.code ? `${segment.code}_COPY` : ''
  }
  setDuplicateData(copyData)
  selectedSegment.value = copyData
  isOpen.value = true
}

const onSubmit = async (data: any) => {
  try {
    const payload = {
      ...data,
      _id: selectedSegment.value?._id
    }
    await saveSegment(payload)
    isOpen.value = false
  } catch (error) {
    // Toast handled in composable
  }
}

const handleBulkAction = (type: 'trash' | 'restore' | 'delete') => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

// History State
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)

const openHistory = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

const { getDropdownItems } = useResourceActions({
  onEdit: (item) => openEdit(item),
  onCopy: (item) => openCopy(item),
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

const handleSort = (col: any) => {
  if (!col.sortable) return

  const currentSort = filter.sort?.[col.key]

  if (currentSort) {
    filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  } else {
    filter.sort = { [col.key]: 1 }
  }
  refresh()
}

const handleUpdateItems = async (newItems: any[]) => {
  segments.value = newItems
  try {
    const success = await saveSortSegment(newItems)
    if (!success) refresh()
  } catch (e) {
    refresh()
  }
}
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('customers.segments') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('customers.segments_desc') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="`${$t('common.move_trash')}`"
            @click="handleBulkAction('trash')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="`${$t('common.restore')}`"
            @click="handleBulkAction('restore')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="`${$t('common.delete')}`"
            @click="handleBulkAction('delete')">
          </UButton>
        </UChip>
      </template>
      <UButton v-if="currentRights.create && !filter.isDeleted" icon="i-lucide-plus" variant="soft"
        :disabled="loading.list" :label="`${$t('common.create')}`" @click="openCreate">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="filter.search?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="filter.search = ''" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('customers.free_shipping')">
            <USelect v-model="filter.freeShipping" :items="[
              { label: $t('common.all'), value: 'all' },
              { label: $t('customers.free_shipping'), value: 'yes' },
              { label: $t('customers.no_free_shipping'), value: 'no' }
            ]" class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.inactive') || 'Inactive', value: true }
            ]" class="w-full" />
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
    <LazyGridList :items="filteredSegments" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-customers-segments-view-mode" selectable draggable
      :action-options="getDropdownItems" @sort="handleSort" @update:items="handleUpdateItems" @click="openEdit">
      <!-- Custom Slots -->
      <template #title="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="item.thumbnail?.url || item.thumbnail" :alt="item.title" size="sm" />
          <div class="flex flex-col">
            <span class="text-sm font-medium">{{ item.title }}</span>
            <span class="text-xs text-gray-500">{{ item.code }}</span>
          </div>
        </div>
      </template>

      <template #settings="{ item }">
        <div class="flex flex-col gap-1 text-xs">
          <span v-if="item.freeShipping" class="text-teal-500 flex items-center gap-1">
            <UIcon name="i-lucide-truck" class="size-3" /> {{ $t('customers.free_shipping') }}
          </span>
          <span v-if="item.defaultDiscountPercent > 0" class="text-sky-500 flex items-center gap-1">
            <UIcon name="i-lucide-percent" class="size-3" /> -{{ item.defaultDiscountPercent }}%
          </span>
        </div>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="item.thumbnail?.url || item.thumbnail" :alt="item.title" size="md" />
          <div class="flex-1 min-w-0">
            <div class="text-sm font-medium truncate">{{ item.title }}</div>
            <div class="text-xs text-gray-500">{{ item.code }}</div>
            <div class="flex gap-2 mt-1">
              <span v-if="item.freeShipping" class="text-teal-500 text-xs flex items-center gap-0.5">
                <UIcon name="i-lucide-truck" class="size-3" /> {{ $t('customers.free_shipping') }}
              </span>
              <span v-if="item.defaultDiscountPercent > 0" class="text-sky-500 text-xs flex items-center gap-0.5">
                <UIcon name="i-lucide-percent" class="size-3" /> -{{ item.defaultDiscountPercent }}%
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { openEdit(item); close() }" />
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
      <span>{{ segments.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.scroll_load') }}</span>
      </div>
      <div v-else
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
          <UButton color="error" variant="soft" icon="i-lucide-x" size="sm" :label="$t('common.delete')"
            @click="handleBulkAction('delete')" />
        </UChip>
      </template>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :disabled="loading.list" class="w-full sm:w-auto justify-center px-6"
        @click="openCreate" />
    </div>
  </div>

  <!-- Slideover with Form -->
  <LazyBaseResponsiveSlideover v-model:open="isOpen"
    :title="selectedSegment ? $t('customers.segments_edit') : $t('common.create')"
    :description="selectedSegment ? selectedSegment.title : $t('customers.segments_desc')">
    <template #body>
      <LazyCommerceSegmentFormBase ref="formRef" :segment="selectedSegment" @submit="onSubmit" />
    </template>
    <template #footer>
      <!-- <UButton color="neutral" variant="ghost" @click="isOpen = false">
        {{ $t('common.cancel') }}
      </UButton> -->
      <UButton type="button" color="primary" variant="soft" :loading="loading.action" @click="formRef?.submit()">
        {{ selectedSegment ? $t('common.update') : $t('common.create') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>

  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.title])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/commerce/segments/${historyId}/history`" />
</template>
