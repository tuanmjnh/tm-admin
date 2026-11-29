<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const { getLocalizedValue } = useContentLocale()
const { formatDate } = useDateTime()
const { currentRights } = usePermission()
const localePath = useLocalePath()
const { editMode } = useDashboard()
const {
  loading,
  pages,
  pagesTree,
  fetchPages,
  toggleTrashPage,
  deletePage,
  updateOrder,
  exportData
} = useAdminPage()
const { setDuplicateData } = useDuplicateData()

const filter = reactive({
  search: '',
  status: [],
  isDeleted: false
})
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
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

const openHistory = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const showConfirmModal = ref(false)
const itemsSelected = ref<any[]>([])

const confirmAction = (type: 'trash' | 'restore' | 'delete', items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const onNodeSelect = ({ node, isSelected }: { node: any, isSelected: boolean }) => {
  if (isSelected) {
    if (!itemsSelected.value.some(i => i._id === node._id)) {
      itemsSelected.value.push(node)
    }
  } else {
    itemsSelected.value = itemsSelected.value.filter(i => i._id !== node._id)
  }
}

const isFiltered = computed(() => filter.search || filter.status?.length > 0)

// Tree State
const treeRef = ref()
const localTreeData = ref<any[]>([])

const localizedTree = computed(() => {
  const traverse = (nodes: any[]): any[] => {
    return nodes.map(node => ({
      ...node,
      label: getLocalizedValue(node.title),
      children: node.children ? traverse(node.children) : []
    }))
  }
  if (filter.isDeleted || isFiltered.value) {
    return traverse(pages.value)
  }
  return traverse(pagesTree.value)
})

watch(localizedTree, (val) => {
  localTreeData.value = JSON.parse(JSON.stringify(val))
}, { immediate: true })

const saveOrder = async () => {
  const updates = getTreeChanges(localTreeData.value, pages.value, { id: '_id', pid: 'parent', sort: 'sort', children: 'children' })
  if (updates.length > 0) await updateOrder(updates)
}

const getFetchParams = () => ({
  q: filter.search,
  status: filter.status?.length ? filter.status : undefined,
  isDeleted: filter.isDeleted
})

const { t } = useI18n()
const handleExportCsv = () => exportData('csv', getFetchParams())
const handleExportJson = () => exportData('json', getFetchParams())

const dataActions = computed(() => {
  const actions: any[][] = []

  if (currentRights.value.import) {
    actions.push([
      {
        label: t('common.import'),
        icon: 'i-lucide-arrow-up-from-line',
        onSelect: () => navigateTo(localePath({ path: '/system/import', query: { target: 'pages' } }))
      }
    ])
  }

  if (currentRights.value.export) {
    actions.push([
      {
        label: t('common.export_csv'),
        icon: 'i-lucide-file-spreadsheet',
        onSelect: handleExportCsv
      },
      {
        label: t('common.export_json'),
        icon: 'i-lucide-file-json',
        onSelect: handleExportJson
      }
    ])
  }

  return actions
})

const refresh = async () => {
  await fetchPages(getFetchParams(), true)
}

onMounted(async () => {
  await refresh()
})

watch([() => filter.isDeleted, () => filter.status], () => {
  refresh()
})

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  refresh()
}, 500)

const openPreviewModal = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  try {
    const ids = itemsSelected.value.map(item => item._id)
    if (actionType.value === 'trash') await toggleTrashPage(ids, true)
    else if (actionType.value === 'restore') await toggleTrashPage(ids, false)
    else if (actionType.value === 'delete') await deletePage(ids)
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'
  }
}

const handleItemCreate = () => {
  const path = localePath(`/content/pages/create`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const handleItemEdit = (item: any) => {
  const path = localePath(`/content/pages/${item._id}/edit`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const { getDropdownItems } = useResourceActions({
  onView: (item) => window.open(localePath(`/content/pages/${item._id}`), '_blank'),
  onDetails: (item) => openDetails(item),
  onQuickEdit: (item) => openQuickEdit(item),
  onEdit: (item) => handleItemEdit(item),
  onAdd: async (item) => {
    setDuplicateData({ parent: item._id } as any)
    await navigateTo(localePath('/content/pages/create'))
  },
  onCopy: async (item) => {
    setDuplicateData(item)
    await navigateTo(localePath('/content/pages/create'))
  },
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted), url: 'slug' })
</script>

<template>
  <!-- header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('content.pages_list') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('content.pages_desc') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3 pr-3">
      <template v-if="itemsSelected?.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            @click="confirmAction('trash', itemsSelected)">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            @click="confirmAction('restore', itemsSelected)">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="$t('common.permanent')"
            @click="confirmAction('delete', itemsSelected)">
          </UButton>
        </UChip>
      </template>
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UTooltip :text="$t('common.import_export')">
          <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
        </UTooltip>
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" variant="soft" @click="() => handleItemCreate()"
        icon="i-lucide-plus" :label="`${$t('common.create')}`" :disabled="loading.list">
      </UButton>
    </div>
  </div>
  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template #trailing>
        <div class="flex items-center gap-1">
          <UTooltip v-if="filter.search?.length" :text="$t('common.clear')">
            <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
              @click="handleSearch('')" />
          </UTooltip>
        </div>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('common.status_publish')">
            <USelectMenu v-model="filter.status" multiple :items="[
              { label: $t('common.published'), value: 'published' },
              { label: $t('common.draft'), value: 'draft' },
              { label: $t('common.scheduled'), value: 'scheduled' },
              { label: $t('common.archived'), value: 'archived' }
            ]" :placeholder="$t('common.status')" label-key="label" value-key="value"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
              @change="refresh">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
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

    <UTooltip v-if="!filter.isDeleted"
      :text="treeRef?.isAllExpanded ? $t('common.collapse_all') : $t('common.expand_all')">
      <UButton :icon="treeRef?.isAllExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'" variant="soft"
        color="primary" @click="treeRef?.toggleAll()" />
    </UTooltip>
  </div>
  <div v-if="loading.list && pages.length === 0" class="space-y-2 p-4">
    <USkeleton v-for="i in 5" :key="i" class="h-12 w-full" />
  </div>
  <!-- Tree View -->
  <div v-else class="flex-1 flex flex-col min-h-0 relative">
    <div v-if="!localTreeData.length" class="text-center py-8 text-gray-500">
      <UEmpty size="xl" icon="i-lucide-file-text" :title="$t('common.no_data')" />
    </div>
    <div v-else class="flex-1 overflow-y-auto">
      <LazySharedHeTreeMenu ref="treeRef" v-model="localTreeData"
        :field-names="{ id: '_id', label: 'label', children: 'children' }" class="p-1"
        :selected-keys="itemsSelected.map(i => i._id)" :action-options="getDropdownItems" @node:select="onNodeSelect"
        @node:after-drop="saveOrder" @node:click="openDetails">
        <template #icon="{ node }">
          <UAvatar v-if="node.thumbnail" :src="getImage(node.thumbnail)" :alt="node.label" size="2xs"
            class="cursor-zoom-in" @click.stop="openPreviewModal(node.thumbnail)" />
          <UAvatar v-else-if="node.image" :src="getImage(node.image)" :alt="node.label" size="2xs"
            class="cursor-zoom-in" @click.stop="openPreviewModal(node.image)" />
          <UIcon v-else name="i-lucide-file-text" class="w-4 h-4 text-gray-400" />
        </template>
        <template #title="{ node }">
          <div class="flex items-center gap-2 min-w-0 flex-1" @click.stop="openDetails(node)">
            <span v-if="node.label"
              class="text-sm font-medium text-gray-700 dark:text-gray-200 truncate flex-1 min-w-0">
              {{ node.label }}
            </span>
            <span v-else class="text-sm font-medium text-yellow-500 truncate flex-1 min-w-0">
              {{ $t('common.no_title') }}
            </span>
            <span v-if="!node.label" class="iconify i-lucide:info shrink-0 size-4 text-yellow-500" aria-hidden="true" />
          </div>
        </template>

        <template #right-text="{ node }">
          <div class="flex items-center gap-2 sm:gap-4 mr-1 sm:mr-2 shrink-0">
            <!-- Status -->
            <UBadge :color="getStatusColor(node.status)" variant="soft" size="sm"
              class="hidden lg:flex shrink-0 scale-90 sm:scale-100">
              {{ $t(`common.${node.status}`) }}
            </UBadge>
            <!-- Desktop Author / Date -->
            <div class="hidden lg:flex items-center gap-2 shrink-0">
              <div class="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 truncate">
                <UAvatar :src="getImage(node.author?.avatar)" :alt="node.author?.name" size="2xs" />
                <span class="text-xs truncate">{{ node.author?.name }}</span>
              </div>
              <div v-if="node.publishedAt" class="flex items-center justify-end gap-1 min-w-[100px] text-primary">
                <UIcon name="i-lucide-send-horizonal" class="size-3" />
                <span class="text-xs text-gray-600 dark:text-gray-300 text-right">
                  {{ formatDate(node.publishedAt) }}
                </span>
              </div>
              <div v-else class="flex items-center justify-end gap-1 text-gray-600 dark:text-gray-300 min-w-[80px]">
                <UIcon name="i-lucide-calendar-plus" class="size-3" />
                <span class="text-xs">
                  {{ formatDate(node.createdAt) }}
                </span>
              </div>
            </div>
          </div>
        </template>
        <template #description="{ node }">
          <div class="text-xs text-gray-500 truncate mt-0.5 opacity-80">
            /{{ getLocalizedValue(node.slug) || '-' }}
          </div>
        </template>

        <template #mobile-extra="{ node }">
          <div class="flex flex-col items-center w-full gap-2 py-0.5">
            <!-- Row 1: Creator, Date & Status -->
            <div class="flex items-center justify-between gap-2 w-full text-[10px]">
              <div class="flex items-center gap-1 text-gray-500">
                <UAvatar :src="getImage(node.author?.avatar)" :alt="node.author?.name" size="2xs" class="size-4" />
                <span class="font-medium text-gray-600 dark:text-gray-300 truncate max-w-[80px]">
                  {{ node.author?.name }}
                </span>
              </div>
              <div class="flex items-center gap-1 text-gray-600 dark:text-gray-300">
                <UIcon name="i-lucide-calendar-plus" class="size-3 opacity-70" />
                <span>{{ formatDate(node.createdAt) }}</span>
              </div>
            </div>
            <!-- Row 2: Published At -->
            <div class="flex items-center justify-between w-full">
              <!-- Status badge -->
              <UBadge :color="getStatusColor(node.status)" variant="soft" size="sm"
                class="shrink-0 scale-90 origin-right">
                {{ $t(`common.${node.status}`) }}
              </UBadge>
              <div v-if="node.publishedAt" class="flex items-center gap-1 text-[10px] font-medium ml-6">
                <UIcon name="i-lucide-send-horizonal" class="size-3 text-primary-500" />
                <span class="text-gray-600 dark:text-gray-300">
                  {{ formatDate(node.publishedAt) }}
                </span>
              </div>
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
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ pages.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="pages.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-4 md:hidden">
      <template v-if="itemsSelected?.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" size="sm" :label="$t('common.trash')"
            @click="confirmAction('trash', itemsSelected)" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" size="sm" :label="$t('common.restore')"
            @click="confirmAction('restore', itemsSelected)" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" size="sm" :label="$t('common.permanent')"
            @click="confirmAction('delete', itemsSelected)" />
        </UChip>
      </template>
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :to="localePath('/content/pages/create')" :disabled="loading.list"
        class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>
  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [getLocalizedValue(itemsSelected[0]?.title)])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/content/pages/${historyId}/history`" />
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('content.pages_details')"
    :description="selectedItemForDetails ? getLocalizedValue(selectedItemForDetails.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyContentPageDetails v-if="selectedItemForDetails" :page-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton color="neutral" variant="soft" size="sm" icon="i-lucide-external-link" :label="$t('common.details')"
          :to="localePath(`/content/pages/${selectedItemForDetails?._id}`)" target="_blank"
          class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <UButton color="success" variant="soft" size="sm" icon="i-lucide-rocket" :label="$t('common.quick_edit')"
          @click="openQuickEdit(selectedItemForDetails as any); showDetails = false" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <UButton color="primary" variant="soft" size="sm" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="handleItemEdit(selectedItemForDetails); showDetails = false" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Quick Edit Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="isQuickEditOpen" :title="$t('common.quick_edit')"
    :description="selectedItemForQuickEdit ? getLocalizedValue(selectedItemForQuickEdit.title) : ''"
    :ui="{ body: 'flex flex-col', content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyContentPageQuickEdit v-if="selectedIdForQuickEdit" ref="quickEditFormRef" :item-id="selectedIdForQuickEdit"
        :item="selectedItemForQuickEdit" @close="isQuickEditOpen = false" @success="refresh" />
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
