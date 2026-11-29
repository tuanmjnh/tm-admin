<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const localePath = useLocalePath()
const { fetchStock, inventories, canLoadMoreStock, loading } = useAdminInventory()
const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()
const { t } = useI18n()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const inventoriesSelected = ref<any[]>([])
// Filters
const filter = reactive({
  search: '',
  lowStock: false,
  warehouseId: undefined as string | undefined
})

// Columns
const columns = computed(() => [
  {
    key: 'product',
    label: t('inventory.items'),
    class: 'flex-1 min-w-[200px] px-2'
  },
  {
    key: 'costPrice',
    label: t('products.last_import_price'),
    class: 'w-50 text-right justify-end hidden lg:flex px-2'
  },
  {
    key: 'onHand',
    label: t('inventory.on_hand'),
    class: 'w-24 text-center justify-center flex px-2'
  },
  {
    key: 'reserved',
    label: t('inventory.reserved'),
    class: 'w-24 text-center justify-center flex px-2'
  },
  {
    key: 'available',
    label: t('inventory.available'),
    class: 'w-24 text-center justify-center flex px-2'
  },
  {
    key: 'incoming',
    label: t('inventory.incoming') || 'Incoming',
    class: 'w-24 text-center justify-center flex px-2'
  },
  {
    key: 'status',
    label: t('common.status'),
    class: 'w-32 text-center justify-center flex px-2'
  }
])

const warehousesOptions = computed(() => {
  return warehouses.value.map((warehouse) => {
    return {
      value: warehouse._id,
      label: warehouse.title,
      avatar: { src: warehouse.avatar?.url }
    }
  })
})
// Initial fetch
const fetchList = async (reset = false) => {
  await fetchStock({
    q: filter.search,
    lowStock: filter.lowStock,
    warehouseId: filter.warehouseId
  }, reset)
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

onMounted(() => {
  fetchList(true)
  fetchWarehouses({
    limit: 100,
    isDeleted: false,
    sort: 'sort'
  }, true)
})

watch(() => [filter.lowStock, filter.warehouseId], () => fetchList(true))

const handleSearch = useDebounceFn((val: string) => {
  filter.search = val
  fetchList(true)
}, 500)

const viewMode = ref<'list' | 'grid'>('list')

// Details Modal
const showStockModal = ref(false)
const selectedItem = ref<any>(null)

const openStockDetail = (item: any) => {
  selectedItem.value = item
  showStockModal.value = true
}
// Adjustment Slideover
const isAdjustmentOpen = ref(false)
const isConfirmOpen = ref(false)
const adjustmentType = ref<'import' | 'export' | 'transfer'>('import')
const selectedAdjustmentItem = ref<any>(null)
const adjustmentFormRef = ref()

const openAdjustment = (type: 'import' | 'export' | 'transfer', item?: any) => {
  adjustmentType.value = type
  if (item) {
    selectedAdjustmentItem.value = {
      item: item.itemId,
      variant: item.variantId || null,
      quantity: 1,
      unitCost: item.costPrice || 0
    }
  } else {
    selectedAdjustmentItem.value = null
  }
  isAdjustmentOpen.value = true
}

watch(isAdjustmentOpen, (val) => {
  if (!val) {
    selectedAdjustmentItem.value = null
  }
})

const onAdjustmentSuccess = () => {
  isAdjustmentOpen.value = false
  fetchList(true)
}

const handleAdjustmentSubmit = () => {
  isConfirmOpen.value = true
}

const confirmAdjustment = () => {
  adjustmentFormRef.value?.submit()
  isConfirmOpen.value = false
}

const actionItems = computed(() => [
  [
    {
      label: t('inventory.import'),
      icon: 'i-lucide-download',
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: () => openAdjustment('import')
    },
    {
      label: t('inventory.export'),
      icon: 'i-lucide-upload',
      ui: { itemLeadingIcon: 'text-info' },
      onSelect: () => openAdjustment('export')
    },
    {
      label: t('inventory.transfer'),
      icon: 'i-lucide-move-horizontal',
      ui: { itemLeadingIcon: 'text-warning' },
      onSelect: () => openAdjustment('transfer')
    }
  ]
])

const getRowActions = (item: any) => [
  [
    {
      label: t('common.view'),
      icon: 'i-lucide-eye',
      onSelect: () => openStockDetail(item)
    }
  ],
  [
    {
      label: t('inventory.import'),
      icon: 'i-lucide-download',
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: () => openAdjustment('import', item)
    },
    {
      label: t('inventory.export'),
      icon: 'i-lucide-upload',
      ui: { itemLeadingIcon: 'text-info' },
      onSelect: () => openAdjustment('export', item)
    },
    {
      label: t('inventory.transfer'),
      icon: 'i-lucide-move-horizontal',
      ui: { itemLeadingIcon: 'text-warning' },
      onSelect: () => openAdjustment('transfer', item)
    }
  ]
]
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <!-- <h1 class="text-2xl font-bold">{{ $t('inventory.management') }}</h1> -->
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('inventory.management') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('inventory.description') }}
        </div>
      </div>
    </div>
    <div class="flex gap-2">
      <UButton :to="localePath('/inventory/purchase-orders')" color="info" variant="soft" icon="i-lucide-shopping-cart"
        :label="$t('inventory.purchase_orders')" class="hidden md:flex" />
      <UButton :to="localePath('/inventory/purchase-orders/create')" color="primary" icon="i-lucide-plus" variant="soft"
        :label="$t('inventory.new_purchase_orders')" class="hidden md:flex" />
      <UDropdownMenu :items="actionItems">
        <UButton color="neutral" variant="ghost" icon="i-lucide-bolt" :label="t('common.actions')"
          class="hidden md:flex" />
      </UDropdownMenu>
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
          <USelectMenu v-model="filter.warehouseId" :items="warehousesOptions" value-key="value" label-key="label"
            :placeholder="$t('inventory.warehouse')" class="w-full" clearable
            :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
            <template #empty>{{ $t('common.no_data') }}</template>
          </USelectMenu>

          <UCheckbox v-model="filter.lowStock" :label="$t('inventory.low_stock') || 'Low Stock Only'" color="primary"
            class="flex items-center" />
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
    <LazyGridList :items="inventories" :columns="columns" :loading="loading.stock" :has-more="canLoadMoreStock"
      v-model:selected="inventoriesSelected" v-model:view-mode="viewMode" :action-options="getRowActions"
      @load-more="fetchList" @refresh="fetchList(true)" @click="openStockDetail">
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
      <!-- Product Column -->
      <template #product="{ item }">
        <div class="flex items-center gap-3 py-1">
          <UAvatar :src="getImage(item?.thumbnail)" size="md" :alt="getLocalizedValue(item.title)"
            @click.stop="openPreviewModal(item.thumbnail)" />
          <div class="flex flex-col min-w-0">
            <div class="text-sm font-medium truncate">
              {{ getLocalizedValue(item.title) }}
            </div>
            <div class="text-xs text-gray-500 font-mono">
              <span>{{ item.sku }}</span>
              <template v-if="item.variantAttributes?.length">
                <span class="text-gray-300">|</span>
                <div class="flex gap-1">
                  <UBadge v-for="(attr, idx) in item.variantAttributes" :key="idx" size="sm" variant="outline"
                    color="neutral" class="px-1 py-0 h-4">
                    {{ attr.v }}
                  </UBadge>
                </div>
              </template>
            </div>
          </div>
        </div>
      </template>

      <!-- Cost Price -->
      <template #costPrice="{ item }">
        <span class="text-xs font-medium text-gray-600 dark:text-gray-400">
          {{ formatCurrency(item.costPrice) }}
        </span>
      </template>

      <!-- Quantities -->
      <template #onHand="{ item }">
        <span class="text-sm font-medium">{{ $n(item.quantityOnHand) }}</span>
      </template>

      <template #reserved="{ item }">
        <span :class="['text-sm', item.quantityReserved > 0 ? 'text-orange-500 font-medium' : 'text-gray-400']">
          {{ $n(item.quantityReserved) }}
        </span>
      </template>

      <template #available="{ item }">
        <span
          :class="['text-sm font-medium', item.available <= 0 ? 'text-error-500' : (item.isLowStock ? 'text-warning-500' : 'text-primary-600')]">
          {{ $n(Math.max(0, item.available)) }}
        </span>
      </template>

      <template #incoming="{ item }">
        <UButton v-if="item.incoming > 0" variant="link" :padded="false" color="info" size="xs"
          class="font-bold underline decoration-dotted"
          @click.stop="navigateTo(localePath({ path: '/inventory/purchase-orders', query: { q: item.sku } }))">
          +{{ $n(item.incoming) }}
        </UButton>
        <span v-else class="text-gray-300">-</span>
      </template>

      <!-- Status Column -->
      <template #status="{ item }">
        <UBadge v-if="item.quantityOnHand <= 0" color="error" variant="soft" size="sm">
          {{ $t('products.out_of_stock') || 'Out of Stock' }}
        </UBadge>
        <UBadge v-else-if="item.isLowStock" color="warning" variant="soft" size="sm">
          {{ $t('inventory.low_stock') || 'Low Stock' }}
        </UBadge>
        <UBadge v-else color="info" variant="soft" size="sm">
          {{ $t('products.in_stock') || 'In Stock' }}
        </UBadge>
      </template>

      <!-- Actions Column -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getRowActions(item)" :ui="{ content: 'w-48' }">
          <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis-vertical" size="sm" @click.stop />
        </UDropdownMenu>
      </template>

      <!-- Mobile Content (Swipe Card) -->
      <template #mobile-content="{ item }">
        <div class="flex gap-3">
          <UAvatar :src="getImage(item?.thumbnail)" size="lg" :alt="getLocalizedValue(item.title)"
            @click.stop="openPreviewModal(item.thumbnail)" />
          <div class="flex-1 min-w-0">
            <div class="font-bold truncate text-sm">
              {{ getLocalizedValue(item.title) }}
            </div>
            <div class="text-xs text-gray-500 flex items-center gap-1">
              <span class="font-mono">{{ item.sku }}</span>
            </div>

            <div class="grid grid-cols-3 gap-2 mt-2 border-t border-gray-100 dark:border-gray-800 pt-2 text-center">
              <div class="flex flex-col">
                <span class="text-[10px] text-gray-400 uppercase tracking-tighter">
                  {{ $t('inventory.on_hand') }}
                </span>
                <span class="text-xs font-bold">{{ item.quantityOnHand }}</span>
              </div>
              <div class="flex flex-col border-x border-gray-50 dark:border-gray-800">
                <span class="text-[10px] text-gray-400 uppercase tracking-tighter">
                  {{ $t('inventory.available') }}
                </span>
                <span class="text-xs font-bold text-primary">{{ item.available }}</span>
              </div>
              <div class="flex flex-col">
                <span class="text-[10px] text-gray-400 uppercase tracking-tighter">
                  {{ $t('inventory.incoming') }}
                </span>
                <span class="text-xs font-bold text-info">{{ item.incoming || 0 }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span>{{ inventories.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.stock" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMoreStock && inventories.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-2">
      <UDropdownMenu :items="actionItems">
        <UButton color="neutral" variant="ghost" icon="i-lucide-bolt" :label="t('common.actions')" class="md:hidden" />
      </UDropdownMenu>
      <UButton :to="localePath('/inventory/purchase-orders/create')" color="primary" variant="soft" icon="i-lucide-plus"
        :label="$t('common.create')" class="md:hidden" />
    </div>
  </div>

  <!-- Stock Detail Slideover -->
  <!-- :title="$t('inventory.stock_by_warehouse') || 'Stock by Warehouse'" -->
  <LazyBaseResponsiveSlideover v-model:open="showStockModal" :title="getLocalizedValue(selectedItem?.title)"
    :description="selectedItem?.sku"
    :ui="{ content: 'w-screen sm:max-w-4xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #body>
      <LazyInventoryStockItemDetails v-if="selectedItem?.itemId" :item-id="selectedItem.itemId"
        :variant-id="selectedItem.variantId || undefined" />
    </template>
  </LazyBaseResponsiveSlideover>
  <!-- Adjustment Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="isAdjustmentOpen" :title="t(`inventory.${adjustmentType}`)">
    <template #body>
      <LazyInventoryStockAdjustmentForm v-if="isAdjustmentOpen" ref="adjustmentFormRef"
        :key="`${adjustmentType}-${selectedAdjustmentItem?.item || 'new'}`" :type="adjustmentType"
        :initial-item="selectedAdjustmentItem" @success="onAdjustmentSuccess" @close="isAdjustmentOpen = false" />
    </template>
    <template #footer>
      <!-- <UButton color="neutral" variant="ghost" @click="isAdjustmentOpen = false">
        {{ t('common.cancel') }}
      </UButton> -->
      <UButton color="primary" :loading="loading.action" variant="soft" @click="handleAdjustmentSubmit">
        {{ t('common.update') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Confirm Modal -->
  <LazyBaseConfirmModal v-model="isConfirmOpen" :title="t('confirm.title')"
    :description="t('inventory.confirm_adjustment_desc')" :confirm-label="t('common.confirm')"
    :cancel-label="t('common.cancel')" color="primary" :loading="loading.action" @confirm="confirmAdjustment" />

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
</template>
