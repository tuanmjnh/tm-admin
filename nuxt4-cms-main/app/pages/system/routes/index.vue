<script setup lang="ts">
const toast = useToast()
const { treeRoutes, routes, loading, fetchAdminRoutes, saveRoute, updateRouteOrder } = useSystemRoute()
const { refresh } = await useAsyncData('admin-system-routes', () => fetchAdminRoutes())
const { currentRights } = usePermission()
const { t } = useI18n()

// Local mutable tree for SortableJS
const routeTree = ref<any[]>([])
const treeRef = ref()
const selectedRoutes = ref<Set<string>>(new Set()) // For checkbox placeholder

const onTreeDrop = () => {
  saveOrder(routeTree.value)
}

watch(treeRoutes, (newVal) => {
  if (newVal) routeTree.value = JSON.parse(JSON.stringify(newVal))
}, { deep: true, immediate: true })

// Form State
const showModal = ref(false)
const editingItem = ref<any>(null)
const formComponent = ref()
const form = ref({
  _id: undefined as string | undefined,
  name: '',
  label: '',
  path: '',
  icon: '',
  sort: 0,
  isVisible: true,
  parent: undefined as string | undefined,
  permissions: [] as string[]
})
const flatRoutes = computed(() => routes.value)

// Actions
const openCreateModal = () => {
  editingItem.value = null
  form.value = {
    _id: undefined,
    name: '',
    label: '',
    path: '',
    icon: '',
    sort: 0,
    isVisible: true,
    parent: undefined,
    permissions: []
  }
  showModal.value = true
}

const openEditModal = (item: any) => {
  editingItem.value = item
  form.value = {
    _id: item._id,
    name: item.name,
    label: item.label,
    path: item.path,
    icon: item.icon,
    sort: item.sort,
    isVisible: item.isVisible,
    parent: typeof item.parent === 'object' ? item.parent?._id : item.parent,
    permissions: item.permissions || []
  }
  showModal.value = true
}

const handleFormSubmit = async () => {
  try {
    await saveRoute(form.value)
    toast.add({ title: editingItem.value ? $t('system.route_updated') : $t('system.route_created'), color: 'success' })
    showModal.value = false
  } catch (e: any) {
    toast.add({ title: $t('system.route_error'), description: e.message, color: 'error' })
  }
}

const triggerSubmit = () => {
  formComponent.value?.submit()
}

// Tree Actions
const saveOrder = async (tree: any[]) => {
  const updates: any[] = []
  const processNode = (node: any, parentId: string | null, index: number) => {
    updates.push({
      _id: node._id,
      parent: parentId,
      sort: index + 1
    })
    if (node.children)
      node.children.forEach((child: any, i: number) => processNode(child, node._id, i))
  }

  tree.forEach((node, i) => processNode(node, null, i))

  try {
    await updateRouteOrder(updates)
    toast.add({ title: $t('system.order_updated'), color: 'success' })
  } catch (error: any) {
    toast.add({ title: $t('system.order_error'), description: error.message, color: 'error' })
  }
}

const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const openHistory = (item: any) => {
  historyId.value = item._id || item.id
  showHistory.value = true
}

// Confirm State
const confirmModal = reactive({
  open: false,
  item: null as any,
  loading: false
})

// Search
const searchQuery = ref('')
const toggleVisibility = (item: any) => {
  confirmModal.item = item
  confirmModal.open = true
}

const onConfirmToggle = async () => {
  if (!confirmModal.item) return
  confirmModal.loading = true
  const item = confirmModal.item
  try {
    await saveRoute({ ...item, isVisible: !item.isVisible, parent: typeof item.parent === 'object' ? item.parent?._id : item.parent })
    toast.add({ title: $t('success.toggle'), color: 'success' })
    confirmModal.open = false
  } catch (error: any) {
    toast.add({ title: $t('error.operation_failed'), description: error.message, color: 'error' })
  } finally {
    confirmModal.loading = false
    confirmModal.item = null
  }
}

const onNodeSelect = ({ node, isSelected }: { node: any, isSelected: boolean }) => {
  if (isSelected) {
    selectedRoutes.value.add(node._id)
  } else {
    selectedRoutes.value.delete(node._id)
  }
}

const filteredRouteTree = computed(() => {
  if (!searchQuery.value) return routeTree.value

  const normalize = (str: string) => {
    return str
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
  }

  const query = normalize(searchQuery.value)

  const filter = (nodes: any[]): any[] => {
    return nodes.reduce((acc, node) => {
      // Localized Label
      const labelText = t(`route.${node.label.toLowerCase()}`) || node.label

      const match =
        normalize(labelText).includes(query) ||
        normalize(node.name || '').includes(query) ||
        normalize(node.path || '').includes(query)

      const children = node.children ? filter(node.children) : []

      if (match || children.length > 0) {
        acc.push({ ...node, children })
      }
      return acc
    }, [])
  }

  return filter(routeTree.value)
})

const getDropdownItems = (item: any) => {
  const items = []

  // Group 1: Modification
  const modifyGroup = []
  if (currentRights.value.edit) {
    modifyGroup.push({
      label: $t('common.edit'),
      icon: 'i-lucide-pencil',
      onClick: () => openEditModal(item)
    })

    modifyGroup.push({
      label: item.isVisible ? $t('common.invisible') : $t('common.visible'),
      icon: item.isVisible ? 'i-lucide-eye-off' : 'i-lucide-eye',
      onClick: () => toggleVisibility(item)
    })
  }
  if (modifyGroup.length) items.push(modifyGroup)

  // Group 2: History
  if (currentRights.value.history) {
    items.push([{
      label: $t('common.revision_history'),
      icon: 'i-lucide-history',
      ui: { itemLeadingIcon: 'text-secondary' },
      onClick: () => openHistory(item)
    }])
  }

  return items
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('system.routes_title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('system.routes_desc') }}
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        class="hidden md:flex" @click="openCreateModal">
      </UButton>
    </div>
  </div>

  <!-- Filters & Actions -->
  <div class="flex items-center gap-2">
    <UInput v-model="searchQuery" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="searchQuery?.length" #trailing>
        <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
          @click="searchQuery = ''" />
      </template>
    </UInput>
    <div class="flex items-center gap-1">
      <UTooltip :text="$t('common.toggle_all')">
        <UButton :icon="treeRef?.isAllExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'" variant="soft"
          color="secondary" @click="treeRef?.toggleAll()" />
      </UTooltip>
    </div>
  </div>
  <ClientOnly>
    <div v-if="routeTree.length === 0" class="text-center py-8 text-gray-500">
      <UEmpty size="xl" icon="i-lucide-bell" :title="$t('common.no_data')" :description="$t('common.no_data_desc')"
        :actions="[
          {
            icon: 'i-lucide-refresh-cw',
            label: $t('common.refresh'),
            color: 'neutral',
            variant: 'subtle',
            onClick: () => { fetchAdminRoutes(true) }
          }
        ]" />
    </div>
    <div v-else class="overflow-auto custom-scrollbar pr-2 h-[calc(100vh-200px)]">
      <LazySharedHeTreeMenu ref="treeRef" :model-value="filteredRouteTree"
        @update:model-value="(val) => !searchQuery && (routeTree = val)"
        :field-names="{ id: '_id', label: 'label', children: 'children' }" :selected-keys="selectedRoutes"
        :default-expand-all="!!searchQuery" :draggable="!searchQuery" :action-options="getDropdownItems"
        @node:select="onNodeSelect" @node:drop="onTreeDrop"
        @node:click="(node) => currentRights.edit && openEditModal(node)">
        <template #title="{ node }">
          <div class="flex flex-col">
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium">{{ $t(`route.${node.label.toLowerCase()}`) || node.name }}</span>
              <UBadge v-if="node.isVisible === false" color="warning" size="xs" variant="subtle">
                {{ $t('common.hidden') }}
              </UBadge>
            </div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-xs text-gray-500 font-mono">{{ node.path }}</span>
              <span v-if="node.permissions?.length"
                class="text-[10px] bg-gray-100 dark:bg-gray-800 text-gray-400 px-1 rounded border border-gray-200 dark:border-gray-700">
                {{ node.permissions.length }}
              </span>
            </div>
          </div>
        </template>

        <template #actions="{ node }">
          <UDropdownMenu :items="getDropdownItems(node)">
            <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
          </UDropdownMenu>
        </template>
      </LazySharedHeTreeMenu>
    </div>
    <template #fallback>
      <div class="space-y-2">
        <USkeleton v-for="i in 5" :key="i" class="h-12 w-full" />
      </div>
    </template>
  </ClientOnly>
  <LazyBaseResponsiveSlideover v-model:open="showModal"
    :title="editingItem ? $t('system.edit_route') : $t('system.add_route')" :loading="loading" icon="i-lucide-route">
    <template #body>
      <LazySystemRoutesMainForm ref="formComponent" v-model="form" :flat-routes="flatRoutes"
        @submit="handleFormSubmit" />
    </template>
    <template #footer>
      <div class="flex items-center justify-between w-full h-full">
        <UButton v-if="editingItem && currentRights.history" color="secondary" variant="ghost" icon="i-lucide-history"
          :label="$t('common.history')" @click="showHistory = true" />
        <div class="flex items-center gap-2">
          <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showModal = false" />
          <UButton color="primary" variant="soft" @click="triggerSubmit" :loading="loading">
            {{ editingItem ? $t('common.update') : $t('common.add_new') }}
          </UButton>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
  <LazyBaseConfirmModal v-if="confirmModal.item" v-model="confirmModal.open"
    :color="confirmModal?.item?.isVisible ? 'warning' : 'info'" :title="$t('confirm.title')"
    :description="confirmModal.item ? $t('settings.toggle_confirm', { action: confirmModal.item.isVisible ? $t('common.hidden') : $t('common.visibility'), name: $t(`route.${confirmModal.item.label.toLowerCase()}`) }) : ''"
    :confirm-label="$t('common.confirm')" :cancel-label="$t('common.cancel')" :loading="confirmModal.loading"
    @confirm="onConfirmToggle" @cancel="confirmModal.item = null" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/system/routes/${historyId}/history`" />

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute -bottom-1 left-0 right-0 z-50 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium">
      <!-- <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span> -->
      <span>{{ routes.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading" class="flex items-center gap-1.5 text-primary-500 ml-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="routes.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>
    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-4 md:hidden">
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        class="w-full sm:w-auto justify-center" @click="openCreateModal" />
    </div>
  </div>
</template>
