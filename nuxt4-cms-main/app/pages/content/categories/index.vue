<script setup lang="ts">
const { getLocalizedValue, initLocalizedField, contentLocale } = useContentLocale()
const { formatDate } = useDateTime()
const { getDropdownItems } = useResourceActions({
  onDetails: (item) => openDetails(item),
  onView: (item) => { }, // window.open(localePath(`/${getLocalizedValue(item.slug)}`), '_blank'),
  onEdit: (item) => openEdit(item),
  onAdd: (item) => openCreate(item._id),
  onCopy: (item) => openCopy(item),
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted), url: 'fullPath' })

const localePath = useLocalePath()
const { localeWebsiteUrl } = useWebsite()
const { currentRights } = usePermission()
const {
  loading,
  categories,
  treeCategories,
  fetchCategories,
  saveCategory,
  toggleTrashCategory,
  deleteCategory,
  updateOrder,
  setDuplicateData,
  getInitialFormData,
  exportData
} = useAdminContentCategory()

const { fetchOptions, getOptionTitle } = useSystemData()
const { t } = useI18n()
const dataActions = computed(() => {
  const actions: any[][] = []

  if (currentRights.value.import) {
    actions.push([
      {
        label: t('common.import'),
        icon: 'i-lucide-arrow-up-from-line',
        onSelect: () => navigateTo(localePath({ path: '/system/import', query: { target: 'post_categories' } }))
      }
    ])
  }

  if (currentRights.value.export) {
    actions.push([
      {
        label: t('common.export_csv'),
        icon: 'i-lucide-file-spreadsheet',
        onSelect: () => exportData('csv', { q: filter.search, isDeleted: filter.isDeleted })
      },
      {
        label: t('common.export_json'),
        icon: 'i-lucide-file-json',
        onSelect: () => exportData('json', { q: filter.search, isDeleted: filter.isDeleted })
      }
    ])
  }

  return actions
})

// State
const filter = reactive({
  search: '',
  isDeleted: false
})
const isOpen = ref(false)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const selectedCategory = ref<any>(null)
const showDetails = ref(false)
const selectedCategoryForDetails = ref<any>(null)
const formRef = ref()

// History
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const openHistory = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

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
    if (actionType.value === 'trash') await toggleTrashCategory(ids, true)
    else if (actionType.value === 'restore') await toggleTrashCategory(ids, false)
    else if (actionType.value === 'delete') await deleteCategory(ids)
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'

    // Refresh
    await fetchCategories({ isDeleted: filter.isDeleted, q: filter.search }, true)
  }
}

// Tree State
const treeRef = ref()
const localTreeData = ref<any[]>([])

// Localized Tree
const localizedTree = computed(() => {
  const traverse = (nodes: any[]): any[] => {
    return nodes.map(node => ({
      ...node,
      label: getLocalizedValue(node.title) || 'Unnamed',
      children: node.children ? traverse(node.children) : []
    }))
  }
  if (filter.isDeleted || filter.search) {
    return traverse(categories.value)
  }
  return traverse(treeCategories.value)
})

watch(localizedTree, (val) => {
  localTreeData.value = JSON.parse(JSON.stringify(val))
}, { immediate: true })

// Fetch Data
const refresh = async () => {
  await fetchCategories({ isDeleted: filter.isDeleted, q: filter.search }, true)
}

onMounted(async () => {
  await refresh()
  fetchOptions('content_category_type')
})

watch(() => filter.isDeleted, () => {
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

// Actions
const openCreate = (parentId?: string) => {
  selectedCategory.value = getInitialFormData(parentId)
  selectedCategory.value._id = undefined
  isOpen.value = true
}

const openEdit = (category: any) => {
  selectedCategory.value = category
  isOpen.value = true
}

const openDetails = (category: any) => {
  selectedCategoryForDetails.value = category
  showDetails.value = true
}

const openCopy = (category: any) => {
  // Logic to prepare copy
  const processLocalized = (source: any, suffix = '') => {
    const field = initLocalizedField()
    if (!source) return field
    if (typeof source === 'string') {
      Object.keys(field).forEach(k => field[k] = source + suffix)
    } else {
      Object.keys(field).forEach(k => field[k] = source[k] ? source[k] + suffix : '')
    }
    return field
  }

  // We can do manual copy preparation here OR rely on composable if we pass data to setDuplicateData
  // Composable getInitialFormData handles basic copy if duplicateData is set.
  // But let's refine the copy object first to add "(Copy)" suffix before setting it.

  const copyData = {
    ...category,
    title: processLocalized(category.title, ' (Copy)'),
    slug: initLocalizedField(), // Reset slug
    children: [], // Don't copy children deep
    _id: undefined
  }

  setDuplicateData(copyData)
  selectedCategory.value = getInitialFormData()
  isOpen.value = true
}

const onSubmit = async (data: any) => {
  try {
    const payload = {
      ...data,
      _id: selectedCategory.value?._id
    }
    const success = await saveCategory(payload)
    if (success) isOpen.value = false
  } catch (error) {
    // Toast handled/silent
  }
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

const saveOrder = async () => {
  const updates = getTreeChanges(localTreeData.value, categories.value)
  if (updates.length > 0) await updateOrder(updates)
}

const getCategoryTypeLabel = (type: string) => {
  const label = getOptionTitle('content_category_type', type)
  if (label === type) {
    const fallbacks: Record<string, any> = {
      'news': { vi: 'Tin tức', en: 'News' },
      'tutorial': { vi: 'Hướng dẫn', en: 'Tutorial' },
      'case-study': { vi: 'Nghiên cứu điển hình', en: 'Case Study' },
      'event': { vi: 'Sự kiện', en: 'Event' },
      'promotion': { vi: 'Khuyến mãi', en: 'Promotion' },
      'review': { vi: 'Đánh giá', en: 'Review' }
    }
    return fallbacks[type]?.[contentLocale.value] || fallbacks[type]?.en || type
  }
  return label
}

const getConfirmDescription = computed(() => {
  if (!itemsSelected.value.length) return ''
  if (itemsSelected.value.length > 1) return t(`confirm.${actionType.value}_desc_count`, [itemsSelected.value.length])

  const item = itemsSelected.value[0]
  const name = getLocalizedValue(item.title)
  let desc = t(`confirm.${actionType.value}_desc_name`, [name])

  if (actionType.value === 'delete' || actionType.value === 'trash') {
    if (item.itemsCount > 0) {
      desc += `\n\n⚠️ ${t('categories.warning_not_empty_content', { name, count: item.itemsCount })}`
    }
    if (item.children?.length > 0) {
      desc += `\n\n⚠️ ${t('categories.warning_has_children', { name, count: item.children.length })}`
    }
  }

  return desc
})
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('categories.content') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('categories.description_content') }}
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
      <UButton v-if="currentRights.create && !filter.isDeleted" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :disabled="loading.list" @click="openCreate()">
      </UButton>
    </div>
  </div>
  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template #trailing>
        <UTooltip v-if="filter.search?.length" :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="handleSearch('')" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.inactive') || 'Inactive', value: true }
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
  <div v-if="loading.list && localizedTree.length === 0" class="space-y-2 p-4">
    <USkeleton v-for="i in 5" :key="i" class="h-12 w-full" />
  </div>
  <div v-else class="flex-1 flex flex-col min-h-0 relative">
    <ClientOnly>
      <div v-if="!localTreeData.length" class="text-center py-8 text-gray-500">
        <UEmpty size="xl" :icon="filter.isDeleted ? 'i-lucide-trash' : 'i-lucide-folder-open'"
          :title="$t('common.no_data')" />
      </div>
      <div v-else class="flex-1 overflow-y-auto">
        <LazySharedHeTreeMenu ref="treeRef" v-model="localTreeData" class="flex-1" :filter="filter.search"
          :allow-search="false" :allow-drag="!filter.isDeleted && !filter.search"
          :field-names="{ id: '_id', label: 'label', children: 'children' }"
          :selected-keys="itemsSelected.map(i => i._id)" :action-options="getDropdownItems" @node:select="onNodeSelect"
          @node:after-drop="saveOrder" @node:click="openDetails">
          <template #last-item>
            <div class="pb-12 md:pb-8" />
          </template>
          <template #icon="{ node }">
            <UAvatar v-if="node?.thumbnail" :src="getImage(node.thumbnail)" :alt="node.label" size="xs"
              @click.stop="openPreviewModal(node.thumbnail)" class="cursor-zoom-in" />
            <UIcon v-else name="i-lucide-image" class="w-4 h-4 text-gray-400" />
          </template>
          <template #title="{ node }">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <span class="text-sm font-medium text-gray-700 dark:text-gray-200 truncate">
                {{ node.label }}
              </span>
              <UBadge v-if="node.itemsCount" color="neutral" variant="subtle" size="sm" class="shrink-0">
                {{ node.itemsCount }}
              </UBadge>
            </div>
          </template>
          <template #right-text="{ node }">
            <div class="hidden sm:flex items-center justify-between gap-5 truncate">
              <div class="flex items-center gap-1 truncate">
                <UBadge color="neutral" variant="outline" size="sm" :label="getCategoryTypeLabel(node.type)"
                  class="shrink-0 scale-90 sm:scale-100" />
                <UIcon name="i-lucide-tag" class="size-3" />
              </div>
              <div class="flex items-center gap-1">
                <UIcon name="i-lucide-calendar-plus" class="size-3" />
                <span class="text-[10px]">
                  {{ formatDate(node.createdAt) }}
                </span>
              </div>
            </div>
          </template>
          <template #description="{ node }">
            <div class="flex items-center gap-1 text-[10px] text-gray-500 truncate mt-0.5 opacity-80">
              <UIcon name="i-lucide-link" class="size-3" />
              <span>/{{ getLocalizedValue(node.slug) || '-' }}</span>
            </div>
          </template>

          <template #mobile-extra="{ node }">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1 truncate">
                <UIcon name="i-lucide-tag" class="size-3" />
                <UBadge color="neutral" variant="soft" size="sm" :label="getCategoryTypeLabel(node.type)"
                  class="shrink-0 scale-90 truncate" />
              </div>
              <div class="flex items-center gap-1">
                <UIcon name="i-lucide-calendar-plus" class="size-3" />
                <span class="text-[10px]">
                  {{ formatDate(node.createdAt) }}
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
    </ClientOnly>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ categories.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="categories.length > 0"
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
      <UButton v-if="currentRights.create && !filter.isDeleted" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :disabled="loading.list" class="w-full sm:w-auto justify-center px-6"
        @click="openCreate()" />
    </div>
  </div>

  <!-- Category Form -->
  <LazyBaseResponsiveSlideover v-model="isOpen"
    :title="selectedCategory?._id ? $t('categories.edit') : $t('categories.create')"
    :description="selectedCategory?._id ? getLocalizedValue(selectedCategory?.title) : $t('categories.content')"
    :ui="{ body: 'flex flex-col p-0 sm:p-0', content: 'w-screen sm:max-w-4xl', footer: 'flex justify-end gap-2' }">
    <template #body>
      <LazyContentCategoriesFormBase ref="formRef" :category="selectedCategory" :loading="loading.action"
        @submit="onSubmit" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton v-if="selectedCategory?._id" color="secondary" variant="ghost" icon="i-lucide-history"
          :label="$t('common.history')" block @click="openHistory(selectedCategory)" />
        <UButton type="button" color="primary" variant="soft" :loading="loading.action" block
          @click="formRef?.submit()">
          {{ selectedCategory?._id ? $t('common.update') : $t('common.create') }}
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="showDetails" :title="$t('categories.details')"
    :description="getLocalizedValue(selectedCategoryForDetails?.title)" :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <ContentCategoriesCategoryDetails v-if="selectedCategoryForDetails" :category-id="selectedCategoryForDetails._id"
        :item="selectedCategoryForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton color="neutral" variant="soft" size="sm" icon="i-lucide-external-link" :label="$t('common.details')"
          :to="localeWebsiteUrl(getLocalizedValue(selectedCategoryForDetails?.path || selectedCategoryForDetails?.slug) || '')"
          target="_blank" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <UButton color="primary" variant="soft" size="sm" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="openEdit(selectedCategoryForDetails!); showDetails = false" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- History Modal -->
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/content/categories/${historyId}/history`" />

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Confirm Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'" :description="getConfirmDescription"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />
</template>
