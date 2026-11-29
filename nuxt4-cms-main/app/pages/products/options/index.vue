<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

// Stores & Composables
const { options: list, loading, fetchList, toggleTrashOption, deleteOption, canLoadMore } = useAdminOption()
const { currentRights } = usePermission('/products/options')
const { formatDuplicateTitle } = useDuplicateData()

// Ref
const formComponent = ref()

// State
const filter = reactive({
  q: '',
  isDeleted: false,
  sort: { title: 1 } as Record<string, 1 | -1>,
  limit: 20
})

const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<Models.Option[]>([])
const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const showModal = ref(false)
const editingItem = ref<Models.Option | null>(null)

// History
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)

// Helpers
const getStatusColor = (status: string) => 'primary' // Options don't have status

// Fetch Logic
const refresh = async () => {
  await fetchList({
    q: filter.q || undefined,
    isDeleted: filter.isDeleted,
    sort: filter.sort,
    limit: filter.limit
  }, true)
  itemsSelected.value = []
}

const handleSearch = useDebounceFn((search: string) => {
  filter.q = search
  refresh()
}, 500)

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = filter.sort?.[col.key]
  filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  refresh()
}

const handleUpdateItems = async (newItems: any[]) => {
  list.value = newItems
}

const onLoadMore = () => {
  if (!loading.value.list && canLoadMore.value) {
    fetchList({
      q: filter.q || undefined,
      isDeleted: filter.isDeleted,
      sort: filter.sort,
      limit: filter.limit
    }, false)
  }
}

// Actions
const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Option | Models.Option[]) => {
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
  try {
    const ids = itemsSelected.value.map(item => item._id!)
    if (actionType.value === 'trash') await toggleTrashOption(ids, true)
    else if (actionType.value === 'restore') await toggleTrashOption(ids, false)
    else if (actionType.value === 'delete') await deleteOption(ids)
  } catch (e: any) {
    // Error handled in store
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'
    refresh()
  }
}

const openCreateModal = () => {
  editingItem.value = null
  showModal.value = true
}

const openEditModal = (item: Models.Option) => {
  editingItem.value = JSON.parse(JSON.stringify(item))
  showModal.value = true
}

const openCopyModal = (item: Models.Option) => {
  const copyData = {
    ...JSON.parse(JSON.stringify(item)),
    title: formatDuplicateTitle(item.title),
    code: item.code ? `${item.code}_COPY` : '',
    _id: undefined
  }
  editingItem.value = copyData
  showModal.value = true
}

const openHistory = (item: Models.Option) => {
  historyId.value = item._id
  showHistory.value = true
}

const { getDropdownItems } = useResourceActions({
  onCopy: (item) => openCopyModal(item),
  onEdit: (item) => openEditModal(item),
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted), permissionResource: '/products/options' })

// Initialize
onMounted(async () => {
  await refresh()
})

// Columns
const columns = computed(() => {
  return [
    {
      key: 'title',
      label: $t('common.title'),
      sortable: true,
      class: 'flex-1 min-w-[200px]',
      sort: filter.sort?.title
    },
    {
      key: 'code',
      label: $t('common.code'),
      sortable: true,
      class: 'text-xs w-24',
      sort: filter.sort?.code
    },
    {
      key: 'ui_type',
      label: $t('products.ui_type'),
      class: 'w-28',
      sort: filter.sort?.ui_type
    },
    {
      key: 'values',
      label: $t('common.values'),
      class: 'hidden lg:flex flex-1'
    }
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
          {{ $t('products.configure_options') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('products.options_desc') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-2">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            @click="handleBulkAction('trash')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            @click="handleBulkAction('restore')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.delete')"
            @click="handleBulkAction('delete')">
          </UButton>
        </UChip>
      </template>
      <UButton v-if="!filter.isDeleted && currentRights.create" @click="openCreateModal" color="primary" variant="soft"
        icon="i-lucide-plus" :label="`${$t('common.create')}`">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1 min-w-0"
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
        <div class="flex flex-col gap-3 min-w-48">
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active'), value: false },
              { label: $t('common.inactive'), value: true }
            ]" class="w-full" @update:modelValue="refresh" />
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
    <LazyGridList :items="list" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-catalog-options-view-mode" selectable
      :action-options="getDropdownItems" @load-more="onLoadMore" @sort="handleSort" @update:items="handleUpdateItems"
      @click="openEditModal">
      <!-- Custom Slots -->
      <template #title="{ item }">
        <span class="text-sm font-medium truncate">{{ item.title }}</span>
      </template>

      <template #code="{ item }">
        <span class="font-mono text-xs">{{ item.code }}</span>
      </template>

      <template #ui_type="{ item }">
        <UBadge variant="soft" size="sm" color="info">
          {{ item.ui_type ? $t(`common.${item.ui_type}`) : 'N/A' }}
        </UBadge>
      </template>

      <template #values="{ item }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="val in (item.values || []).slice(0, 5)" :key="val.label" variant="subtle" size="sm"
            color="neutral">
            {{ val.label }}
          </UBadge>
          <UBadge v-if="(item.values || []).length > 5" variant="subtle" size="sm" color="neutral">
            +{{ item.values.length - 5 }}
          </UBadge>
        </div>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Molecular Mobile View -->
      <template #mobile-content="{ item }">
        <div class="grid grid-cols-2 gap-2 mb-2">
          <div class="min-w-0">
            <div class="text-sm font-medium truncate">{{ item.title }}</div>
            <div class="text-xs font-mono text-gray-500">{{ item.code }}</div>
          </div>
          <div class="flex flex-col gap-1 items-end">
            <UBadge variant="soft" size="xs" color="info">
              {{ item.ui_type ? $t(`common.${item.ui_type}`) : 'N/A' }}
            </UBadge>
          </div>
        </div>
        <div class="flex flex-wrap gap-1">
          <!-- <UBadge v-for="val in (item.values || []).slice(0, 5)" :key="val.label" variant="subtle" size="xs"
            color="neutral">
            {{ val.label }}
          </UBadge> -->
          <!-- <span v-if="(item.values || []).length > 5" class="text-xs text-gray-500">...</span> -->
          <UBadge v-for="val in (item.values || [])" :key="val.label" variant="subtle" size="sm" color="neutral">
            {{ val.label }}
          </UBadge>
        </div>
      </template>

      <!-- Mobile Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { openEditModal(item); close() }" />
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
      <span>{{ list.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && list.length > 0"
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
      <UButton v-if="!filter.isDeleted && currentRights.create" @click="openCreateModal" color="primary" variant="soft"
        icon="i-lucide-plus" :label="`${$t('common.create')}`" :disabled="loading.list"
        class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>
  <!-- Create/Edit Modal -->
  <LazyBaseResponsiveModal v-model:open="showModal"
    :title="editingItem ? $t('products.edit_option') : $t('products.new_option')"
    :description="editingItem ? editingItem?.title : $t('products.options')" :loading="loading.action">
    <template #body>
      <LazyProductsOptionsFormBase ref="formComponent" :initial-data="editingItem"
        @done="showModal = false; refresh()" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <!-- <UButton color="neutral" variant="ghost" @click="showModal = false">{{ $t('common.cancel') }}</UButton> -->
        <UButton color="secondary" variant="ghost" icon="i-lucide-history" :label="$t('common.history')" block
          @click="openHistory(editingItem)" />
        <UButton color="primary" variant="soft" @click="formComponent?.submit()" block :loading="loading.action">
          {{ editingItem ? $t('common.update') : $t('common.add_new') }}
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveModal>

  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.title])"
    :loading="loading.action" @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/products/options/${historyId}/history`" />
</template>
