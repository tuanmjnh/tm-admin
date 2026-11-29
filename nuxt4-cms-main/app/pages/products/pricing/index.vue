<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

/* Composables */
const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()

const getStatusColor = (status: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

/* Refs */
const formRef = useTemplateRef('formRef')
const { items: configs, fetchList: fetchConfigs, getOptionsList, fetchOptions } = useSystemData()

// Cache Data
const priceTypes = computed(() => getOptionsList('price_type'))
const pricingConfigs = computed(() => configs.value.filter((c: any) => c.type === configType))

const { getUomLabel, getTotalStock } = useAdminItem()

/* Pricing Logic */
const {
  activeConfigId,
  items: variantsData,
  pagination: variantPagination,
  loading: variantLoading,
  fetchItems: fetchVariants,
  configType,
  statusDefault,
  formattedItems,
  viewMode: dataViewMode // Renamed to avoid conflict with layout view mode
} = useAdminPricing()

const { currentRights: configRights } = usePermission('/system/data')

// Variants Modal State
const showVariantsModal = ref(false)
const selectedItemForVariants = ref<any>(null)
const openVariantsModal = (item: any) => {
  selectedItemForVariants.value = item
  showVariantsModal.value = true
}

// Image Preview State
const showImagePreview = ref(false)
const previewFile = ref<any>(null)
const openImagePreview = (item: any) => {
  if (item.thumbnail) {
    previewFile.value = item.thumbnail
    showImagePreview.value = true
  }
}

/* Config Data */
// const fetchPriceTypes = async () => {
//   await fetchOptions('price_type')
// }

/* Computed */
const activeConfig = computed(() => pricingConfigs.value.find((c: any) => c._id === activeConfigId.value))

const variantCanLoadMore = computed(() => variantPagination.value.canLoadMore)

/* Configuration */
const isListOpen = ref(false)
const isFormOpen = ref(false)
const editingConfig = ref(null)

const onOpenCreate = () => {
  editingConfig.value = null
  isFormOpen.value = true
}

const onOpenEdit = (config: any) => {
  editingConfig.value = config
  isFormOpen.value = true
}

/* Filters & State */
const filter = reactive({
  search: '',
  status: statusDefault, // Default to all statuses
  category: [],
  isDeleted: false
})
const sorting = ref([{ id: 'createdAt', desc: true }])
const layoutViewMode = ref<'list' | 'grid'>('list')
const categoryExpandedIds = ref<string[]>([])

const itemCategoryStore = useItemCategoryStore()

/* Details Slideover */
const isDetailsOpen = ref(false)
const selectedItem = ref<any>(null)
const openItemDetails = (item: any) => {
  selectedItem.value = item
  isDetailsOpen.value = true
}

/* Helper: Resolve Value */
const resolveValue = (item: any, key: string) => {
  let val = item[key]
  // Fallback to original or parent if undefined
  if (val === undefined) val = item.original?.[key]
  if (val === undefined && item.parent) val = item.parent[key]
  return val
}

const getMinPrice = (item: any, key: string) => {
  const source = item.original || item
  if (!source.variants || source.variants.length === 0) return resolveValue(item, key) || 0

  const prices = source.variants
    .map((v: any) => v[key])
    .filter((p: any) => p !== undefined && p !== null && p > 0)

  if (prices.length === 0) return resolveValue(item, key) || 0
  return Math.min(...prices)
}

/* Columns */
const columns = computed(() => {
  const dynamicCols: any[] = []

  // 1. Basic Info (Title)
  dynamicCols.push({
    key: 'title',
    label: $t('common.name'),
    sortable: true,
    class: 'min-w-[300px]'
  })

  // 2. Configured Columns
  const configCols = activeConfig.value?.meta?.columns || []
  configCols.forEach((colKey: string) => {
    // Basic Fields
    if (['barcode', 'stock', 'salePrice', 'status', 'type', 'isActive', 'views', 'sales', 'createdAt', 'lastImportPrice'].includes(colKey)) {
      let label = colKey.toUpperCase()
      if (colKey === 'salePrice') label = $t('products.sale_price')
      else if (colKey === 'status') label = $t('common.status')
      else if (colKey === 'createdAt') label = $t('common.created_at')
      else if (colKey === 'lastImportPrice') label = $t('products.last_import_price')

      dynamicCols.push({
        key: colKey,
        label,
        sortable: ['createdAt', 'stock', 'views', 'sales', 'basePrice', 'salePrice', 'lastImportPrice'].includes(colKey),
        class: colKey === 'createdAt' ? 'w-32 text-gray-500 text-sm hidden lg:block' : 'w-32'
      })
    } else if (colKey === 'basePrice') {
      dynamicCols.push({
        key: 'basePrice',
        label: $t('products.price'),
        sortable: true,
        class: 'w-32'
      })
    } else {
      // Dynamic Attributes (attr_color, etc)
      dynamicCols.push({
        key: `attr_${colKey}`,
        label: colKey.toUpperCase(),
        sortable: false,
        class: 'w-25'
      })
    }
  })

  // 3. Price Columns (if in Price Mode)
  if (dataViewMode.value === 'prices') {
    const priceCols = activeConfig.value?.meta?.price_columns || []
    priceCols.forEach((pCol: string) => {
      const pType = priceTypes.value.find((pt: any) => pt.code.toLowerCase() === pCol.toLowerCase())
      const titleVal = pType ? getLocalizedValue(pType.title) : ''
      dynamicCols.push({
        key: pCol,
        label: pType ? (titleVal.includes('.') ? $t(titleVal) : titleVal) : pCol.toUpperCase(),
        sortable: true,
        class: 'w-30'
      })
    })
  }

  // 4. Created At (Fallback/Always present for list flow usually?)
  // Removed strict check as user requested to hide it if not in data columns
  // Pagination key 'createdAt' is always fetched in getFetchParams 'core' list.

  return dynamicCols
})

/* Fetch Data */
const getFetchParams = () => {
  const p: any = {
    q: filter.search,
    category: filter.category?.length ? filter.category.map((c: any) => typeof c === 'string' ? c : (c.value || c._id)) : undefined,
    status: activeConfig.value?.meta?.status?.length ? activeConfig.value.meta.status : filter.status,
    sort: sorting.value?.[0] ? { [sorting.value[0].id]: sorting.value[0].desc ? -1 : 1 } : undefined,
    isDeleted: filter.isDeleted,
    limit: 20
  }

  // Optimization: Select fields based on active config
  if (activeConfig.value?.meta?.columns) {
    const core = [
      '_id', 'title', 'slug', 'status', 'thumbnail', 'type', 'createdAt', // Essential
      'sku', 'basePrice', 'salePrice', 'stock', 'manageStock', 'lastImportPrice', // Core Pricing
      'variants', 'attributes', 'original', 'parent', 'uom' // Nested Data
    ]
    const fields = new Set(core)
    const cols = activeConfig.value.meta.columns

    cols.forEach((c: any) => {
      if (c === 'price') fields.add('basePrice')
      else if (c === 'stockQuantity') fields.add('stock')
      else fields.add(c)
    })

    // Add Price columns if in Price Mode (or always fetch them just in case)
    if (activeConfig.value.meta.price_columns) {
      fields.add('prices') // Assuming prices dictionary is stored in 'prices' field
    }

    p.fields = Array.from(fields).join(' ')
  }

  return p
}

const refresh = async () => {
  if (!activeConfigId.value) {
    variantsData.value = []
    return
  }
  await fetchVariants(getFetchParams(), true)
}

watch(activeConfigId, () => {
  refresh()
})

// watch(activeConfig, (cfg) => {
//   if (cfg?.meta?.columns?.includes('createdAt')) {
//     // columnVisibility logic handled by columns computed now (?)
//     // Not strictly needed if we just include/exclude in columns computed
//   }
// }, { immediate: true })

watch([sorting, () => filter.status, () => filter.category], refresh)

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  refresh()
})

const handleSort = (col: any) => {
  if (!col.sortable) return
  // GridList emits { key, ... }
  const key = col.key
  const currentSort = sorting.value.find(s => s.id === key)

  if (currentSort) {
    // Toggle
    sorting.value = [{ id: key, desc: !currentSort.desc }]
  } else {
    sorting.value = [{ id: key, desc: true }]
  }
  refresh()
}

// Handle Load More
const onLoadMore = () => {
  if (!variantLoading.value && variantCanLoadMore.value) {
    fetchVariants(getFetchParams(), false)
  }
}

/* Export Logic */
const exportData = () => {
  if (!formattedItems.value.length) return

  // Use current columns
  const visibleCols = columns.value
  const headers = visibleCols.map((c: any) => c.label as string)

  const rows = formattedItems.value.map(item => visibleCols.map((col: any) => {
    const key = col.key as string
    let val = resolveValue(item, key)

    if (key === 'title') val = getLocalizedValue(item.original?.title || item.title)
    else if (key === 'createdAt') val = val ? formatDate(val) : ''
    else if (key === 'thumbnail') val = val?.url || ''

    return val
  }))

  exportToCsv(`pricing-export-${new Date().toISOString().split('T')[0]}`, headers, rows)
}

onMounted(async () => {
  useAdminItemCategory().fetchCategories()
  await fetchOptions('price_type')

  if (pricingConfigs.value.length === 0) {
    await fetchConfigs({ type: configType }, true)
  }

  // Validate activeConfigId
  if (activeConfigId.value && !pricingConfigs.value.find((c: any) => c._id === activeConfigId.value)) {
    activeConfigId.value = null
  }

  await refresh()
})
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('pricing.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('pricing.description') }}
        </div>
      </div>
    </div>
    <div class="flex gap-2">
      <UButton variant="soft" icon="i-lucide-rotate-cw" color="secondary" :label="$t('common.refresh')" @click="refresh"
        :loading="variantLoading" class="hidden md:flex" />
      <UButton variant="soft" icon="i-lucide-file-down" color="info" :label="$t('common.export')" @click="exportData"
        :loading="variantLoading" class="hidden md:flex" />
      <UButton variant="soft" icon="i-lucide-settings" color="primary" :label="$t('pricing.config')"
        :loading="variantLoading" class="hidden md:flex" @click="isListOpen = true" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('products.search_placeholder')"
      class="flex-1 min-w-0" :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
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
        <div class="flex flex-col gap-3 min-w-48">
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('categories.product')">
            <LazySharedCategoryUTree v-model="filter.category" v-model:expanded-ids="categoryExpandedIds" multiple
              type="product" :auto-select-parent="true" :placeholder="$t('categories.product')" />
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
      <UButton icon="i-lucide-list" :color="layoutViewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="layoutViewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="layoutViewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="layoutViewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList v-if="activeConfigId" :items="formattedItems" :columns="columns" :loading="variantLoading"
      v-model:view-mode="layoutViewMode" storage-key="admin-pricing-view-mode"
      gridCols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" @load-more="onLoadMore" @sort="handleSort"
      @click="openItemDetails">
      <!-- Dynamic Slots for Columns -->
      <template v-for="col in columns" :key="col.key" #[col.key]="{ item }">
        <!-- Title & Avatar -->
        <div v-if="col.key === 'title'" class="flex items-center gap-3" :class="item._isVariant ? 'pl-8' : ''">
          <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="md"
            class="cursor-pointer hover:opacity-80 transition-opacity" @click.stop="openImagePreview(item)" />
          <div class="flex flex-col">
            <span class="text-sm font-medium">{{ getLocalizedValue(item.title) }}</span>
            <span class="text-xs text-gray-500 dark:text-gray-400 font-mono">
              {{ (dataViewMode === 'default' && item._hasVariants) ? 'Mixed SKU' : (item.sku || '-') }}
            </span>
            <span v-if="item.variantTitle" class="text-xs text-gray-400">{{ item.variantTitle }}</span>
          </div>
        </div>

        <!-- Status -->
        <UBadge v-else-if="col.key === 'status'" :color="getStatusColor(resolveValue(item, col.key))" variant="soft">
          {{ $t(`common.${resolveValue(item, col.key)}`) }}
        </UBadge>

        <!-- Active Check -->
        <div v-else-if="col.key === 'isActive'">
          <UIcon :name="resolveValue(item, col.key) ? 'i-lucide-check-circle-2' : 'i-lucide-x-circle'"
            :class="resolveValue(item, col.key) ? 'text-green-500' : 'text-gray-400'" />
        </div>

        <!-- Type -->
        <UBadge v-else-if="col.key === 'type'" color="neutral" variant="outline" size="xs">
          {{ resolveValue(item, col.key) }}
        </UBadge>

        <!-- Base Price (Variants Button or Price) -->
        <div v-else-if="col.key === 'basePrice'">
          <UButton v-if="item._hasVariants" variant="link" :padded="false" color="primary" class="p-0 cursor-pointer"
            :ui="{ label: 'underline decoration-dotted' }" @click.stop="openVariantsModal(item)">
            <span class="text-sm font-black">
              ~ {{ formatCurrency(getMinPrice(item, col.key)) }}
            </span>
          </UButton>
          <span v-else class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ formatCurrency(resolveValue(item, col.key) || 0) }}
          </span>
        </div>

        <!-- Stock -->
        <div v-else-if="col.key === 'stock'">
          <div v-if="item._hasVariants"
            class="inline-flex cursor-pointer text-primary hover:underline decoration-dotted items-baseline gap-1"
            @click.stop="openVariantsModal(item)">
            <span class="text-sm font-bold underline decoration-dotted">
              {{ $n(getTotalStock(item.original || item)) }}
            </span>
            <span class="text-[10px] uppercase font-medium">
              / {{ getUomLabel(item.original?.uom || item.uom) }}
            </span>
          </div>
          <span v-else class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ $n(getTotalStock(item.original || item)) }}
            <span class="text-xs text-gray-500 font-normal">
              / {{ getUomLabel(item.original?.uom || item.uom) }}
            </span>
          </span>
        </div>

        <!-- Formatted Numbers -->
        <span v-else-if="['views', 'sales'].includes(col.key)"
          class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {{ resolveValue(item, col.key) != null ? $n(resolveValue(item, col.key)) : '-' }}
        </span>

        <!-- Formatted Currency -->
        <div v-else-if="['salePrice', 'lastImportPrice'].includes(col.key)">
          <UButton v-if="item._hasVariants" variant="link" :padded="false" color="primary" class="p-0 cursor-pointer"
            :ui="{ label: 'underline decoration-dotted text-xs' }" @click.stop="openVariantsModal(item)">
            <span class="text-xs font-black">
              ~ {{ formatCurrency(getMinPrice(item, col.key)) }}
            </span>
          </UButton>
          <span v-else class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ resolveValue(item, col.key) != null ? formatCurrency(resolveValue(item, col.key)) : '-' }}
          </span>
        </div>

        <!-- Created At -->
        <span v-else-if="col.key === 'createdAt'" class="text-sm text-gray-500 dark:text-gray-400">
          {{ resolveValue(item, col.key) ? formatDate(resolveValue(item, col.key)) : '-' }}
        </span>

        <!-- Attributes -->
        <UBadge v-else-if="col.key.startsWith('attr_')" color="neutral" variant="soft" size="xs">
          {{ resolveValue(item, col.key) || '-' }}
        </UBadge>

        <!-- Dynamic Price Columns -->
        <span v-else-if="dataViewMode === 'prices' && activeConfig?.meta?.price_columns?.includes(col.key)"
          class="text-sm text-sky-600 dark:text-sky-400 font-semibold">
          {{ resolveValue(item, col.key) ? formatCurrency(resolveValue(item, col.key)) : '-' }}
        </span>

        <!-- Fallback -->
        <span v-else>{{ resolveValue(item, col.key) ?? '-' }}</span>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="w-full">
          <!-- Header: Title & Avatar -->
          <div class="flex items-center gap-3 mb-2">
            <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="md" />
            <div class="flex flex-col min-w-0">
              <span class="text-sm font-medium truncate">{{ getLocalizedValue(item.title) }}</span>
              <span class="text-xs text-gray-500 font-mono">
                {{ (dataViewMode === 'default' && item._hasVariants) ? 'Mixed SKU' : (item.sku || '-') }}
              </span>
            </div>
          </div>
          <USeparator class="my-2" />

          <!-- Grid for Details -->
          <div class="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
            <template v-for="col in columns" :key="col.key">
              <div v-if="col.key !== 'title'" class="flex flex-col min-w-0">
                <span class="text-[10px] text-gray-500 uppercase font-medium truncate">{{ col.label }}</span>

                <div class="truncate font-medium">
                  <UBadge v-if="col.key === 'status'" :color="getStatusColor(resolveValue(item, col.key))"
                    variant="soft" size="xs">
                    {{ $t(`common.${resolveValue(item, col.key)}`) }}
                  </UBadge>

                  <div v-else-if="col.key === 'basePrice'">
                    <UButton v-if="item._hasVariants" variant="link" :padded="false" color="primary" class="p-0 h-auto"
                      :ui="{ label: 'underline decoration-dotted text-xs' }" @click.stop="openVariantsModal(item)">
                      <!-- <span class="text-[9px] text-gray-400 font-normal mr-1">{{ $t('products.from', 'Từ') }}</span> -->
                      <span class="text-xs font-black">~ {{ formatCurrency(getMinPrice(item, col.key)) }}</span>
                    </UButton>
                    <span v-else>{{ formatCurrency(resolveValue(item, col.key) || 0) }}</span>
                  </div>

                  <div v-else-if="col.key === 'salePrice' || col.key === 'lastImportPrice'">
                    <UButton v-if="item._hasVariants" variant="link" :padded="false" color="primary" class="p-0 h-auto"
                      :ui="{ label: 'underline decoration-dotted text-xs' }" @click.stop="openVariantsModal(item)">
                      <!-- <span class="text-[9px] text-gray-400 font-normal mr-1">{{ $t('products.from', 'Từ') }}</span> -->
                      <span class="text-xs font-black">~ {{ formatCurrency(getMinPrice(item, col.key)) }}</span>
                    </UButton>
                    <span v-else>
                      {{ resolveValue(item, col.key) != null ? formatCurrency(resolveValue(item, col.key)) : '-' }}
                    </span>
                  </div>

                  <div v-else-if="col.key === 'stock'">
                    <div v-if="item._hasVariants"
                      class="inline-flex cursor-pointer text-primary hover:underline decoration-dotted items-baseline gap-1"
                      @click.stop="openVariantsModal(item)">
                      <span class="font-bold">{{ $n(getTotalStock(item.original || item)) }}</span>
                      <span class="text-[9px] uppercase font-medium">
                        / {{ getUomLabel(item.original?.uom || item.uom) }}
                      </span>
                    </div>
                    <span v-else>
                      {{ $n(getTotalStock(item.original || item)) }} / {{ getUomLabel(item.original?.uom || item.uom) }}
                    </span>
                  </div>

                  <span v-else-if="['views', 'sales'].includes(col.key)">
                    {{ resolveValue(item, col.key) != null ? $n(resolveValue(item, col.key)) : '-' }}
                  </span>

                  <UBadge v-else-if="col.key.startsWith('attr_')" color="neutral" variant="soft" size="xs">
                    {{ resolveValue(item, col.key) || '-' }}
                  </UBadge>

                  <span v-else-if="dataViewMode === 'prices' && activeConfig?.meta?.price_columns?.includes(col.key)"
                    class="text-sky-600 dark:text-sky-400">
                    {{ resolveValue(item, col.key) ? formatCurrency(resolveValue(item, col.key)) : '-' }}
                  </span>

                  <span v-else-if="col.key === 'createdAt'">
                    {{ resolveValue(item, col.key) ? formatDate(resolveValue(item, col.key)) : '-' }}
                  </span>

                  <span v-else>{{ resolveValue(item, col.key) ?? '-' }}</span>
                </div>
              </div>
            </template>
          </div>
        </div>
      </template>
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
    </LazyGridList>

    <!-- <UEmpty v-else icon="i-lucide-settings" :title="$t('pricing.no_data')" :description="$t('pricing.no_data_desc')"
      :ui="{ root: 'ring-0' }" :actions="[
        {
          label: $t('pricing.create_config'),
          color: 'primary',
          icon: 'i-lucide-plus',
          variant: 'soft',
          onClick: () => { isListOpen = true }
        },
        {
          icon: 'i-lucide-refresh-cw',
          label: $t('common.refresh'),
          color: 'neutral',
          variant: 'soft',
          onClick: () => { refresh() }
        }
      ]">
    </UEmpty> -->
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span>{{ formattedItems.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="variantLoading" class="flex items-center gap-1.5 text-primary-500 ml-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.scroll_load') }}</span>
      </div>
      <div v-else-if="!variantCanLoadMore && formattedItems.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-2">
      <UButton variant="ghost" icon="i-lucide-rotate-cw" color="secondary" :loading="variantLoading" class="sm:hidden"
        @click="refresh" />
      <UButton variant="ghost" icon="i-lucide-file-down" color="info" :loading="variantLoading" class="sm:hidden"
        @click="exportData" />
      <UButton variant="soft" icon="i-lucide-settings" color="primary" :label="$t('pricing.config')"
        :loading="variantLoading" class="md:hidden" @click="isListOpen = true" />
    </div>
  </div>
  <!-- Config Slideover (List) -->
  <LazyBaseResponsiveSlideover v-model="isListOpen" :ui="{ content: 'w-screen sm:max-w-xl' }" :title="$t('pricing.config')"
    :description="$t('pricing.config_description')">
    <template #body>
      <LazyProductsPricingList @create="onOpenCreate" @edit="onOpenEdit" @close="isListOpen = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <UButton v-if="configRights.create" block icon="i-lucide-plus" variant="soft"
          :label="$t('pricing.create_config')" @click="onOpenCreate" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Create/Edit Config Modal (Form) -->
  <LazyBaseResponsiveModal v-model:open="isFormOpen" :title="editingConfig ? $t('common.edit') : $t('common.create')"
    :description="editingConfig ? getLocalizedValue(editingConfig.title) : $t('pricing.title')" class="flex flex-col">
    <template #body>
      <LazyProductsPricingFormBase ref="formRef" :config="editingConfig" @success="isFormOpen = false"
        @cancel="isFormOpen = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <!-- <UButton :label="$t('common.cancel')" color="neutral" variant="ghost" @click="isFormOpen = false" /> -->
        <UButton :label="editingConfig ? $t('common.update') : $t('common.create')" color="primary" variant="soft" block
          @click="formRef?.submit()" />
      </div>
    </template>
  </LazyBaseResponsiveModal>

  <!-- Item Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="isDetailsOpen" :title="$t('products.details')"
    :description="selectedItem ? getLocalizedValue(selectedItem?.title) : ''" :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyProductsItemsItemDetails v-if="selectedItem" :item-id="selectedItem._id" />
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Variants Slideover -->
  <LazyBaseResponsiveSlideover v-model="showVariantsModal"
    :title="selectedItemForVariants ? getLocalizedValue(selectedItemForVariants.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyProductsItemsVariantsList v-if="selectedItemForVariants" :item="selectedItemForVariants.original"
        :uom="selectedItemForVariants ? getUomLabel(selectedItemForVariants.original.uom) : '-'" />
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Image Preview -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="showImagePreview" :file="previewFile" />
</template>
