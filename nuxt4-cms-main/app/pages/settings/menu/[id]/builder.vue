<script setup lang="ts">
const route = useRoute()
const toast = useToast()
const localePath = useLocalePath()

// Use composable
const {
  loading,
  currentMenu,
  treeItems,
  builderSettings,
  fetchMenu,
  fetchSourceOptions,
  updateMenuStructure,
  defaultMenuItem
} = useAdminMenu()

const { getLocalizedValue, initLocalizedField, contentLocale, contentLocales } = useContentLocale() // Use usage directly
const { fetchOptions, getOptionTitle } = useSystemData()
const { localeWebsiteUrl } = useWebsite()
const menuId = route.params.id as string

// Local tree state for UI manipulation
const localTree = ref<any[]>([])
const formRef = ref()
const isDeleteModalOpen = ref(false)
const isBulkDeleteModalOpen = ref(false)
const isRestoreModalOpen = ref(false)
const itemToDelete = ref<Models.MenuItem | null>(null)

// Item Form State
const isFormOpen = ref(false)
const editingItem = ref<Models.MenuItem | null>(null)
const itemForm = ref<Models.MenuItem>(JSON.parse(JSON.stringify({
  ...defaultMenuItem,
  menu: menuId,
  permission: {
    type: (builderSettings.value.permissionType as any) || 'public',
    roles: builderSettings.value.defaultRoles || []
  }
})))
// Initialize
onMounted(async () => {
  await fetchMenu(menuId)
  await fetchOptions('menu_link_type')
  localTree.value = JSON.parse(JSON.stringify(treeItems.value))
  fetchSourceData()
})
// Watch for external changes
watch(treeItems, (newVal) => {
  if (!loading.value.action) {
    localTree.value = JSON.parse(JSON.stringify(newVal))
  }
})
// Flatten tree for parents options
const flattenTreeForOptions = (items: any[], level = 0, acc: any[] = []) => {
  for (const item of items) {
    acc.push({
      _id: item._id,
      title: getLocalizedValue(item.title),
      level,
      url: getLocalizedValue(item.url)
    })
    if (item.children && item.children.length) flattenTreeForOptions(item.children, level + 1, acc)
  }
  return acc
}
const availableParents = computed(() => {
  const all = flattenTreeForOptions(localTree.value)
  // Filter self and descendents if editing
  const currentItem = editingItem.value
  if (currentItem) {
    return all.filter(i => i._id !== currentItem._id)
  }
  return all
})
// Reset form
const resetForm = () => {
  editingItem.value = null
  itemForm.value = JSON.parse(JSON.stringify({
    ...defaultMenuItem,
    menu: menuId,
    pid: null, // explicit reset
    permission: {
      type: (builderSettings.value.permissionType as any) || 'public',
      roles: builderSettings.value.defaultRoles || []
    }
  }))
}
// Handlers
const openAdd = (pid: string | null = null) => {
  resetForm()
  itemForm.value.pid = pid
  isFormOpen.value = true
}
const openEdit = (item: any) => {
  editingItem.value = item
  // Ensure localized fields are objects
  const urlObj = typeof item.url === 'string'
    ? { ...initLocalizedField(), [contentLocale.value]: item.url }
    : (item.url || initLocalizedField())
  itemForm.value = {
    _id: item._id,
    menu: menuId,
    pid: typeof item.pid === 'object' ? item.pid?._id : item.pid,
    title: { ...initLocalizedField(), ...(item.title || {}) },
    type: item.type || 'url',
    url: urlObj,
    refId: typeof item.refId === 'object' ? item.refId?._id : item.refId,
    tags: item.tags || [],
    target: item.target || '_self',
    icon: item.icon || '',
    cssClass: item.cssClass || '',
    sort: item.sort || 0,
    isVisible: item.isVisible !== false,
    permission: {
      type: (item.permission?.type as Models.MenuPermissionType) || 'public',
      roles: item.permission?.roles?.map((r: any) => typeof r === 'object' ? r._id : r) || []
    }
  }
  isFormOpen.value = true
}
const onSourceSelect = (source: any) => {
  // Close mobile picker if open
  isSourcePickerOpen.value = false
  // New item from source
  editingItem.value = null
  // Prioritize selected menu item as parent
  const targetPid = selectedKeys.value.size > 0 ? Array.from(selectedKeys.value)[0] : itemForm.value.pid
  resetForm()
  itemForm.value.pid = targetPid
  itemForm.value.type = source.type
  itemForm.value.refId = source.refId
  // Initialize Title
  if (source.title && typeof source.title === 'object') {
    itemForm.value.title = { ...initLocalizedField(), ...source.title }
  } else if (typeof source.title === 'string') {
    // itemForm.value.title = { ...initLocalizedField(), [appConfig.contentLocale]: source.title }
    if (source.type === 'url') {
      // Map string URL to all locales
      const allLocalesTitle: any = {}
      for (const loc of contentLocales.value) {
        allLocalesTitle[loc.code] = source.title
      }
      itemForm.value.title = { ...initLocalizedField(), ...allLocalesTitle }
    } else {
      itemForm.value.title = { ...initLocalizedField(), [contentLocale.value]: source.title }
    }
  } else {
    itemForm.value.title = initLocalizedField()
  }
  // Initialize URL
  if (source.url && typeof source.url === 'object') {
    itemForm.value.url = { ...initLocalizedField(), ...source.url }
  } else if (typeof source.url === 'string') {
    if (source.type === 'url') {
      // Map string URL to all locales
      const allLocalesUrl: any = {}
      for (const loc of contentLocales.value) {
        allLocalesUrl[loc.code] = source.url
      }
      itemForm.value.url = { ...initLocalizedField(), ...allLocalesUrl }
    } else {
      itemForm.value.url = { ...initLocalizedField(), [contentLocale.value]: source.url }
    }
  } else {
    itemForm.value.url = initLocalizedField()
  }

  isFormOpen.value = true
}
// Source Picker State
// const { fetchContentOptions } = useMenuSourceSearch()
const sourceState = reactive({
  items: [] as any[],
  loading: false,
  total: 0,
  nextCursor: null as string | number | null,
  params: {
    type: 'url',
    search: '',
    page: 1,
    limit: 20,
    cursor: null as string | number | null
  }
})
const isSourcePickerOpen = ref(false)
const fetchSourceData = async (reset = true) => {
  if (sourceState.params.type === 'url') {
    sourceState.items = []
    sourceState.total = 0
    sourceState.nextCursor = null
    return
  }
  sourceState.loading = true
  if (reset) {
    sourceState.params.page = 1
    sourceState.params.cursor = null
  }
  try {
    const res = await fetchSourceOptions(
      sourceState.params.type,
      sourceState.params.search,
      sourceState.params.limit,
      sourceState.params.page,
      sourceState.params.cursor as any
    )
    if (reset) {
      sourceState.items = res.data || []
    } else {
      sourceState.items = [...sourceState.items, ...(res.data || [])]
    }
    sourceState.total = res.total || 0
    sourceState.nextCursor = res.nextCursor || null
  } catch (e) {
    if (reset) {
      sourceState.items = []
      sourceState.total = 0
      sourceState.nextCursor = null
    }
  } finally {
    sourceState.loading = false
  }
}
const onSourceAddItems = (items: any[]) => {
  // Get the target parent ID from selectedKeys (take the first selected if any)
  const targetPid = selectedKeys.value.size > 0 ? Array.from(selectedKeys.value)[0] : null

  // Recursive function to map source structure to menu item structure
  const mapSourceToMenuItem = (source: any, pid: string | null = null): any => {
    const newItem: any = {
      _id: `temp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      menu: menuId,
      pid: pid,
      type: source.type,
      refId: source.refId,
      title: initLocalizedField(),
      url: initLocalizedField(),
      tags: [],
      target: '_self',
      icon: '',
      cssClass: '',
      sort: 0,
      isVisible: true,
      children: [],
      permission: {
        type: (builderSettings.value.permissionType as Models.MenuPermissionType) || 'public',
        roles: builderSettings.value.defaultRoles || []
      }
    }

    // Map Title
    if (source.title && typeof source.title === 'object') {
      newItem.title = { ...initLocalizedField(), ...source.title }
    } else if (typeof source.title === 'string') {
      if (source.type === 'url') {
        const allLocalesTitle: any = {}
        for (const loc of contentLocales.value) {
          allLocalesTitle[loc.code] = source.title
        }
        newItem.title = { ...initLocalizedField(), ...allLocalesTitle }
      } else {
        newItem.title = { ...initLocalizedField(), [contentLocale.value]: source.title }
      }
    }

    // Map URL
    if (source.url && typeof source.url === 'object') {
      newItem.url = { ...initLocalizedField(), ...source.url }
    } else if (typeof source.url === 'string') {
      if (source.type === 'url') {
        const allLocalesUrl: any = {}
        for (const loc of contentLocales.value) {
          allLocalesUrl[loc.code] = source.url
        }
        newItem.url = { ...initLocalizedField(), ...allLocalesUrl }
      } else {
        newItem.url = { ...initLocalizedField(), [contentLocale.value]: source.url }
      }
    }

    // Handle children recursively
    if (source.children && Array.isArray(source.children)) {
      newItem.children = source.children.map((child: any) => mapSourceToMenuItem(child, newItem._id))
    }

    return newItem
  }

  const newItems = items.map(source => mapSourceToMenuItem(source, targetPid))

  if (targetPid) {
    const parentNode = findItemRecursive(localTree.value, targetPid)
    if (parentNode) {
      if (!parentNode.children) parentNode.children = []
      parentNode.children.push(...newItems)
      // Refresh localTree to trigger reactivity update for deep changes
      localTree.value = [...localTree.value]
      // Open parent node to show new children
      nextTick(() => {
        treeMenuRef.value?.openNode(targetPid)
      })
    } else {
      localTree.value = [...localTree.value, ...newItems]
    }
  } else {
    // Append to localTree root
    localTree.value = [...localTree.value, ...newItems]
  }

  toast.add({ title: $t('success.bulk_add', [newItems.length]), color: 'success' })
  isSourcePickerOpen.value = false
}

const onSourceAddAll = () => {
  try {
    const allItems = sourceState.items || []
    const mapped = allItems.map((item: any) => ({
      type: sourceState.params.type,
      refId: item._id,
      url: item.slug,
      title: item.title
    }))

    onSourceAddItems(mapped)
  } catch (e) {
    console.error(e)
    toast.add({ title: $t('error.operation_failed'), color: 'error' })
  }
}

const onTypeChange = (type: string) => {
  // Update internal form type
  itemForm.value.type = type
  itemForm.value.refId = null
  itemForm.value.url = initLocalizedField()
  // Update source params and fetch
  sourceState.params.type = type
  sourceState.params.page = 1
  sourceState.params.search = ''
  sourceState.params.limit = (type.includes('category') || type.includes('tags')) ? 500 : 20
  fetchSourceData()
}
const onSourceSearch = (q: string) => {
  sourceState.params.search = q
  sourceState.params.page = 1
  fetchSourceData()
}
const onSourcePageChange = (page: number) => {
  sourceState.params.page = page
  sourceState.params.cursor = null
  fetchSourceData()
}
const onSourceLoadMore = () => {
  const hasMore = sourceState.nextCursor || sourceState.items.length < sourceState.total
  if (hasMore && !sourceState.loading) {
    if (sourceState.nextCursor) {
      sourceState.params.cursor = sourceState.nextCursor
    } else {
      sourceState.params.page++
    }
    fetchSourceData(false)
  }
}
// Helper functions for localTree manipulation
const findItemRecursive = (items: any[], id: string): any | null => {
  for (const item of items) {
    if (item._id === id) return item
    if (item.children && item.children.length) {
      const found = findItemRecursive(item.children, id)
      if (found) return found
    }
  }
  return null
}
const removeItemRecursive = (items: any[], id: string): boolean => {
  const idx = items.findIndex(i => i._id === id)
  if (idx !== -1) {
    items.splice(idx, 1)
    return true
  }
  for (const item of items) {
    if (item.children && item.children.length) {
      if (removeItemRecursive(item.children, id)) return true
    }
  }
  return false
}
const findItemLocation = (items: any[], id: string, parent: any | null = null): { list: any[], index: number, parentItem: any | null } | null => {
  for (let i = 0; i < items.length; i++) {
    if (items[i]._id === id) {
      return { list: items, index: i, parentItem: parent }
    }
    if (items[i].children && items[i].children.length) {
      const result = findItemLocation(items[i].children, id, items[i])
      if (result) return result
    }
  }
  return null
}
const handleItemSubmit = async () => {
  try {
    const payload = {
      ...itemForm.value,
      isVisible: itemForm.value.isVisible,
      children: [] as any[] // Default children for new item
    }
    if (!payload._id) {
      // Create new temp ID for new items
      payload._id = `temp_${Date.now()}`
    }
    // specific-fix: handle object type pid if model allows it
    const targetPid = typeof payload.pid === 'object' && payload.pid ? (payload.pid as any)._id : payload.pid
    // If updating, preserve existing children from the current localTree state
    const existingItemInTree = findItemRecursive(localTree.value, payload._id)
    if (existingItemInTree && existingItemInTree.children) {
      payload.children = existingItemInTree.children
    }
    // Check if we can update in place
    const location = findItemLocation(localTree.value, payload._id)
    let inserted = false
    if (location) {
      const currentPid = location.parentItem ? location.parentItem._id : null
      // Compare IDs (strict check might fail if types differ, but usually they are strings here)
      const sameParent = currentPid === targetPid || (!currentPid && !targetPid)
      if (sameParent) {
        // Update in place
        // We use splice to trigger reactivity efficiently
        location.list.splice(location.index, 1, payload)
        inserted = true
      } else {
        // Remove from old location
        location.list.splice(location.index, 1)
      }
    }
    // Insert if not already updated in place
    if (!inserted) {
      if (!targetPid) {
        // Add to root
        localTree.value.push(payload)
      } else {
        // Find parent and add to its children
        const parent = findItemRecursive(localTree.value, targetPid as string)
        if (parent) {
          if (!parent.children) parent.children = []
          parent.children.push(payload)
        } else {
          // Fallback: if parent not found (e.g., parent was deleted), add to root
          localTree.value.push(payload)
        }
      }
    }
    // Force reactivity update
    localTree.value = [...localTree.value]
    // If we added a child, make sure parent is expanded
    if (targetPid) {
      nextTick(() => {
        treeMenuRef.value?.openNode(targetPid)
      })
    }
    resetForm()
    isFormOpen.value = false
  } catch (err: any) {
    console.error('Error handling item submit locally:', err)
  }
}
const deleteItem = (item: Models.MenuItem) => {
  itemToDelete.value = item
  isDeleteModalOpen.value = true
}
const confirmDelete = async () => {
  if (!itemToDelete.value) return
  // Remove from local tree
  removeItemRecursive(localTree.value, itemToDelete.value._id)

  // Force reactivity update for the tree component
  localTree.value = [...localTree.value]

  if (editingItem.value?._id === itemToDelete.value._id) {
    resetForm()
  }
  isDeleteModalOpen.value = false
  itemToDelete.value = null
}
const deleteSelected = () => {
  if (selectedKeys.value.size === 0) return
  isBulkDeleteModalOpen.value = true
}
const confirmBulkDelete = async () => {
  if (selectedKeys.value.size === 0) return

  const idsToRemove = Array.from(selectedKeys.value)

  idsToRemove.forEach(id => {
    removeItemRecursive(localTree.value, id)
    if (editingItem.value?._id === id) {
      resetForm()
    }
  })

  // Force reactivity update
  localTree.value = [...localTree.value]
  selectedKeys.value.clear()
  isBulkDeleteModalOpen.value = false

  toast.add({ title: $t('success.bulk_delete', [idsToRemove.length]), color: 'success' })
}
const onToggleVisibility = async (item: any) => {
  // Toggle locally. The 'item' object passed here is a direct reference from localTree.
  item.isVisible = item.isVisible === false ? true : false
  item.isActive = item.isVisible // Keep isActive in sync with isVisible
}
// Tree Update: Dnd
const onTreeUpdate = (newTree: any[]) => {
  localTree.value = newTree
}
const confirmRestore = async () => {
  await fetchMenu(menuId)
  isRestoreModalOpen.value = false
}
const saveMenuStructure = async () => {
  // Flatten tree to send to API
  // This function now needs to send ALL item data, not just _id, pid, sort.
  const flatten = (items: any[], pid: string | null = null, acc: any[] = []) => {
    let sortCounter = 0
    for (const item of items) {
      sortCounter++
      // Clone item and extract children to avoid circular references and send flat data
      const { children, ...rest } = item
      acc.push({
        ...rest, // Include all properties of the item
        pid: pid,
        sort: sortCounter
      })
      if (item.children && item.children.length) {
        flatten(item.children, item._id, acc)
      }
    }
    return acc
  }
  const flattenedItems = flatten(localTree.value)
  await updateMenuStructure(menuId, flattenedItems)
}
// Tree Refs and States
const treeMenuRef = ref<any>(null)
const selectedKeys = ref<Set<string>>(new Set()) // Store selected IDs
const isAllExpanded = ref(false)
// Toggle Expand All
const toggleExpandAll = () => {
  if (isAllExpanded.value) {
    treeMenuRef.value?.collapseAll()
    isAllExpanded.value = false
  } else {
    treeMenuRef.value?.expandAll()
    isAllExpanded.value = true
  }
}
// Select All Helpers
const getAllIds = (items: any[], acc: string[] = []) => {
  for (const item of items) {
    acc.push(item._id)
    if (item.children && item.children.length) {
      getAllIds(item.children, acc)
    }
  }
  return acc
}
const isAllSelected = computed(() => {
  if (!localTree.value.length) return false
  const allIds = getAllIds(localTree.value)
  if (allIds.length === 0) return false
  return allIds.every(id => selectedKeys.value.has(id))
})
const toggleSelectAll = () => {
  const allIds = getAllIds(localTree.value)
  if (isAllSelected.value) {
    selectedKeys.value.clear()
  } else {
    allIds.forEach(id => selectedKeys.value.add(id))
  }
}
const onNodeSelect = ({ node, isSelected }: { node: any, isSelected: boolean }) => {
  if (isSelected) {
    selectedKeys.value.add(node._id)
  } else {
    selectedKeys.value.delete(node._id)
  }
}
const { getDropdownItems: getDropdownItemsBase } = useResourceActions({
  onView: (item) => {
    const typeMap: Record<string, string> = {
      post: 'posts',
      page: 'pages',
      product: 'products',
      post_category: 'categories',
      page_category: 'categories',
      product_category: 'categories',
      tags: 'tags'
    }
    const resource = typeMap[item.type]
    const id = typeof item.refId === 'object' ? item.refId?._id : item.refId
    if (resource && id) {
      window.open(localePath(`/content/${resource}/${id}`), '_blank')
    } else if (item.type === 'url' && item.url) {
      const url = getLocalizedValue(item.url)
      if (url) {
        if (url.startsWith('/')) {
          window.open(localeWebsiteUrl(url), '_blank')
        } else if (url.startsWith('http')) {
          window.open(url, '_blank')
        }
      }
    }
  },
  onEdit: (item) => openEdit(item),
  onAdd: (item) => openAdd(item._id),
  onTrash: (item) => deleteItem(item)
}, { permissionResource: '/settings/menu', url: 'url' })

const getDropdownItems = (node: any) => {
  const items = getDropdownItemsBase(node)
  // Insert Visibility at start
  const visibilityGroup = [{
    label: node.isVisible !== false ? $t('common.invisible') : $t('common.visible'),
    icon: node.isVisible !== false ? 'i-lucide-eye-off' : 'i-lucide-eye',
    onClick: () => onToggleVisibility(node)
  }] as any
  items.unshift(visibilityGroup)
  return items
}
const isSettingsOpen = ref(false)
</script>

<template>
  <!-- Sticky header -->
  <div
    class="sticky top-0 z-30 py-3 sm:py-5 backdrop-blur-md bg-white/10 dark:bg-gray-900/10 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 min-w-0">
      <UButton :to="localePath('/settings/menu')" color="neutral" variant="link" icon="i-lucide-arrow-left"
        class="-ml-2" />
      <div class="flex flex-col min-w-0">
        <h1
          class="text-lg md:text-xl font-bold tracking-tight uppercase italic text-primary flex flex-wrap flex-col md:flex-row items-start md:items-center gap-1 md:gap-2 mb-2 md:mb-0">
          {{ getLocalizedValue(currentMenu?.title) || $t('menu.structure') }}
          <div class="flex items-center gap-2">
            <UKbd v-if="currentMenu?.slug" size="sm" class="font-normal opacity-50 uppercase tracking-tighter">
              {{ getLocalizedValue(currentMenu?.slug) }}
            </UKbd>
            <UBadge v-if="currentMenu?.position" :label="currentMenu.position" size="xs" variant="subtle"
              color="neutral" class="uppercase" />
          </div>
        </h1>
        <p class="text-xs md:text-sm text-gray-500 font-normal leading-tight">
          {{ $t('menu.drag_drop_desc') }}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <!-- Unified Configuration Popover (Desktop & Mobile) -->
      <UPopover :ui="{ content: 'p-4 min-w-[240px]' }">
        <UButton icon="i-lucide-settings-2" color="neutral" variant="ghost" />
        <template #content>
          <div class="flex flex-col gap-4">
            <!-- Language Section -->
            <LazySharedLanguageSelector class="w-full" />

            <div class="h-px bg-gray-100 dark:bg-gray-800" />

            <!-- Configuration Actions -->
            <div class="flex flex-col gap-2">
              <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                {{ $t('common.configuration') }}
              </span>
              <UButton block icon="i-lucide-settings" color="secondary" variant="soft" :label="$t('common.settings')"
                @click="isSettingsOpen = true" />
              <!-- Show Restore in Popover only on Mobile (since it's already on Desktop) -->
              <UButton block color="neutral" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
                @click="isRestoreModalOpen = true" />
            </div>
          </div>
        </template>
      </UPopover>
      <!-- Desktop Primary Actions -->
      <div class="hidden md:flex items-center gap-2">
        <UButton icon="i-lucide-cloud-check" color="primary" variant="soft" :label="$t('menu.save_structure')"
          :loading="loading.action" @click="saveMenuStructure" />
      </div>
    </div>
  </div>

  <!-- 2-Column Layout -->
  <div class="flex-1 grid grid-cols-11 gap-3 md:gap-6 pb-20 md:pb-5 overflow-y-auto relative">
    <!-- Col 1: Picker (Left) -->
    <div class="hidden md:flex md:col-span-5 lg:col-span-5 overflow-hidden md:h-full flex-col">
      <LazySystemMenuSourcePicker :items="sourceState.items" :loading="sourceState.loading" :total="sourceState.total"
        :next-cursor="sourceState.nextCursor" :type="sourceState.params.type" @select="onSourceSelect"
        @add-items="onSourceAddItems" @add-all="onSourceAddAll" @change-type="onTypeChange" @search="onSourceSearch"
        @page-change="onSourcePageChange" @load-more="onSourceLoadMore" class="flex-1 overflow-y-auto" />
    </div>
    <!-- Col 2: Tree (Right) -->
    <div
      class="col-span-12 md:col-span-6 lg:col-span-6 flex flex-col rounded-lg border border-gray-200 dark:border-gray-800 overflow-hidden">
      <!-- Tree Header -->
      <div
        class="py-3 px-3 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
        <div class="font-semibold text-gray-700 dark:text-gray-200">
          {{ localTree.length }} {{ $t('menu.items') }}
        </div>
        <div class="flex items-center gap-1">
          <!-- Select All Checkbox or Button -->
          <UTooltip :text="isAllSelected ? $t('common.deselect_all') : $t('common.select_all')">
            <UButton :icon="isAllSelected ? 'i-lucide-check-square' : 'i-lucide-square'" variant="ghost"
              :color="isAllSelected ? 'primary' : 'neutral'" size="sm" @click="toggleSelectAll" />
          </UTooltip>
          <UTooltip v-if="selectedKeys.size > 0" :text="$t('common.delete_selected')" key="bulk-delete"
            class="hidden md:flex">
            <UChip :text="selectedKeys.size" color="error" key="bulk-delete-mobile"
              :ui="{ base: 'text-white w-4 h-4' }">
              <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="sm" @click="deleteSelected" />
            </UChip>
          </UTooltip>
          <UTooltip :text="isAllExpanded ? $t('common.collapse_all') : $t('common.expand_all')">
            <UButton :icon="isAllExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'" variant="ghost"
              color="neutral" size="sm" @click="toggleExpandAll" />
          </UTooltip>
          <!-- Divider -->
          <div class="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-1"></div>
          <!-- <UTooltip :text="$t('menu.add_from_source')" class="hidden md:flex">
            <UButton icon="i-lucide-layout-list" color="primary" variant="ghost" icon-class="w-5 h-5"
              @click="isSourcePickerOpen = true" />
          </UTooltip> -->
          <UTooltip :text="$t('menu.add_new_item')">
            <UButton icon="i-lucide-plus" color="primary" variant="soft" @click="openAdd(null)" />
          </UTooltip>
        </div>
      </div>
      <!-- Tree Content -->
      <div class="flex-1 p-4 overflow-y-auto">
        <!-- <MenuNestedList v-if="localTree.length" ref="nestedListRef" v-model="localTree"
            @update:modelValue="onTreeUpdate" @edit="openEdit" @delete="deleteItem" @add-child="openAdd"
            @toggle-visibility="onToggleVisibility" />
          <UEmpty v-else icon="i-lucide-tags" :title="$t('menu.no_items')" :description="$t('common.no_data_desc')"
            :ui="{ root: 'ring-0' }" :actions="[{
              label: $t('common.refresh'),
              onClick: () => fetchMenu(menuId),
              variant: 'soft',
              loading: loading.detail
            }]" /> -->
        <LazySharedHeTreeMenu ref="treeMenuRef" v-model="localTree" :selected-keys="selectedKeys"
          :field-names="{ id: '_id', label: 'title', children: 'children' }" default-icon="i-lucide-link"
          :action-options="getDropdownItems" @node:click="openEdit" @node:select="onNodeSelect" class="gap-5"
          class-node="">
          <template #title="{ node }">
            <span :class="{ 'opacity-50': !node.isVisible }" class="truncate font-medium text-sm">
              {{ getLocalizedValue(node.title) }}
            </span>
          </template>
          <template #description="{ node }">
            <div class="mt-0.5 flex items-center gap-1">
              <UBadge :label="getOptionTitle('menu_link_type', node.type)" size="xs" color="secondary" variant="subtle"
                :class="['text-[10px] px-1 py-0 h-4', !node.isVisible ? 'opacity-50' : '']" />
              <UBadge v-if="!node.isVisible" :label="$t('common.hidden')" size="xs" color="warning" variant="subtle"
                class="text-[10px] px-1 py-0 h-4 opacity-80" />
            </div>
          </template>
          <template #actions="{ node }">
            <UDropdownMenu :items="getDropdownItems(node)">
              <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
            </UDropdownMenu>
          </template>
        </LazySharedHeTreeMenu>
      </div>
    </div>
  </div>

  <!-- Absolute Footer (Glassmorphism) for mobile -->
  <div
    class="md:hidden absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4 z-20">
    <div class="flex items-center gap-2">
      <div class="flex items-center gap-1">
        <!-- <span class="text-[10px] text-gray-500 font-bold uppercase tracking-wider leading-none mb-0.5">
            {{  $t('menu.items') }}
            </span> -->
        <UIcon name="i-lucide-share-2" class="text-gray-500" />
        <span class="text-sm font-bold leading-none">{{ localTree.length }}</span>
      </div>
      <div class="w-px h-8 bg-gray-200 dark:bg-gray-800 mx-1" />
      <UButton icon="i-lucide-rotate-ccw" color="neutral" variant="soft" @click="isRestoreModalOpen = true" />
      <UButton icon="i-lucide-layout-list" color="secondary" variant="soft" :label="$t('menu.source')"
        @click="isSourcePickerOpen = true" />
      <UChip v-if="selectedKeys.size > 0" :text="selectedKeys.size" color="error" key="bulk-delete-mobile"
        :ui="{ base: 'text-white w-4 h-4' }">
        <UButton icon="i-lucide-trash-2" color="error" variant="soft" @click="deleteSelected" />
      </UChip>
    </div>
    <div class="flex items-center gap-2">
      <UButton icon="i-lucide-cloud-check" color="primary" variant="soft" :label="$t('menu.save_structure')"
        :loading="loading.action" @click="saveMenuStructure" />
    </div>
  </div>

  <!-- Source Picker Slideover (Mobile) -->
  <LazyBaseResponsiveSlideover v-model:open="isSourcePickerOpen" :title="$t('menu.add_from_source')"
    :ui="{ body: 'p-0 flex flex-col' }">
    <template #body>
      <LazySystemMenuSourcePicker :items="sourceState.items" :loading="sourceState.loading" :total="sourceState.total"
        :next-cursor="sourceState.nextCursor" :type="sourceState.params.type" @select="onSourceSelect"
        @add-items="onSourceAddItems" @add-all="onSourceAddAll" @change-type="onTypeChange" @search="onSourceSearch"
        @page-change="onSourcePageChange" @load-more="onSourceLoadMore" class="flex-1 h-full border-none" />
    </template>
  </LazyBaseResponsiveSlideover>
  <!-- Slideover Form -->
  <LazyBaseResponsiveSlideover v-model:open="isFormOpen"
    :title="editingItem ? $t('menu.edit_item') : $t('menu.add_new_item')"
    :description="editingItem ? getLocalizedValue(itemForm.title) : $t('menu.add_new_item_description')">
    <template #body>
      <LazySystemMenuItemForm ref="formRef" v-model="itemForm" :parents="availableParents" @submit="handleItemSubmit"
        @cancel="isFormOpen = false" />
    </template>
    <template #footer>
      <!-- <UCheckbox v-model="itemForm.isVisible" :label="$t('common.active')" /> -->
      <!-- <UButton color="neutral" variant="ghost" @click="$emit('cancel')">{{ $t('common.cancel') }}</UButton> -->
      <UButton type="submit" color="primary" variant="soft" :loading="loading.action" @click="formRef?.submit()">
        {{ editingItem ? $t('common.update') : $t('common.add_new') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>
  <!-- Settings Modal -->
  <LazySystemMenuSettings v-model="isSettingsOpen" />
  <!-- Delete Confirmation Modal -->
  <LazyBaseConfirmModal v-if="isDeleteModalOpen" v-model="isDeleteModalOpen" :title="$t('confirm.permanent_title')"
    :description="$t('confirm.permanent_desc_name', [getLocalizedValue(itemToDelete?.title)])"
    :confirm-label="$t('confirm.permanent_action')" :cancel-label="$t('common.cancel')" color="error"
    :loading="loading.action" @confirm="confirmDelete" @cancel="isDeleteModalOpen = false" />
  <!-- Restore Confirmation Modal -->
  <LazyBaseConfirmModal v-if="isRestoreModalOpen" v-model="isRestoreModalOpen" :title="$t('confirm.restore_title')"
    :description="$t('confirm.restore_desc')" :confirm-label="$t('confirm.restore_action')"
    :cancel-label="$t('common.cancel')" color="warning" :loading="loading.action" @confirm="confirmRestore"
    @cancel="isRestoreModalOpen = false" />
  <!-- Bulk Delete Confirmation Modal -->
  <LazyBaseConfirmModal v-if="isBulkDeleteModalOpen" v-model="isBulkDeleteModalOpen" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc_count', [selectedKeys.size])" :confirm-label="$t('confirm.delete_action')"
    :cancel-label="$t('common.cancel')" color="error" :loading="loading.action" @confirm="confirmBulkDelete"
    @cancel="isBulkDeleteModalOpen = false" />
</template>
