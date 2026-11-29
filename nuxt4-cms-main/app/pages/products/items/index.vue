<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
// Stores & Composables
const { currentRights } = usePermission()
const { getCategoryLabel } = useItemCategoryStore()
const { getLocalizedValue } = useContentLocale()
const localePath = useLocalePath()
const { editMode } = useDashboard()
const {
  items: list,
  canLoadMore,
  loading,
  fetchList,
  toggleTrashItem,
  deleteItem,
  setDuplicateData,
  getUomLabel,
  getTotalStock,
  exportData
} = useAdminItem()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
// State
const filter = reactive({
  q: '',
  status: [],
  category: [] as any[],
  isDeleted: false,
  sort: { createdAt: -1 } as Record<string, 1 | -1>,
  limit: 20
})
const categoryExpandedIds = ref<string[]>([])
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<Models.Item[]>([])
const showConfirmModal = ref(false)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')

// History
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)

// Variants Modal
const showVariantsModal = ref(false)
const selectedItem = ref<Models.Item | null>(null)

// Details Slideover
const showDetails = ref(false)
const selectedItemForDetails = ref<Models.Item | null>(null)

const openDetails = (item: Models.Item) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

// Stock Modal
const showStockModal = ref(false)
const selectedStock = ref<Models.Item | null>(null)
const selectedVariantId = ref<string | undefined>(undefined)

const openStockModal = (item: Models.Item, variant?: any) => {
  selectedStock.value = item
  selectedVariantId.value = variant?._id || undefined
  showStockModal.value = true
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

// Helpers

const getStatusColor = (status: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

// Fetch Logic
const refresh = async () => {
  await fetchList({
    q: filter.q || undefined,
    category: filter.category?.length ? filter.category.map((c: any) => typeof c === 'string' ? c : (c.value || c._id)) : undefined,
    status: filter.status?.length ? filter.status : undefined,
    isDeleted: filter.isDeleted,
    sort: filter.sort,
    limit: filter.limit
  }, true)
  itemsSelected.value = []
}

const getExportParams = () => ({
  q: filter.q || undefined,
  category: filter.category?.length ? filter.category.map((c: any) => typeof c === 'string' ? c : (c.value || c._id)) : undefined,
  status: filter.status?.length ? filter.status : undefined,
  isDeleted: filter.isDeleted
})

const handleExportCsv = () => exportData('csv', getExportParams())
const handleExportJson = () => exportData('json', getExportParams())

const { t } = useI18n()
const dataActions = computed(() => {
  const actions: any[][] = []

  if (currentRights.value.import) {
    actions.push([
      {
        label: t('common.import'),
        icon: 'i-lucide-arrow-up-from-line',
        onSelect: () => navigateTo(localePath({ path: '/system/import', query: { target: 'items' } }))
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
      category: filter.category?.length ? filter.category.map((c: any) => typeof c === 'string' ? c : (c.value || c._id)) : undefined,
      status: filter.status?.length ? filter.status : undefined,
      isDeleted: filter.isDeleted,
      sort: filter.sort,
      limit: filter.limit
    }, false)
  }
}

const handleViewVariantStock = (v: any) => {
  if (selectedItem.value) {
    openStockModal(selectedItem.value, v)
  }
}

// Actions
const openHistory = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

const openVariantsModal = (item: Models.Item) => {
  selectedItem.value = item
  showVariantsModal.value = true
}

const handleItemCreate = () => {
  const path = localePath(`/products/items/create`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const handleItemEdit = (item: Models.Item) => {
  const path = localePath(`/products/items/${item._id}/edit`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Item | Models.Item[]) => {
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
    const ids = itemsSelected.value.map(item => item._id).filter(Boolean) as string[]
    if (actionType.value === 'trash') await toggleTrashItem(ids, true)
    else if (actionType.value === 'restore') await toggleTrashItem(ids, false)
    else if (actionType.value === 'delete') await deleteItem(ids)
  } catch (error: any) {
    // Error handled in store
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'
    refresh()
  }
}

// Quick Edit
const showQuickEdit = ref(false)
const selectedItemForQuickEdit = ref<Models.Item | null>(null)
const quickEditFormRef = ref()

const openQuickEdit = (item: Models.Item) => {
  selectedItemForQuickEdit.value = item
  showQuickEdit.value = true
}

const { getDropdownItems } = useResourceActions({
  onDetails: (item) => openDetails(item),
  onQuickEdit: (item) => openQuickEdit(item),
  onEdit: (item) => handleItemEdit(item),
  onCopy: (item) => {
    setDuplicateData(item)
    navigateTo(localePath(`/products/items/create`))
  },
  onView: (item) => window.open(localePath(`/products/items/${item._id}`), '_blank'),
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted), url: 'fullPath' })

// Initialize
onMounted(async () => {
  await useAdminItemCategory().fetchCategories({ sort: 'sort' })
  await refresh()
})

// Columns
const columns = computed(() => {
  return [
    {
      key: 'title',
      label: $t('common.name'),
      sortable: true,
      class: 'flex-1 min-w-[200px]',
      sort: filter.sort?.title
    },
    {
      key: 'price',
      label: $t('products.price'),
      sortable: true,
      class: 'w-32',
      sort: filter.sort?.price
    },
    // {
    //   key: 'uom',
    //   label: $t('products.uom') || 'UOM',
    //   class: 'w-20 hidden md:block'
    // },
    {
      key: 'stock',
      label: $t('products.stock'),
      sortable: true,
      class: 'w-35',
      sort: filter.sort?.stock
    },
    {
      key: 'categories',
      label: $t('common.categories'),
      class: 'w-48 hidden md:table-cell'
    },
    {
      key: 'status',
      label: $t('common.status'),
      sortable: true,
      class: 'w-30',
      sort: filter.sort?.status
    },
    {
      key: 'createdAt',
      label: $t('common.created_at'),
      sortable: true,
      class: 'w-22 hidden lg:block',
      sort: filter.sort?.createdAt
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
          {{ $t('products.items') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('products.description') }}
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
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UTooltip :text="$t('common.import_export')">
          <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
        </UTooltip>
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" variant="soft" icon="i-lucide-plus"
        :disabled="loading.list" :label="$t('products.add')" color="primary" @click="() => handleItemCreate()">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('products.search_placeholder')"
      class="flex-1 min-w-0" :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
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
          <!-- <UFormField :label="$t('categories.product')">
            <LazySharedCategoryTreeSelect v-model="filter.category" v-model:expanded-ids="categoryExpandedIds" multiple
              type="product" :auto-select-parent="false" :placeholder="$t('categories.product')" @change="refresh" />
          </UFormField> -->
          <UFormField :label="$t('categories.product')">
            <LazySharedCategoryUTree v-model="filter.category" v-model:expanded-ids="categoryExpandedIds" multiple
              type="product" :auto-select-parent="true" :placeholder="$t('categories.product')" @change="refresh" />
          </UFormField>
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
      v-model:view-mode="viewMode" storage-key="admin-catalog-products-view-mode" selectable
      gridCols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @update:items="handleUpdateItems" @click="openDetails">
      <!-- Custom Slots -->
      <template #title="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="md"
            @click.stop="openPreviewModal(item.thumbnail)" />
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold truncate">{{ getLocalizedValue(item.title) }}</span>
              <UBadge v-if="item.isActive === false" color="error" variant="subtle" size="xs"
                class="font-normal text-[9px] uppercase tracking-tighter py-0 h-3">
                {{ $t('common.inactive') }}
              </UBadge>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-mono text-gray-500">{{ item.sku }}</span>
              <span v-if="getLocalizedValue(item.shortDesc)"
                class="text-[10px] text-gray-400 truncate max-w-[150px] italic">
                - {{ getLocalizedValue(item.shortDesc) }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <template #price="{ item }">
        <div v-if="item.type === 'variable'" class="flex flex-col text-xs" @click.stop="openVariantsModal(item)">
          <span class="text-[10px] text-gray-400 uppercase leading-none mb-1">
            {{ item.variants?.length ? `[${item.variants.length}] ` : '' }}{{ $t('products.variants') }}
          </span>
          <span
            class="font-black text-primary-500 cursor-pointer underline decoration-dotted decoration-primary-500/30">
            {{ formatCurrency(item.salePrice || item.basePrice || 0) }}
          </span>
        </div>
        <div v-else class="flex flex-col text-xs">
          <span v-if="item.salePrice" class="line-through text-gray-400">
            {{ formatCurrency(item.basePrice) }}
          </span>
          <span :class="{ 'text-red-500': item.salePrice }" class="font-black">
            {{ formatCurrency(item.salePrice || item.basePrice) }}
          </span>
        </div>
      </template>

      <!-- <template #uom="{ item }">
        <span class="text-xs text-gray-500">
          {{getLocalizedValue(uomList.find(u => u.code === item.uom)?.title) || item.uom || '-'}}
        </span>
      </template> -->

      <template #stock="{ item }">
        <div v-if="item.type === 'simple' && !item.manageStock" class="text-2xl leading-none">&infin;</div>
        <div v-else class="flex flex-col gap-1">
          <div
            class="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded p-1 -ml-1 transition-colors"
            @click.stop="item.type === 'variable' ? openVariantsModal(item) : openStockModal(item)">
            <span :class="['text-xs', { 'text-red-500': getTotalStock(item) <= 10 }]">
              {{ $n(getTotalStock(item)) }}
            </span>
            <UIcon :name="item.type === 'variable' ? 'i-lucide-layers' : 'i-lucide-warehouse'"
              class="w-2.5 h-2.5 text-gray-400" />
            / <span class="text-xs">{{ getUomLabel(item.uom) }}</span>
          </div>
          <UBadge :color="getTotalStock(item) > 0 ? 'success' : 'error'" variant="soft" size="sm" class="w-fit">
            <span v-if="getTotalStock(item) > 0">{{ $t('products.in_stock') || 'In Stock' }}</span>
            <span v-else>{{ $t('products.out_of_stock') || 'Out of Stock' }}</span>
          </UBadge>
        </div>
      </template>

      <template #categories="{ item }">
        <div class="flex items-center gap-1">
          <UBadge v-if="item.categories?.length" variant="subtle" size="xs" color="primary" class="truncate">
            {{ getCategoryLabel(item.categories.at(-1)) }}
          </UBadge>
          <UBadge v-if="item.categories?.length > 1" variant="soft" size="xs" color="neutral" class="shrink-0">
            +{{ item.categories.length - 1 }}
          </UBadge>
          <span v-if="!item.categories?.length" class="text-xs text-gray-400 italic">
            {{ $t('common.none') }}
          </span>
        </div>
      </template>

      <template #status="{ item }">
        <UBadge :color="getStatusColor(item.status)" variant="soft">
          {{ $t(`status.${item.status}`) }}
        </UBadge>
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ item.createdAt ? formatDate(item.createdAt) : '-' }}</span>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Molecular Mobile View -->
      <template #mobile-content="{ item }">
        <div class="flex gap-3">
          <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="lg" class="shrink-0" />
          <div class="flex-1 min-w-0 flex flex-col gap-1">
            <div class="flex justify-between items-center gap-2">
              <div class="flex items-center gap-2 flex-1 min-w-0">
                <div class="text-sm font-medium truncate">
                  {{ getLocalizedValue(item.title) }}
                </div>
              </div>
              <div class="text-xs text-gray-500 font-mono shrink-0">{{ item.sku }}</div>
            </div>

            <!-- Dòng 2: Giá & Kho (Trái) | Trạng thái (Phải) -->
            <div class="flex justify-between items-center text-xs mt-1">
              <div class="flex items-center gap-3">
                <!-- Giá -->
                <div v-if="item.type === 'variable'" class="flex flex-col" @click.stop="openVariantsModal(item)">
                  <!-- <span class="text-[9px] text-gray-400 uppercase leading-none">
                    {{ $t('products.variants') || 'Variants' }}
                  </span> -->
                  <span class="text-primary-500 font-black">
                    {{ formatCurrency(item.salePrice || item.basePrice || 0) }}
                  </span>
                </div>
                <div v-else class="flex items-baseline gap-1.5 font-black text-primary-500">
                  {{ formatCurrency(item.salePrice || item.basePrice) }}
                  <span v-if="item.salePrice" class="line-through text-gray-400 text-[10px] font-normal">
                    {{ formatCurrency(item.basePrice) }}
                  </span>
                </div>

                <USeparator orientation="vertical" class="h-2 opacity-50" />

                <!-- Kho -->
                <div class="flex items-center gap-1.5"
                  @click.stop="item.type === 'variable' ? openVariantsModal(item) : openStockModal(item)">
                  <template v-if="item.type === 'simple' && !item.manageStock">
                    <span class="text-xl leading-none text-gray-400 font-bold">&infin;</span>
                  </template>
                  <template v-else>
                    <span :class="['font-semibold', getTotalStock(item) <= 10 ? 'text-red-500' : 'text-gray-500']">
                      {{ $n(getTotalStock(item)) }}
                    </span>
                    <UIcon :name="item.type === 'variable' ? 'i-lucide-layers' : 'i-lucide-warehouse'"
                      class="w-2.5 h-2.5 text-gray-400" />
                    <span class="leading-none text-[10px] text-gray-400 font-mono">
                      {{ getUomLabel(item.uom) }}
                    </span>
                  </template>
                </div>
              </div>

              <!-- Trạng thái Kho (Phải) -->
              <UBadge :color="getTotalStock(item) > 0 ? 'success' : 'error'" variant="soft" size="sm">
                {{ getTotalStock(item) > 0 ? $t('products.in_stock') : $t('products.out_of_stock') }}
              </UBadge>
            </div>

            <!-- Dòng 3: Biến thể (Trái) | Danh mục (Phải) -->
            <div class="flex justify-between items-center mt-2 pt-2 border-t border-gray-100 dark:border-gray-800/50">
              <div class="flex items-center gap-1">
                <UBadge v-if="item.type === 'variable'" size="xs" color="primary" variant="outline"
                  class="cursor-pointer uppercase" :ui="{ label: 'underline decoration-dotted' }"
                  @click.stop="openVariantsModal(item)">
                  {{ item.variants?.length ? `[${item.variants.length}] ` : '' }}{{ $t('products.variants') }}
                </UBadge>
                <!-- <div v-else class="h-4"></div> -->
              </div>

              <div class="flex items-center gap-1">
                <UBadge v-if="item.categories?.length" variant="subtle" size="xs" color="primary"
                  class="shrink-0 scale-90 origin-right">
                  {{ getCategoryLabel(item.categories.at(-1)) }}
                </UBadge>
                <UBadge v-if="item.categories?.length > 1" variant="soft" size="xs" color="neutral"
                  class="shrink-0 scale-90 origin-right">
                  +{{ item.categories.length - 1 }}
                </UBadge>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none"
          @click="() => { navigateTo(localePath(`/products/items/${item._id}/edit`)); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.create" color="secondary" variant="soft" square
          icon="i-lucide-copy" class="h-full rounded-none"
          @click="() => { setDuplicateData(item); navigateTo(localePath(`/products/items/create`)); close() }" />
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
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium pb-0.5">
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
      <!-- <template v-if="itemsSelected.length">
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
      </template> -->
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        @click="() => { navigateTo(localePath('/products/items/create')) }" color="primary" :label="$t('common.create')"
        :disabled="loading.list" class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>
  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [getLocalizedValue(itemsSelected[0]?.title)])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <!-- Variants Modal -->
  <LazyBaseResponsiveSlideover v-model="showVariantsModal"
    :title="selectedItem ? getLocalizedValue(selectedItem.title) : ''"
    :description="selectedItem?.variants?.length ? `${$t('common.total')}: ${selectedItem.variants.length} ${($t('products.variants') || 'variants').toLowerCase()}` : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #body>
      <LazyProductsItemsVariantsList v-if="selectedItem" :item="selectedItem"
        :uom="selectedItem ? getUomLabel(selectedItem.uom) : '-'" @view-stock="handleViewVariantStock" />
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Stock Modal -->
  <LazyBaseResponsiveSlideover v-model:open="showStockModal"
    :title="$t('inventory.stock_by_warehouse') || 'Stock by Warehouse'"
    :ui="{ content: 'w-screen sm:max-w-4xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #body>
      <LazyInventoryStockItemDetails v-if="selectedStock" :item-id="selectedStock._id" :variant-id="selectedVariantId"
        :uom="selectedStock ? getUomLabel(selectedStock.uom) : '-'" />
    </template>
    <!-- <template #footer>
      <UButton color="neutral" variant="ghost" @click="showStockModal = false">{{ $t('common.close') }}</UButton>
    </template> -->
  </LazyBaseResponsiveSlideover>
  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/products/items/${historyId}/history`" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('products.details')"
    :description="selectedItemForDetails ? getLocalizedValue(selectedItemForDetails.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyProductsItemsItemDetails v-if="selectedItemForDetails" :item-id="selectedItemForDetails._id"
        @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton color="neutral" variant="soft" size="sm" icon="i-lucide-external-link" :label="$t('common.details')"
          :to="localePath(`/products/items/${selectedItemForDetails?._id}`)" target="_blank"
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
  <LazyBaseResponsiveSlideover v-if="showQuickEdit" v-model:open="showQuickEdit" :title="$t('common.quick_edit')"
    :description="selectedItemForQuickEdit ? getLocalizedValue(selectedItemForQuickEdit.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyProductsItemsQuickEdit ref="quickEditFormRef" :item-id="selectedItemForQuickEdit._id"
        @close="showQuickEdit = false" @success="refresh" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton color="neutral" variant="ghost" @click="showQuickEdit = false">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton type="button" color="primary" variant="soft" :loading="loading.action"
          @click="quickEditFormRef?.submit()">
          {{ $t('common.update') }}
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
