<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
// Use Composable (Warehouse Manager)
const {
  store, // Store (State only)
  fetchRoles,
  createRole,
  updateRole,
  saveSortRole,
  toggleTrashRoles,
  deleteRolesPermanently,
  getRoleById,
  loading
} = useAdminRole()

const { currentRights } = usePermission()
const { fetchUser } = useAuth()

// Map state from store
const { roles, canLoadMore } = storeToRefs(store)

const { treeRoutes, routes: allRoutes, fetchAdminRoutes, fetchAllowedRoutes } = useSystemRoute()
const { fetchOptions: fetchSystemOptions, getOptionsList } = useSystemData()
const { getLocalizedValue } = useContentLocale()

// Fetch system options
await fetchSystemOptions('user_type')
const userTypeOptions = computed(() => {
  const items = getOptionsList('user_type')
  return items.map((i: any) => ({
    label: getLocalizedValue(i.title),
    value: i.code,
    icon: i.meta?.icon,
    color: i.meta?.color
  }))
})

const getTypeConfig = (type: string) => {
  return userTypeOptions.value.find(t => t.value === type)
}

// Load routes
await useAsyncData('system-routes', () => fetchAdminRoutes())

// Transform routes to tree
const routeTree = computed(() => treeRoutes.value)

// Data State
const filter = reactive({
  search: '',
  types: [] as string[],
  isDeleted: false,
  sort: { sort: 1 } as Record<string, 1 | -1>
})
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<Models.Role[]>([])

// Init fetch
const fetchList = async (reset = false) => {
  await fetchRoles({
    q: filter.search,
    types: filter.types,
    isDeleted: filter.isDeleted,
    sort: filter.sort
  }, reset)
}

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  fetchList(true)
}, 500)

watch([() => filter.isDeleted, () => filter.types], () => {
  fetchList(true)
}, { deep: true })

const handleSort = (col: any) => {
  if (!col.sortable) return

  const currentSort = filter.sort?.[col.key]

  if (currentSort) {
    filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  } else {
    filter.sort = { [col.key]: 1 }
  }
  fetchList(true)
}

const handleUpdateItems = async (newItems: any[]) => {
  store.setRoles(newItems, undefined) // Optimistic update in store
  try {
    const success = await saveSortRole(newItems)
    if (!success) fetchList(true)
  } catch (e) {
    fetchList(true)
  }
}

// Columns
const columns = computed(() => [
  {
    key: 'code',
    label: $t('common.code'),
    sortable: true,
    class: 'font-mono text-xs uppercase',
    sort: filter.sort?.code
  },
  {
    key: 'title',
    label: $t('common.title'),
    sortable: true,
    class: 'font-medium',
    sort: filter.sort?.title
  },
  {
    key: 'description',
    label: $t('common.description'),
    sortable: false
  },
  {
    key: 'allowedRoutes',
    label: $t('system.routes'),
    sortable: false,
    class: 'w-30'
  },
  {
    key: 'types',
    label: $t('users.type'),
    sortable: false,
    class: 'w-48'
  }
])

// Modal Actions
const showModal = ref(false)
const showHistory = ref(false)
const historyId = ref('')
const isEditing = ref(false)
const editingId = ref('')
const formComponent = ref()
const form = ref<any>({
  _id: undefined,
  code: '',
  title: '',
  description: '',
  allowedRoutes: [] as string[],
  types: [] as string[],
  isDefault: false,
  color: '',
  icon: '',
  sort: 0,
  isDeleted: false
})

const openCreateModal = () => {
  isEditing.value = false
  editingId.value = ''
  historyId.value = ''
  form.value = {
    _id: undefined,
    code: '',
    title: '',
    description: '',
    allowedRoutes: [],
    types: [],
    isDefault: false,
    color: '#3b82f6',
    icon: 'i-lucide-shield',
    sort: 0,
    isDeleted: false
  }
  showModal.value = true
}

const openCopy = (role: any) => {
  setDuplicateData(role)
  isEditing.value = false
  editingId.value = ''
  historyId.value = ''
  if (!duplicateState.value) return

  const source = duplicateState.value
  const checkedIds = new Set<string>(source.allowedRoutes?.map((r: any) => typeof r === 'string' ? r : r._id) || [])

  form.value = {
    _id: undefined,
    code: toCode(source.title) + '_COPY',
    title: `${source.title} (Copy)`,
    description: source.description || '',
    allowedRoutes: Array.from(checkedIds),
    types: source.types || [],
    isDefault: false,
    color: source.color,
    icon: source.icon,
    sort: source.sort,
    isDeleted: false
  }
  clearDuplicateData()
  showModal.value = true
}

const openEditModal = async (role: any) => {
  isEditing.value = true
  editingId.value = role._id
  historyId.value = role._id

  const checkedIds = role.allowedRoutes?.map((r: any) => typeof r === 'string' ? r : r._id) || []

  form.value = {
    _id: role._id,
    code: role.code,
    title: role.title,
    description: role.description || '',
    allowedRoutes: checkedIds,
    types: role.types || [],
    isDefault: role.isDefault || false,
    color: role.color,
    icon: role.icon,
    sort: role.sort,
    isDeleted: role.isDeleted || false
  }
  showModal.value = true
}

const openHistoryModal = (role: any) => {
  historyId.value = role._id
  showHistory.value = true
}

const handleSubmit = async () => {
  const payload = {
    ...form.value,
    allowedRoutes: form.value.allowedRoutes
  }

  let success = false
  if (isEditing.value) {
    success = await updateRole(editingId.value, payload)
  } else {
    success = await createRole(payload)
  }

  if (success) {
    showModal.value = false
    if (isEditing.value) {
      await Promise.all([
        fetchAllowedRoutes(true),
        fetchUser()
      ])
    }
    fetchList(true) // Refresh list
  }
}

// Bulk & Delete Logic
const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')

const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Role | Models.Role[]) => {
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
  const ids = itemsSelected.value.map((i: any) => i._id)

  let success = false
  if (actionType.value === 'trash') success = await toggleTrashRoles(ids, true)
  else if (actionType.value === 'restore') success = await toggleTrashRoles(ids, false)
  else if (actionType.value === 'delete') success = await deleteRolesPermanently(ids)

  if (success) {
    itemsSelected.value = []
    showConfirmModal.value = false
  }
}

const { getDropdownItems } = useResourceActions({
  onEdit: (item) => openEditModal(item),
  onCopy: (item) => openCopy(item),
  onHistory: (item) => openHistoryModal(item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

const { setDuplicateData, duplicateState, clearDuplicateData } = useDuplicateData()

onMounted(() => {
  fetchList(true)
})

const onLoadMore = () => {
  if (!loading.list && canLoadMore.value) fetchList(false)
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('roles.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('roles.description') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex items-center gap-2">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('trash')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('restore')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="$t('common.permanent')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('delete')">
          </UButton>
        </UChip>
      </template>
      <UButton v-if="currentRights.create" @click="openCreateModal" color="primary" variant="soft" icon="i-lucide-plus"
        :label="`${$t('common.create')}`" class="hidden md:flex">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      @update:modelValue="handleSearch" :ui="{ trailing: 'pe-1' }">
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
          <UFormField :label="$t('users.type')">
            <USelectMenu v-model="filter.types" multiple :items="userTypeOptions" value-key="value"
              :placeholder="$t('users.type')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
            </USelectMenu>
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
    <LazyGridList :items="roles" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-system-roles-view-mode" selectable draggable
      gridCols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @update:items="handleUpdateItems" @click="openEditModal">
      <template #code="{ item }">
        <UBadge variant="subtle" color="neutral" class="font-mono text-[10px] uppercase">{{ item.code }}</UBadge>
      </template>

      <template #title="{ item }">
        <span class="text-sm font-medium">{{ item.title }}</span>
      </template>

      <template #allowedRoutes="{ item }">
        <div class="flex items-center gap-1">
          <UIcon name="i-lucide-route" class="size-3 text-primary-500" />
          <span class="text-xs font-medium">{{ (item.allowedRoutes?.length || 0) }}</span>
        </div>
      </template>
      <template #types="{ item }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="type in item.types" :key="type" variant="soft"
            :style="{ color: getTypeConfig(type)?.color, backgroundColor: `${getTypeConfig(type)?.color}15`, borderColor: `${getTypeConfig(type)?.color}30` }"
            size="sm" class="capitalize border">
            <UIcon v-if="getTypeConfig(type)?.icon" :name="getTypeConfig(type).icon" class="size-3 mr-1" />
            {{ getTypeConfig(type)?.label || type }}
          </UBadge>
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
        <div class="flex flex-col gap-2">
          <div class="flex justify-between items-start gap-2">
            <span class="text-sm font-bold truncate">{{ item.title }}</span>
            <UBadge variant="subtle" color="neutral" class="font-mono text-[10px] uppercase shrink-0">
              {{ item.code }}
            </UBadge>
          </div>
          <span v-if="item.description" class="text-xs text-gray-500 line-clamp-2 leading-relaxed italic">
            {{ item.description }}
          </span>
          <div class="flex items-center gap-1">
            <div class="flex flex-wrap gap-1.5 items-center">
              <div v-for="type in item.types" :key="type" class="flex items-center gap-1">
                <UIcon v-if="getTypeConfig(type)?.icon" :name="getTypeConfig(type).icon" class="size-3"
                  :style="{ color: getTypeConfig(type)?.color }" />
                <span class="text-[10px] font-bold text-gray-500">{{ getTypeConfig(type)?.label || type }}</span>
              </div>
            </div>
            <div class="flex items-center gap-1 ml-auto">
              <UIcon name="i-lucide-route" class="size-3 text-primary-500" />
              <span class="text-[10px] font-bold text-primary-600">
                {{ (item.allowedRoutes?.length || 0) }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Swipe Actions -->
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
      <span>{{ roles.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && roles.length > 0"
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
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        @click="openCreateModal" :disabled="loading.list" class="w-full sm:w-auto justify-center md:hidden" />
    </div>
  </div>

  <LazyBaseResponsiveModal v-model:open="showModal" fullscreen :loading="loading.action"
    :title="isEditing ? $t('common.edit') : $t('common.create')" :description="form.code || $t('roles.description')">
    <template #body>
      <LazySystemRolesFormBase ref="formComponent" v-model="form" :loading="loading.action" :is-editing="isEditing"
        :route-tree="routeTree" @submit="handleSubmit" />
    </template>
    <template #footer>
      <UButton v-if="isEditing" block color="secondary" variant="ghost" icon="i-lucide-history"
        :label="$t('common.history')" @click="showHistory = true" />
      <UButton block color="primary" variant="soft" :loading="loading.action"
        :label="isEditing ? $t('common.update') : $t('common.create')" @click="formComponent?.submit()" />
    </template>
  </LazyBaseResponsiveModal>
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.title])"
    @confirm="onExecuteAction" :loading="loading.action" @cancel="itemsSelected = []" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/system/roles/${historyId}/history`" />
</template>
