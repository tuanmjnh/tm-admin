<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const localePath = useLocalePath()
const {
  menus,
  loading,
  nextCursor,
  systemType,
  defaultMenu,
  fetchMenus: fetchMenusAction,
  createMenu,
  updateMenu,
  deleteMenu: deleteMenuAction,
  restoreMenu,
  softDeleteMenu,
  sortMenus
} = useAdminMenu()
const { currentRights } = usePermission()
const { getLocalizedValue, initLocalizedField } = useContentLocale()
const { fetchOptions, getOptionTitle } = useSystemData()
const showModal = ref(false)
const showConfirmModal = ref(false)
const editingMenu = ref<Models.Menu | null>(null)
const itemsSelected = ref<Models.Menu[]>([])
const showHistory = ref(false)
const historyId = ref<string | null>(null)
const filter = reactive({
  search: '',
  position: null,
  isDeleted: false
})
const form = ref<Models.Menu>(JSON.parse(JSON.stringify(defaultMenu)))
const cursor = ref<string | null>(null)
const formComponent = ref()
const viewMode = ref<'list' | 'grid'>('list')
const showDetails = ref(false)
const selectedItemForDetails = ref<Models.Menu | null>(null)

const openDetails = (item: Models.Menu) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

const openHistory = (menu: Models.Menu) => {
  historyId.value = menu._id!
  showHistory.value = true
}

const columns = computed(() => [
  {
    key: 'title',
    label: $t('common.title'),
    class: 'flex-1'
  },
  {
    key: 'position',
    label: $t('common.position'),
    class: 'w-40 xl:w-48'
  },
  {
    key: 'itemsCount',
    label: $t('menu.items'),
    class: 'w-36 text-center'
  }
])

const fetchMenus = async (isLoadMore = false) => {
  if (!isLoadMore) {
    cursor.value = null
  }
  await fetchMenusAction({
    isDeleted: filter.isDeleted || undefined,
    q: filter.search || undefined,
    position: filter.position || undefined,
    cursor: cursor.value || undefined,
    limit: 10,
    sort: 'sort'
  })
}

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  fetchMenus()
}, 500)

// Fetch data
onMounted(async () => {
  await fetchMenus()
  await fetchOptions('menu-position')
})

const handleUpdateItems = async (newItems: any[]) => {
  // Update sort order for all items based on new index
  const updates = newItems.map((menu, index) => ({
    _id: menu._id!,
    sort: index
  }))

  // Call update API
  await sortMenus(updates)
}

const onLoadMore = () => {
  if (nextCursor.value && !loading.value.list) {
    cursor.value = nextCursor.value
    fetchMenus(true)
  }
}

watch(() => [filter.isDeleted, filter.position], () => {
  fetchMenus()
})

const openCreateModal = () => {
  editingMenu.value = null
  form.value = JSON.parse(JSON.stringify(defaultMenu))
  showModal.value = true
}

const { setDuplicateData, duplicateState, clearDuplicateData } = useDuplicateData()

const openCopy = (menu: Models.Menu) => {
  setDuplicateData(menu)
  if (!duplicateState.value) return

  const source = duplicateState.value as Models.Menu
  editingMenu.value = source
  // Deep copy to avoid mutating store state directly via form binding
  form.value = JSON.parse(JSON.stringify({
    ...defaultMenu, // Ensure defaults
    title: { ...initLocalizedField(), ...(source.title || {}) },
    slug: { ...initLocalizedField(), ...(source.slug || {}) },
    position: source.position,
    isActive: source.isActive,
    settings: source.settings || defaultMenu.settings
  }))
  showModal.value = true
  clearDuplicateData()
}

const editMenu = (menu: Models.Menu) => {
  editingMenu.value = menu
  // Deep copy to avoid mutating store state directly via form binding
  form.value = JSON.parse(JSON.stringify({
    ...defaultMenu,
    ...menu,
    title: { ...initLocalizedField(), ...(menu.title || {}) },
    slug: { ...initLocalizedField(), ...(menu.slug || {}) }
  }))
  showModal.value = true
}

const handleSubmit = async () => {
  try {
    if (editingMenu.value && editingMenu.value._id) {
      await updateMenu(editingMenu.value._id, form.value)
    } else {
      // For create, we might need to handle _id if form has it empty, but createMenu usually safely checks
      await createMenu(form.value)
    }
    showModal.value = false
    await fetchMenus()
  } catch (error) {
    // Handled in store/composable
  }
}

const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Menu | Models.Menu[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  try {
    const ids = itemsSelected.value.map(i => i._id!).filter(Boolean)
    if (actionType.value === 'trash') await softDeleteMenu(ids)
    else if (actionType.value === 'restore') await restoreMenu(ids)
    else if (actionType.value === 'delete') await deleteMenuAction(ids)
    await fetchMenus()
  } catch (error) {
    // Handled in store
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'
  }
}

const { getDropdownItems } = useResourceActions({
  onView: (item) => window.open(localePath(`/settings/menu/${item._id}`), '_blank'),
  onDetails: (item) => openDetails(item as Models.Menu),
  onEdit: (item) => editMenu(item as Models.Menu),
  onCopy: (item) => openCopy(item as Models.Menu),
  onHistory: (item) => openHistory(item as Models.Menu),
  onTrash: (item) => confirmAction('trash', item as Models.Menu),
  onRestore: (item) => confirmAction('restore', item as Models.Menu),
  onDelete: (item) => confirmAction('delete', item as Models.Menu)
}, { isDeleted: computed(() => filter.isDeleted) })
</script>

<template>
  <!-- Sticky header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('menu.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('menu.description') }}
        </div>
      </div>
    </div>
    <div class="flex gap-2">
      <UButton v-if="currentRights.create" icon="i-lucide-plus" :label="$t('common.create')" variant="soft"
        color="primary" class="hidden md:flex" @click="openCreateModal" />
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
        <div class="flex flex-col gap-4">
          <UFormField :label="$t('common.language')">
            <LazySharedLanguageSelector hideTitle class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.position')">
            <LazySystemMenuPositionSelect v-model="filter.position" :placeholder="$t('common.position')" show-all
              class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active'), value: false },
              { label: $t('common.inactive'), value: true }
            ]" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="menus" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-menu-view-mode" draggable selectable hideHeader
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @update:items="handleUpdateItems" @click="openDetails">
      <template #title="{ item }">
        <div class="flex flex-col min-w-0">
          <div class="flex items-center gap-2">
            <ULink :to="localePath(`/settings/menu/${item._id}`)"
              :class="[!item.isActive ? 'opacity-50' : '', 'font-bold text-sm lg:text-base text-gray-600 dark:text-gray-300 truncate hover:text-primary-500 transition-colors']">
              {{ getLocalizedValue(item.title) }}
            </ULink>
          </div>
          <span
            :class="[!item.isActive ? 'opacity-50' : '', 'text-[10px] lg:text-xs font-mono text-gray-500 truncate']">
            {{ getLocalizedValue(item.slug) }}
          </span>
        </div>
      </template>

      <template #position="{ item }">
        <div class="flex items-center">
          <UBadge v-if="item.position" :color="item.isActive ? 'info' : 'neutral'" variant="subtle" size="sm">
            {{ getOptionTitle(systemType, item.position) }}
          </UBadge>
          <UBadge v-else color="neutral" variant="subtle" size="sm">
            {{ $t('menu.fragment') }}
          </UBadge>
        </div>
      </template>

      <template #itemsCount="{ item }">
        <div class="flex items-center gap-1">
          <div class="flex items-center gap-0.5">
            <UIcon name="i-lucide-list-collapse" class="w-5 h-5" />
            <span class="text-sm font-medium text-gray-500 text-center w-full">
              {{ item.itemsCount || 0 }}
            </span>
          </div>
          <UButton v-if="!filter.isDeleted" :to="localePath(`/settings/menu/${item._id}/builder`)"
            icon="i-lucide-list-tree" size="xs" color="primary" variant="ghost" :label="$t('menu.builder')" />
        </div>
      </template>

      <template #actions="{ item }">
        <UDropdownMenu :modal="false" :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile View -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 min-w-0">
              <div class="p-1.5 rounded bg-gray-100 dark:bg-gray-800">
                <UIcon name="i-lucide-menu" class="w-4 h-4 text-gray-500 flex" />
              </div>
              <div class="flex flex-col min-w-0">
                <span
                  :class="[!item.isActive ? 'opacity-50' : '', 'text-sm font-bold text-gray-600 dark:text-gray-300 truncate']">
                  {{ getLocalizedValue(item.title) }}
                </span>
                <span class="text-[10px] font-mono text-gray-500 truncate">
                  {{ getLocalizedValue(item.slug) }}
                </span>
              </div>
            </div>
            <div class="flex gap-1 text-xs">
              <span class="text-secondary">{{ item.itemsCount || 0 }} </span>
              <span class="text-gray-400">{{ $t('menu.items') }}</span>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <UBadge v-if="item.position" :color="item.isActive ? 'info' : 'neutral'" variant="subtle" size="xs">
              {{ getOptionTitle(systemType, item.position) }}
            </UBadge>
            <UButton v-if="!filter.isDeleted" :to="localePath(`/settings/menu/${item._id}/builder`)"
              icon="i-lucide-list-tree" size="xs" color="primary" variant="link" :label="$t('menu.builder')" />
          </div>
        </div>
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
      <span>{{ menus.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!nextCursor && menus.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <UButton v-if="currentRights.create" @click="openCreateModal" icon="i-lucide-plus" :label="$t('common.create')"
        variant="soft" color="primary" class="md:hidden" />
    </div>
  </div>

  <!-- Create/Edit Modal -->
  <LazyBaseResponsiveModal v-if="showModal" v-model:open="showModal"
    :title="editingMenu ? $t('common.edit') : $t('common.create')" :loading="loading.action">
    <template #body>
      <LazySystemMenuMainForm ref="formComponent" v-model="form" @submit="handleSubmit" />
    </template>
    <template #footer>
      <div class="flex justify-between gap-2 w-full">
        <UCheckbox v-model="form.isActive" :label="$t('common.active')" />
        <div class="flex gap-2">
          <!-- <UButton color="neutral" variant="ghost" @click="showModal = false">{{ $t('common.cancel') }}</UButton> -->
          <UButton v-if="editingMenu && currentRights.history" icon="i-lucide-history" color="secondary" variant="ghost"
            @click="openHistory(editingMenu)" />
          <UButton type="submit" color="primary" variant="soft" :loading="loading.action"
            @click="formComponent?.submit()">
            {{ editingMenu ? $t('common.update') : $t('common.add_new') }}
          </UButton>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveModal>

  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [getLocalizedValue(itemsSelected[0]?.title)])"
    :loading="loading.action" @confirm="onExecuteAction" @cancel="itemsSelected = []" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory" :url="`/api/v1/admin/menu/${historyId}/history`" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="showDetails" :title="$t('menu.details')"
    :description="selectedItemForDetails ? getLocalizedValue(selectedItemForDetails.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-2xl' }">
    <template #body>
      <LazySystemMenuDetails v-if="selectedItemForDetails" :menu-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false"
        @edit="(item) => { editMenu(item); showDetails = false }"
        @builder="(item) => { navigateTo(localePath(`/settings/menu/${item._id}/builder`)); showDetails = false }" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton color="neutral" variant="ghost" icon="i-lucide-external-link" :label="$t('common.view_details')"
          :to="localePath(`/settings/menu/${selectedItemForDetails?._id}`)" target="_blank" />
        <UButton color="info" variant="soft" icon="i-lucide-list-tree" :label="$t('menu.builder')"
          :to="localePath(`/settings/menu/${selectedItemForDetails?._id}/builder`)" />
        <UButton color="primary" variant="soft" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="editMenu(selectedItemForDetails); showDetails = false" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
