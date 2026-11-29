<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const { items, pagination, loading, types, fetchList, fetchTypes, toggleTrashSystemData, deleteSystemData } = useSystemData()

// Locale management
const { contentLocale, contentLocales } = useContentLocale()

// Permissions
const { currentRights } = usePermission()

// State
const filter = reactive({
  type: '',
  search: '',
  limit: 10,
  isDeleted: false,
  sort: { type: 1, sort: 1 } as Record<string, 1 | -1>
})

const typeOptions = computed(() => [
  { label: $t('common.all-types'), value: '' },
  ...types.value.map((t: string) => ({ label: t, value: t }))
])

const selectedTypeFilter = computed({
  get: () => typeOptions.value.find(opt => opt.value === filter.type) || typeOptions.value[0],
  set: (opt) => {
    filter.type = opt?.value || ''
  }
})

const itemsSelected = ref<any[]>([])
const showForm = ref(false)
const editingItem = ref<any>(null)
const formComponent = ref()
const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const viewMode = ref<'list' | 'grid'>('list')

// Init
await refresh()

// Watchers
watch([() => filter.type, () => filter.isDeleted], () => {
  refresh()
})

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  refresh()
}, 500)

async function refresh() {
  await fetchList(filter, true)
}

const onLoadMore = () => {
  if (!loading.value.list && pagination.value.canLoadMore) {
    fetchList(filter, false)
  }
}

// Columns
const columns = computed(() => [
  {
    key: 'title',
    label: $t('common.title'),
    sortable: true,
    class: 'min-w-[200px]'
  },
  {
    key: 'code',
    label: 'Code',
    sortable: true
  },
  {
    key: 'type',
    label: 'Type',
    sortable: true,
    sort: typeof filter.sort === 'object' ? filter.sort.type : undefined
  },
  {
    key: 'meta',
    label: 'Meta',
    sortable: false,
    class: 'max-w-[200px] truncate'
  },
  {
    key: 'sort',
    label: 'Sort',
    sortable: true,
    class: 'w-20 text-right',
    sort: typeof filter.sort === 'object' ? filter.sort.sort : undefined
  }
])

// Actions Logic
const confirmAction = (type: 'trash' | 'restore' | 'delete', item: any | any[]) => {
  actionType.value = type
  itemsSelected.value = Array.isArray(item) ? item : [item]
  showConfirmModal.value = true
}

const handleBulkAction = (type: 'trash' | 'restore' | 'delete') => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  const ids = itemsSelected.value.map(i => i._id)
  try {
    if (actionType.value === 'trash') await toggleTrashSystemData(ids, true)
    else if (actionType.value === 'restore') await toggleTrashSystemData(ids, false)
    else if (actionType.value === 'delete') await deleteSystemData(ids)

    // Refresh (since pagination might change or item gone)
    await refresh()
  } catch (e) {
    console.error(e)
  } finally {
    showConfirmModal.value = false
    itemsSelected.value = []
  }
}

const onEdit = (item: any) => {
  editingItem.value = item
  showForm.value = true
}

const { setDuplicateData, duplicateState, clearDuplicateData } = useDuplicateData()

const onClone = (item: any) => {
  setDuplicateData(item)
  if (!duplicateState.value) return

  const cloned = JSON.parse(JSON.stringify(duplicateState.value))
  delete cloned._id
  delete cloned.createdAt
  delete cloned.updatedAt
  cloned.code = `${cloned.code}_COPY`
  editingItem.value = cloned
  showForm.value = true
  clearDuplicateData()
}

const onCreate = () => {
  editingItem.value = null
  showForm.value = true
}

const showHistory = ref(false)
const historyId = ref('')

const openHistoryModal = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

const { getDropdownItems } = useResourceActions({
  onEdit: (item) => onEdit(item),
  onCopy: (item) => onClone(item),
  onHistory: (item) => openHistoryModal(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

const handleSort = (col: any) => {
  if (!col || !col.sortable) return

  const currentSort = typeof filter.sort === 'object'
    ? filter.sort[col.key]
    : undefined

  if (currentSort) {
    filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  } else {
    filter.sort = { [col.key]: 1 }
  }

  refresh()
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('system.data') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('system.data_desc') }}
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
      <UButton v-if="!filter.isDeleted && currentRights.create" variant="soft" icon="i-lucide-plus"
        :label="$t('common.create')" class="hidden md:flex" @click="onCreate">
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
          <UFormField :label="$t('common.type')">
            <USelectMenu v-model="selectedTypeFilter" :items="typeOptions"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" option-attribute="label"
              class="w-full">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.inactive') || 'Inactive', value: true }
            ]" option-attribute="label" value-attribute="value" class="w-full" />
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
    <LazyGridList :items="items" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-system-data-view-mode" selectable
      :action-options="getDropdownItems" @sort="handleSort" @load-more="onLoadMore" @click="onEdit">
      <template #title="{ item }">
        <span class="text-sm font-medium">
          {{ item.title?.[contentLocale] || item.title?.[contentLocales[0]?.code] || item.title?.en || item.code }}
        </span>
      </template>

      <template #code="{ item }">
        <span class="text-xs font-mono truncate text-gray-700 dark:text-gray-300">
          {{ item.code }}
        </span>
      </template>

      <template #type="{ item }">
        <UBadge color="info" variant="subtle" size="sm">{{ item.type }}</UBadge>
      </template>

      <template #meta="{ item }">
        <span v-if="item.meta" class="flex gap-2 items-center">
          <UIcon v-if="item.meta.icon" :name="item.meta.icon" class="w-4 h-4" :style="{ color: item.meta.color }" />
          <span class="text-sm truncate font-mono">{{ JSON.stringify(item.meta).substring(0, 30) }}</span>
        </span>
      </template>

      <template #sort="{ item }">
        <div class="flex justify-center w-full">{{ item.sort }}</div>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-1">
          <div class="flex justify-between">
            <span class="text-sm font-medium truncate">
              {{ item.title?.[contentLocale] || item.title?.[contentLocales[0]?.code] || item.code }}
            </span>
            <UBadge color="info" variant="subtle" size="xs">{{ item.type }}</UBadge>
          </div>
          <span class="text-xs text-gray-500 font-mono">{{ item.code }}</span>
          <div v-if="item.meta" class="flex items-center gap-2 mt-1">
            <UIcon v-if="item.meta.icon" :name="item.meta.icon" class="w-4 h-4" :style="{ color: item.meta.color }" />
          </div>
        </div>
      </template>

      <!-- Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { onEdit(item); close() }" />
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
      <span>{{ items.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!pagination.canLoadMore && items.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" @click="onCreate" :disabled="loading.list"
        class="w-full sm:w-auto justify-center md:hidden" />
    </div>
  </div>

  <!-- Form Drawer -->
  <LazyBaseResponsiveSlideover v-if="showForm" v-model:open="showForm"
    :title="editingItem?._id ? $t('common.edit') : $t('common.create')" :description="$t('common.master-data')"
    :ui="{ body: 'p-4 sm:p-4', footer: 'justify-end' }">
    <template #body>
      <LazySystemDataForm ref="formComponent" :item="editingItem" @close="showForm = false" @refresh="refresh" />
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" @click="showForm = false">{{ $t('common.cancel') }}</UButton>
      <UButton type="submit" variant="soft" :loading="loading.create || loading.update"
        @click="formComponent?.submit()">
        {{ editingItem?._id ? $t('common.update') : $t('common.create') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>
  <!-- Confirm Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.name?.[contentLocale] || itemsSelected[0]?.code])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/system/data/${historyId}/history`" />
</template>
