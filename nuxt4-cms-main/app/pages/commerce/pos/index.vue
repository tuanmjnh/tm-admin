<script setup lang="ts">
const localePath = useLocalePath()
const toast = useToast()
const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { getLocalizedValue } = useContentLocale()
// Composables
const {
  cart,
  loading: posLoading,
  addToCartFlattened,
  checkout,
  cartTotal,
  discountAmount,
  note,
  hasAvailableStock,
  useBarcodeScanner,
  posSearch
} = usePosSession()

const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()

// State
const items = ref<any[]>([])
const itemsLoading = reactive({ list: false })
const canLoadMore = ref(false)
const nextCursor = ref<string | null>(null)

const filter = reactive({
  q: '',
  categories: [] as any[],
  warehouse: null,
  viewMode: 'grid' as 'grid' | 'list',
  itemsSelected: [] as any[]
})

const isCartOpen = ref(false)
const { viewMode: storedView } = useAdminGridView('pos-products-view-mode')
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

// Item Details Modal
const showDetailsModal = ref(false)
const selectedItemId = ref<string | undefined>(undefined)
const selectedItem = ref<any>(null)

const openItemDetails = (item: any) => {
  selectedItem.value = item
  selectedItemId.value = item.itemId || item._id
  showDetailsModal.value = true
}

// Variant Selection
const showVariantModal = ref(false)
const selectedItemForVariant = ref<any>(null)

const openVariantSelector = (item: any) => {
  selectedItemForVariant.value = item
  showVariantModal.value = true
}

// Scanner State
const showScanner = ref(false)
const handleScanDetect = (data: { rawValue: string }) => {
  filter.q = data.rawValue
  showScanner.value = false
  onSearch()
}

// Checkout Confirmation
const showCheckoutConfirm = ref(false)
const showInvoiceModal = ref(false)
const orderResult = ref<any>(null)

const onConfirmCheckout = async () => {
  const result = await checkout('cash', filter.warehouse || undefined)
  if (result) {
    orderResult.value = result
    showCheckoutConfirm.value = false
    isCartOpen.value = false
    // Refresh catalog to show correct stock
    await fetchProducts(true)

    // Update selected item if details modal is open
    if (showDetailsModal.value && selectedItemId.value) {
      const freshItem = items.value.find(i => (i.itemId || i._id) === selectedItemId.value)
      if (freshItem) selectedItem.value = freshItem
    }
  }
}

// Sync viewMode with storedView
watch(() => filter.viewMode, (val) => {
  storedView.value = val
})

// Columns
const columns = computed(() => [
  {
    key: 'product',
    label: t('inventory.items'),
    class: 'flex-1 min-w-[200px] px-2'
  },
  {
    key: 'price',
    label: t('products.price'),
    class: 'w-32 text-right justify-end flex px-2'
  },
  {
    key: 'stock',
    label: t('inventory.on_hand'),
    class: 'w-24 text-center justify-center flex px-2'
  }
])

const getRowActions = (item: any) => [
  [
    {
      label: t('common.add'),
      icon: 'i-lucide-plus',
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: () => handleAddToCart(item)
    }
  ],
  [
    {
      label: t('common.view_details'),
      icon: 'i-lucide-eye',
      onSelect: () => openItemDetails(item)
    }
  ]
]

// Helpers
const warehousesOptions = computed(() => {
  return warehouses.value.map((warehouse) => {
    return {
      value: warehouse._id,
      label: warehouse.title,
      avatar: { src: warehouse.avatar?.url }
    }
  })
})

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

// Barcode Scanner
useBarcodeScanner(() => filter.warehouse)

// Search Debounce
const fetchProducts = async (reset = false) => {
  if (itemsLoading.list) return
  if (!reset && !canLoadMore.value) return
  itemsLoading.list = true

  if (reset) {
    nextCursor.value = null
  }

  const categoryIds = filter.categories?.length
    ? filter.categories.map((c: any) => typeof c === 'string' ? c : (c.value || c._id))
    : undefined

  try {
    const res = await posSearch({
      q: filter.q,
      categories: categoryIds,
      warehouseId: filter.warehouse,
      cursor: nextCursor.value || undefined,
      limit: 20
    })

    if (res?.success) {
      if (reset) {
        items.value = res.data
      } else {
        const existingIds = new Set(items.value.map(i => i._id))
        const newItems = res.data.filter((i: any) => !existingIds.has(i._id))
        items.value = [...items.value, ...newItems]
      }

      nextCursor.value = res.nextCursor
      canLoadMore.value = !!res.nextCursor
    }
  } catch (error) {
    console.error('Failed to fetch POS products:', error)
  } finally {
    itemsLoading.list = false
  }
}

const onSearch = useDebounceFn(() => fetchProducts(true), 300)

watch([() => filter.q, () => filter.categories, () => filter.warehouse], () => onSearch())

onMounted(async () => {
  if (storedView.value) filter.viewMode = storedView.value as any

  await Promise.all([
    fetchWarehouses({ sort: 'sort', limit: 100 }),
    fetchProducts(true)
  ])

  if (warehouses.value.length > 0 && !filter.warehouse) filter.warehouse = warehouses.value[0]?._id || ''
})

// Handlers
const handleAddToCart = (item: any) => {
  if (!filter.warehouse) {
    toast.add({
      title: t('warehouses.select'),
      description: t('warehouses.select_help'),
      color: 'error'
    })
    return
  }

  // Case 2: Browse item is variable
  if (item.isVariable) {
    openVariantSelector(item)
    return
  }

  if (!hasAvailableStock(item, null, 1, filter.warehouse)) {
    toast.add({
      title: t('inventory.low_stock'),
      description: t('inventory.out_of_stock'),
      color: 'error'
    })
    return
  }

  addToCartFlattened(item, 1, filter.warehouse)
  // toast.add({ title: t('pos.added_to_cart') + `: ${item.sku}` })
}

const handleAddToCartVariant = (variant: any) => {
  addToCartFlattened({
    _id: `${selectedItemForVariant.value._id}-${variant._id}`,
    itemId: selectedItemForVariant.value._id,
    variantId: variant._id,
    sku: variant.sku,
    title: selectedItemForVariant.value.title,
    attributes: variant.attributes,
    price: variant.price || selectedItemForVariant.value.price,
    thumbnail: variant.thumbnail || selectedItemForVariant.value.thumbnail,
    stock: variant.stock,
    available: variant.available
  }, 1, filter.warehouse)
  showVariantModal.value = false
  // toast.add({ title: t('pos.added_to_cart') + `: ${variant.sku}` })
}

const handleCheckout = () => {
  showCheckoutConfirm.value = true
}
</script>

<template>
  <div class="min-h-0 h-full flex flex-col lg:flex-row relative">
    <!-- LEFT PANEL: Catalog (65-70%) -->
    <div class="flex-1 flex flex-col min-w-0 h-full">
      <!-- Top Bar: Search & Filter -->
      <div
        class="py-2 md:pr-2 flex gap-2 sm:items-center sm:justify-between sticky top-0 z-20 border-b border-gray-200 dark:border-gray-800">
        <div class="flex items-center gap-2 w-full sm:flex-1">
          <UInput v-model="filter.q" :placeholder="$t('common.search')" class="flex-1"
            :ui="{ trailing: 'pe-1', leading: 'ps-1' }" icon="i-lucide-search">
            <template #leading>
            </template>
            <template #trailing>
              <UButton v-if="filter.q?.length" color="neutral" variant="link" size="sm" icon="i-lucide-circle-x"
                aria-label="Clear input" @click="filter.q = ''" />
              <UTooltip :text="$t('common.scan_code')">
                <UButton color="neutral" variant="ghost" icon="i-lucide-scan-qr-code" size="sm"
                  @click="showScanner = true" />
              </UTooltip>
            </template>
          </UInput>
        </div>

        <div class="flex items-center gap-2">
          <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
            <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
            <template #content>
              <div class="flex flex-col gap-3">
                <UFormField :label="$t('common.categories')">
                  <LazySharedCategoryUTree v-model="filter.categories" multiple type="product" mode="popover"
                    :placeholder="$t('categories.product')" class="w-full" />
                </UFormField>
                <UFormField :label="$t('warehouses.title')">
                  <USelectMenu v-model="filter.warehouse" :items="warehousesOptions"
                    :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value"
                    label-key="label" :placeholder="$t('warehouses.select')" class="w-full" clearable>
                    <template #empty>{{ $t('common.no_data') }}</template>
                  </USelectMenu>
                </UFormField>
              </div>
            </template>
          </UPopover>

          <!-- Desktop View Toggles -->
          <UFieldGroup class="hidden lg:flex shrink-0">
            <UButton icon="i-lucide-list" :color="filter.viewMode === 'list' ? 'primary' : 'neutral'"
              :variant="filter.viewMode === 'list' ? 'solid' : 'ghost'" size="sm" @click="filter.viewMode = 'list'" />
            <UButton icon="i-lucide-layout-grid" :color="filter.viewMode === 'grid' ? 'primary' : 'neutral'"
              :variant="filter.viewMode === 'grid' ? 'solid' : 'ghost'" size="sm" @click="filter.viewMode = 'grid'" />
          </UFieldGroup>
        </div>
      </div>

      <!-- Product List/Grid Area -->
      <div class="flex-1 flex flex-col min-h-0 relative overflow-hidden">
        <LazyGridList :items="items" :columns="columns" :loading="itemsLoading.list" :action-options="getRowActions"
          v-model:view-mode="filter.viewMode" storage-key="pos-products-view-mode" selectable
          v-model:selected="filter.itemsSelected" actions-button-visibility="list" @click="openItemDetails"
          grid-cols="grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3"
          :can-load-more="canLoadMore" @load-more="fetchProducts(false)" @refresh="fetchProducts(true)">
          <template #product="{ item }">
            <div class="flex items-center gap-3 py-1">
              <UAvatar :src="typeof item.thumbnail === 'string' ? item.thumbnail : item.thumbnail?.url" size="md"
                :alt="getLocalizedValue(item.title)" @click.stop="openPreviewModal(item.thumbnail)" />
              <div class="flex flex-col min-w-0">
                <div class="text-sm font-medium truncate">
                  {{ getLocalizedValue(item.title) }}
                </div>
                <div class="text-[10px] text-gray-500 font-mono truncate">
                  {{ item.sku }}
                </div>
                <div class="text-xs text-gray-400 font-mono truncate">
                  {{ getLocalizedValue(item.shortDesc) }}
                </div>
              </div>
            </div>
          </template>

          <template #price="{ item }">
            <span class="text-sm font-bold text-primary-600 dark:text-primary-400">
              {{ formatCurrency(item.price || 0) }}
            </span>
          </template>

          <template #stock="{ item }">
            <UBadge :color="(item.stock || 0) > 10 ? 'success' : (item.stock || 0) > 0 ? 'warning' : 'error'" size="xs"
              variant="subtle">
              {{ item.stock || 0 }}
            </UBadge>
          </template>

          <template #mobile-content="{ item }">
            <div class="flex gap-4">
              <UAvatar :src="typeof item.thumbnail === 'string' ? item.thumbnail : item.thumbnail?.url" size="lg"
                :alt="getLocalizedValue(item.title)" @click.stop="openPreviewModal(item.thumbnail)" />
              <div class="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div>
                  <div class="font-bold truncate text-sm">
                    {{ getLocalizedValue(item.title) }}
                  </div>
                  <div class="text-[10px] text-gray-400 font-mono">
                    {{ item.sku }}
                  </div>
                </div>

                <div class="flex items-center justify-between mt-1">
                  <span class="text-sm font-bold text-primary">
                    {{ formatCurrency(item.price || 0) }}
                  </span>
                  <div class="flex items-center gap-2">
                    <UTooltip :text="$t('products.left')">
                      <UIcon name="i-lucide-package" class="text-gray-400" />
                      <UBadge :color="(item.stock || 0) > 10 ? 'success' : (item.stock || 0) > 0 ? 'warning' : 'error'"
                        size="sm" variant="soft">
                        {{ item.stock || 0 }}
                      </UBadge>
                    </UTooltip>
                  </div>
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between py-2">
              <span class="text-xs text-gray-400 font-mono truncate">{{ getLocalizedValue(item.shortDesc) }}</span>
            </div>
            <UButton block color="primary" variant="soft" :disabled="!hasAvailableStock(item, null, 1)"
              @click.stop="handleAddToCart(item)">
              <UIcon name="i-heroicons-shopping-cart" class="mr-2" />
              {{ $t('catalog.add_to_cart') }}
            </UButton>
          </template>
        </LazyGridList>

        <!-- Absolute Footer Desktop (Glassmorphism) -->
        <div
          class="hidden md:flex absolute w-full -bottom-1 left-0 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px] z-30">
          <!-- Left: Counts & Loader -->
          <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
            <span v-if="filter.itemsSelected.length" class="text-primary-500">{{ filter.itemsSelected.length }}</span>
            <span v-if="filter.itemsSelected.length">/</span>
            <span>{{ items.length || 0 }} {{ $t('common.records') }}</span>
            <div v-if="itemsLoading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
              <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
              <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
            </div>
            <div v-else-if="!canLoadMore && items.length > 0"
              class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs text-nowrap">
              <UIcon name="i-lucide-check-circle" class="size-3.5" />
              {{ $t('common.no_more_data') }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- RIGHT PANEL: Cart & Checkout (Desktop only) -->
    <div class="hidden lg:flex w-[420px] flex-col border-l border-gray-200 dark:border-gray-800 z-20 p-3">
      <LazyCommercePosCartPanel :warehouse-id="filter.warehouse" @checkout-request="handleCheckout" />
    </div>
  </div>

  <!-- Absolute Footer Mobile (Glassmorphism) -->
  <div
    class="md:hidden absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px] z-30">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="filter.itemsSelected.length" class="text-primary-500">{{ filter.itemsSelected.length }}</span>
      <span v-if="filter.itemsSelected.length">/</span>
      <span>{{ items.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="itemsLoading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && items.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs text-nowrap pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>
    <!-- Right: Mobile Cart Toggle -->
    <div class="flex items-center justify-between lg:hidden gap-2">
      <UButton color="secondary" variant="soft" icon="i-lucide-scan-qr-code" :label="$t('common.scan_code')"
        @click="showScanner = true" />
      <UChip :text="cart.length" color="error" :show="cart.length > 0" size="2xl" :ui="{ base: 'text-white w-4 h-4' }">
        <UButton icon="i-lucide-shopping-cart" color="primary" variant="soft" :label="$t('commerce.cart')"
          @click="isCartOpen = true" />
      </UChip>
    </div>
  </div>

  <!-- MOBILE CART SLIDEOVER -->
  <LazyBaseResponsiveSlideover v-model="isCartOpen" :title="t('commerce.cart')">
    <template #body>
      <LazyCommercePosCartPanel :warehouse-id="filter.warehouse" @checkout-request="handleCheckout" hide-footer />
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Scanner Slideover -->
  <LazyBaseResponsiveSlideover v-model="showScanner" :title="t('common.scan_code')">
    <template #body>
      <div class="p-1">
        <LazyCodeReader @detect="handleScanDetect"
          @error="(e: any) => useToast().add({ title: 'Scanner Error', description: e.message, color: 'error' })" />
        <div class="mt-4 text-center text-sm text-gray-500">
          {{ $t('pos.scan_barcode_desc') || 'Point your camera at a barcode to search for products.' }}
        </div>
      </div>
    </template>
    <template #footer>
      <UButton block color="neutral" variant="soft" @click="showScanner = false">
        {{ t('common.close') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Item Details Modal -->
  <LazyBaseResponsiveSlideover v-model:open="showDetailsModal" :title="t('common.details')"
    :ui="{ content: 'w-screen sm:max-w-4xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #body>
      <LazyProductsItemsItemDetails v-if="selectedItem" :item="selectedItem" :item-id="selectedItemId" />
    </template>
    <template #footer>
      <UButton v-if="selectedItem" color="primary" variant="soft" icon="i-heroicons-shopping-cart"
        :disabled="!hasAvailableStock(selectedItem, null, 1, filter.warehouse)"
        @click="handleAddToCart(selectedItem); showDetailsModal = false">
        {{ $t('catalog.add_to_cart') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Variant Selection Modal -->
  <LazyBaseResponsiveSlideover v-model="showVariantModal" :title="t('products.select_variant')">
    <template #body>
      <div v-if="selectedItemForVariant" class="p-4 flex flex-col gap-4">
        <div class="flex items-center gap-4">
          <UAvatar :src="selectedItemForVariant.thumbnail?.url" size="xl" />
          <div>
            <div class="font-bold text-lg">{{ getLocalizedValue(selectedItemForVariant.title) }}</div>
            <div class="text-sm text-gray-500">{{ selectedItemForVariant.sku }}</div>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3">
          <div v-for="variant in selectedItemForVariant.variants" :key="variant._id"
            class="p-3 border border-gray-200 dark:border-gray-800 rounded-lg flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            :class="{ 'opacity-50 cursor-not-allowed': variant.available <= 0 }"
            @click="variant.available > 0 ? handleAddToCartVariant(variant) : null">
            <div class="flex items-center gap-3">
              <UAvatar :src="typeof variant.thumbnail === 'string' ? variant.thumbnail : variant.thumbnail?.url"
                size="sm" />
              <div class="flex flex-col">
                <div class="flex items-center gap-1">
                  <span class="font-medium capitalize">
                    {{variant.attributes?.map((a: any) => a.v).join(' / ')}}
                  </span>
                  <span class="text-[10px] text-gray-500 truncate">
                    {{ variant.sku }}
                  </span>
                </div>
                <div class="text-xs text-gray-500">
                  {{ formatCurrency(variant.price || selectedItemForVariant.price) }}
                </div>
              </div>
            </div>

            <div class="text-right">
              <UBadge :color="variant.available > 10 ? 'success' : variant.available > 0 ? 'warning' : 'error'"
                variant="soft">
                {{ variant.available }} {{ $t('inventory.on_hand') }}
              </UBadge>
            </div>
          </div>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Checkout Confirmation -->
  <LazyBaseConfirmModal v-model="showCheckoutConfirm" :title="t('pos.confirm_checkout')"
    :description="t('pos.confirm_checkout_desc') || 'Are you sure you want to proceed with this checkout?'"
    :confirm-label="t('common.confirm')" :cancel-label="t('common.cancel')" color="primary"
    icon="i-lucide-shopping-cart" :loading="posLoading" @confirm="onConfirmCheckout">
    <template #body>
      <div class="mt-4">
        <UTextarea v-model="note" :placeholder="$t('orders.note_placeholder')" :rows="4" class="w-full"
          :maxlength="1000" aria-describedby="character-count" v-format-text:first />
        <div class="flex justify-end mt-1">
          <span class="text-[10px] text-gray-400 tabular-nums">
            {{ note?.length || 0 }}/1000
          </span>
        </div>
      </div>
    </template>
  </LazyBaseConfirmModal>

  <!-- Invoice Modal -->
  <LazyBaseResponsiveModal v-model="showInvoiceModal" :title="t('orders.invoice')"
    :ui="{ content: 'max-w-4xl', body: 'p-0 overflow-y-auto' }">
    <template #header-right>
      <UButton color="neutral" variant="ghost" icon="i-lucide-x" class="inline-flex sm:hidden"
        @click="showInvoiceModal = false" />
    </template>
    <template #body>
      <CommerceOrdersInvoice v-if="orderResult" :order="orderResult" show-print />
    </template>
  </LazyBaseResponsiveModal>
</template>
