<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const { t } = useI18n()
const { currentRights } = usePermission()
const { setDuplicateData } = useDuplicateData()
const { loading,
  canLoadMore,
  fetchList,
  createWarehouse,
  updateWarehouse,
  toggleTrashWarehouse,
  deleteWarehouse,
  defaultWarehouse,
  schema,
  validate,
  warehouses: list,
  saveSortWarehouse,
  checkCodeExists,
  setCurrentWarehouse
} = useAdminWarehouse()

// State
const filter = reactive({
  search: '',
  isDeleted: false,
  sort: { sort: 1 } as Record<string, 1 | -1>
})
const itemsSelected = ref<Models.Warehouse[]>([])
const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const showModal = ref(false)
const isEditing = ref(false)
const editingId = ref<string | null>(null)
const formRef = ref()
// Form State
const form = ref<Partial<Models.Warehouse>>({ ...defaultWarehouse })

const viewMode = ref<'list' | 'grid'>('list')
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const showStaffManagement = ref(false)
const staffWarehouse = ref<Models.Warehouse | null>(null)

// Details State
const showDetails = ref(false)
const selectedItemForDetails = ref<Models.Warehouse | null>(null)

const openDetails = (item: Models.Warehouse) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

// API Functions
const loadList = async (reset = false) => {
  await fetchList({
    q: filter.search,
    isDeleted: filter.isDeleted,
    sort: filter.sort
  }, reset)
}

const saveItem = async () => {
  let success = false
  if (isEditing.value && editingId.value) {
    success = await updateWarehouse(editingId.value, form.value)
  } else {
    success = await createWarehouse(form.value)
  }
  if (success) {
    showModal.value = false
    await loadList(true)
  }
}

// Actions
const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Warehouse | Models.Warehouse[]) => {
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
  const ids = itemsSelected.value.map(i => i._id!)
  if (actionType.value === 'trash') await toggleTrashWarehouse(ids, true)
  else if (actionType.value === 'restore') await toggleTrashWarehouse(ids, false)
  else if (actionType.value === 'delete') await deleteWarehouse(ids)

  itemsSelected.value = []
  showConfirmModal.value = false
}

// Modal Actions
const openCreate = () => {
  isEditing.value = false
  editingId.value = null
  form.value = { ...defaultWarehouse }
  showModal.value = true
}

const openEdit = (item: Models.Warehouse) => {
  isEditing.value = true
  editingId.value = item._id
  form.value = { ...defaultWarehouse, ...item }
  showModal.value = true
}

const openCopy = (item: Models.Warehouse) => {
  isEditing.value = false
  editingId.value = null
  const copy = { ...defaultWarehouse, ...item, title: `${item.title} (Copy)`, code: `${item.code}_COPY` }
  delete copy._id
  form.value = copy
  setDuplicateData(copy)
  showModal.value = true
}

const openHistory = (item: Models.Warehouse) => {
  historyId.value = item._id
  showHistory.value = true
}

const openStaffManagement = (item: Models.Warehouse) => {
  staffWarehouse.value = item
  showStaffManagement.value = true
}

const handleStaffUpdated = () => {
  loadList(true)
}

const staffFormRef = ref()

const handleSaveStaff = async () => {
  if (staffFormRef.value) {
    await staffFormRef.value.handleSave()
  }
}

const { getDropdownItems } = useResourceActions({
  onDetails: (item) => openDetails(item as Models.Warehouse),
  onEdit: (item) => openEdit(item as Models.Warehouse),
  onCopy: (item) => openCopy(item as Models.Warehouse),
  onHistory: (item) => openHistory(item as Models.Warehouse),
  onTrash: (item) => confirmAction('trash', item as Models.Warehouse),
  onRestore: (item) => confirmAction('restore', item as Models.Warehouse),
  onDelete: (item) => confirmAction('delete', item as Models.Warehouse)
}, { isDeleted: computed(() => filter.isDeleted) })

const getExtendedDropdownItems = (item: Models.Warehouse) => {
  const items = [...getDropdownItems(item)]

  if (!filter.isDeleted && currentRights.value.edit) {
    const staffGroup = [{
      label: t('warehouses.manage_staff'),
      icon: 'i-lucide-users',
      onClick: () => openStaffManagement(item)
    }]
    // Insert after edit/copy group (index 0)
    items.splice(1, 0, staffGroup)
  }

  return items
}

// Columns
const columns = computed(() => [
  {
    key: 'title',
    label: t('common.title'),
    sortable: true,
    class: 'flex-1 min-w-[200px]',
    sort: filter.sort?.title
  },
  {
    key: 'code',
    label: t('common.code'),
    sortable: true,
    class: 'w-32',
    slot: 'code',
    sort: filter.sort?.code
  },
  {
    key: 'manager',
    label: t('warehouses.manager'),
    class: 'hidden sm:flex w-40'
  },
  {
    key: 'users',
    label: t('common.staff'),
    class: 'hidden md:flex flex-1',
    slot: 'users'
  },
  {
    key: 'phone',
    label: t('common.phone'),
    class: 'hidden lg:flex w-32'
  },
  {
    key: 'status',
    label: t('common.status'),
    class: 'w-30',
    slot: 'status'
  }
])

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  loadList(true)
}, 500)

watch(() => filter.isDeleted, () => {
  itemsSelected.value = []
  loadList(true)
})

const handleSort = (col: any) => {
  if (!col.sortable) return

  const currentSort = filter.sort?.[col.key]

  if (currentSort) {
    filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  } else {
    filter.sort = { [col.key]: 1 }
  }
  loadList(true)
}

const handleUpdateItems = async (newItems: any[]) => {
  try {
    const success = await saveSortWarehouse(newItems)
    if (!success) loadList(true)
  } catch (e) {
    loadList(true)
  }
}

onMounted(() => {
  loadList(true)
})
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <!-- <h1 class="text-2xl font-bold">{{ $t('warehouses.title') }}</h1> -->
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('warehouses.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('warehouses.description') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-2">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            @click="handleBulkAction('trash')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            @click="handleBulkAction('restore')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="$t('common.permanent')"
            @click="handleBulkAction('delete')" />
        </UChip>
      </template>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" @click="openCreate" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2 mt-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1 min-w-0"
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
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.trash') || 'Trash', value: true }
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
    <LazyGridList :items="list" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-warehouses-view-mode" selectable draggable
      :action-options="getDropdownItems" :has-more="canLoadMore" @load-more="loadList" @refresh="loadList(true)"
      @sort="handleSort" @update:items="handleUpdateItems" @click="openDetails">
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
      <!-- Custom Slots -->
      <template #code="{ item }">
        <UBadge color="info" variant="outline" :ui="{ base: 'font-mono' }">{{ item.code }}</UBadge>
      </template>
      <template #title="{ item }">
        <div class="flex items-center gap-2">
          <UAvatar :src="getImage(item?.avatar)" :alt="item?.title" size="xs" />
          <span class="text-sm font-medium truncate">{{ item.title }}</span>
        </div>
      </template>
      <template #status="{ item }">
        <UBadge :color="item.status === 'active' ? 'info' : 'error'" variant="subtle" size="sm">
          {{ $t(`common.${item.status}`) }}
        </UBadge>
      </template>

      <template #users="{ item }">
        <div class="flex items-center -space-x-2 overflow-hidden">
          <UTooltip v-for="user in (item.users || []).slice(0, 4)" :key="user._id" :text="user.profile?.fullName">
            <UAvatar :src="getImage(user.profile?.avatar)" :alt="user.profile?.fullName" size="xs" />
          </UTooltip>
          <div v-if="(item.users?.length || 0) > 4"
            class="flex items-center justify-center w-6 h-6 text-xs font-medium text-white bg-gray-400 rounded-full">
            +{{ (item.users?.length || 0) - 4 }}
          </div>
        </div>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getExtendedDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="grid grid-cols-2 gap-3">
          <div class="flex items-center gap-2">
            <UAvatar :src="getImage(item?.avatar)" :alt="item?.title" size="xs" />
            <div class="min-w-0">
              <div class="text-sm font-medium truncate">{{ item.title }}</div>
              <div class="text-xs text-gray-500 font-mono">{{ item.code }}</div>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <UBadge :color="item.status === 'active' ? 'info' : 'error'" variant="subtle" size="sm">
              {{ $t(`common.${item.status}`) }}
            </UBadge>
          </div>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span v-if="item.manager" class="flex items-center gap-1 text-xs">
            <UIcon name="i-lucide-user" class="text-gray-400" />
            <span class="truncate text-gray-600 dark:text-gray-300">{{ item.manager }}</span>
          </span>
          <span v-if="item.phone" class="flex items-center gap-1 text-xs">
            <UIcon name="i-lucide-phone" class="text-gray-400" />
            <span class="truncate text-gray-600 dark:text-gray-300">{{ item.phone }}</span>
          </span>
        </div>
      </template>

      <!-- Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { openEdit(item); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.create" color="secondary" variant="soft" square
          icon="i-lucide-copy" class="h-full rounded-none" @click="() => { openCopy(item); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.trash" color="error" variant="soft" square
          icon="i-lucide-trash" class="h-full rounded-none" @click="() => { confirmAction('trash', item); close() }" />
        <UButton v-if="filter.isDeleted && currentRights.trash" color="warning" variant="soft" square
          icon="i-lucide-rotate-ccw" class="h-full rounded-none"
          @click="() => { confirmAction('restore', item); close() }" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4">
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
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" class="w-full sm:w-auto justify-center px-6" @click="openCreate" />
    </div>
  </div>

  <!-- Modal -->
  <LazyBaseResponsiveModal v-model:open="showModal" :title="isEditing ? $t('common.edit') : $t('common.create')"
    :close="false" :loading="loading.action">
    <template #body>
      <InventoryWarehousesWarehouseForm ref="formRef" v-model="form" :is-editing="isEditing" :loading="loading.action"
        :schema="schema" :validate="validate" @submit="saveItem" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton color="neutral" variant="ghost" @click="showModal = false">{{ $t('common.cancel') }}</UButton>
        <UButton color="primary" variant="soft" @click="formRef?.submit()" :loading="loading.action">
          {{ isEditing ? $t('common.update') : $t('common.add_new') }}
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveModal>

  <!-- Confirm -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.title])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <!-- History -->
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/inventory/warehouses/${historyId}/history`" />

  <!-- Staff Management -->
  <LazyBaseResponsiveSlideover v-if="staffWarehouse" v-model:open="showStaffManagement"
    :title="$t('warehouses.manage_staff')">
    <template #body>
      <InventoryWarehousesStaffForm v-if="staffWarehouse._id" ref="staffFormRef" :warehouse-id="staffWarehouse._id"
        :warehouse-name="staffWarehouse.title" @updated="handleStaffUpdated" @close="showStaffManagement = false" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton :label="$t('common.update')" color="primary" variant="soft" :loading="loading.action"
          @click="handleSaveStaff" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="showDetails" :title="$t('warehouses.details')"
    :description="selectedItemForDetails?.title" :ui="{ content: 'w-screen sm:max-w-2xl' }">
    <template #body>
      <InventoryWarehousesWarehouseDetails v-if="selectedItemForDetails" :warehouse-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton color="primary" variant="soft" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="openEdit(selectedItemForDetails!); showDetails = false" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
