<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
definePageMeta({ layout: 'customer' })
const { t } = useI18n()
const {
  cart,
  addToCart: addToCartComposable,
  getItemPrice,
  hasAvailableStock
  // getStockDisplay
} = useCustomerOrder()
const {
  items,
  total,
  loading,
  fetchItems: fetchCatalogItems,
  fetchProduct
} = useCustomerCatalog()
const { categories } = useAdminItemCategory()
const { fetchKeywords, tagOptions } = useAdminKeyword()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()
const toast = useToast()

// State
const filter = reactive({
  q: '',
  categories: [],
  limit: 20,
  sort: 'sort',
  cursor: null
})
const canLoadMore = computed(() => !!filter.cursor)
// const loading = ref(false) // Removed local loading
// const items = ref<any[]>([]) // Removed local items
// const categories = ref<any[]>([]) // Removed local categories
// const total = ref(0) // Removed local total
const viewMode = ref<'list' | 'grid'>('grid')
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const showDetailsModal = ref(false)
const selectedItem = ref<any>(null)
const itemLoading = ref(false)
const showScanner = ref(false)
const quantity = ref(1)
const activeTab = ref('0')
// GridList Columns (for list view)
const columns = [
  { key: 'image', label: 'Item', class: 'flex-[2]' },
  { key: 'price', label: 'Price', class: 'flex-1' },
  { key: 'stock', label: 'Stock', class: 'flex-1' }
  // { key: 'actions', label: '', class: 'w-32' }
]

// Computed
const cartItemCount = computed(() => cart.value.reduce((sum, item) => sum + item.quantity, 0))

// Methods
const fetchItems = async (isLoadMore = false) => {
  try {
    if (!isLoadMore) filter.cursor = null
    const { nextCursor: newCursor } = await fetchCatalogItems(filter, isLoadMore)
    filter.cursor = newCursor || null
  } catch (error: any) {
    toast.add({
      title: t('common.error') || 'Error',
      description: error.message,
      color: 'error'
    })
  }
}

const onLoadMore = () => {
  if (canLoadMore.value && !loading.value) {
    fetchItems(true)
  }
}

const handleSearch = useDebounceFn((search: string) => {
  filter.q = search
  fetchItems()
}, 500)

const handleScanDetect = (data: { rawValue: string }) => {
  filter.q = data.rawValue
  showScanner.value = false
  fetchItems()
}

const addToCart = (item: any, qty: number = 1) => {
  if (!hasAvailableStock(item, qty)) {
    toast.add({
      title: t('catalog.out_of_stock'),
      description: t('catalog.item_unavailable'),
      color: 'error'
    })
    return
  }

  addToCartComposable(item._id, undefined, qty)

  toast.add({
    title: t('catalog.added_to_cart') || 'Added to cart',
    description: getLocalizedValue(item.title),
    color: 'success',
    icon: 'i-heroicons-check-circle'
  })
}

const tabs = computed(() => {
  if (!selectedItem.value) return []
  const list = [
    { label: t('common.basic_info'), icon: 'i-lucide-info', slot: 'overview' }
  ]
  if (getLocalizedValue(selectedItem.value.description)) {
    list.push({ label: t('common.description'), icon: 'i-lucide-file-text', slot: 'content' })
  }
  // Show gallery if has gallery OR thumbnail
  if (selectedItem.value.gallery?.length || selectedItem.value.thumbnail?.url) {
    list.push({ label: t('common.gallery'), icon: 'i-lucide-images', slot: 'gallery' })
  }
  return list
})

const getStockDisplay = (item: any): string => {
  if (item.available_stock <= 0) return $t('catalog.out_of_stock')
  if (item.available_stock < 10) return $t('catalog.available_stock', [item.available_stock])
  return $t('catalog.in_stock', [item.available_stock])
}

// Helpers
const getCategoryLabel = (cat: any) => {
  if (typeof cat === 'object' && cat !== null) {
    return getLocalizedValue(cat.title)
  }
  const found = categories.value.find((c: any) => c._id === cat)
  return found ? getLocalizedValue(found.title) : cat
}

const getTagLabel = (tag: any) => {
  if (typeof tag === 'object' && tag !== null) {
    return getLocalizedValue(tag.title) || getLocalizedValue(tag.name) || tag
  }

  const found = tagOptions.value.find((t: any) => t._id === tag)
  return found ? getLocalizedValue(found.title) : tag
}

const discountPercent = computed(() => {
  if (!selectedItem.value) return 0
  const base = selectedItem.value.basePrice || 0
  const sale = selectedItem.value.salePrice || 0
  if (base <= 0 || sale <= 0 || sale >= base) return 0
  return Math.round(((base - sale) / base) * 100)
})

const getDropdownItems = (item: any) => {
  return [
    [
      {
        label: t('common.view_image'),
        icon: 'lucide:image-upscale',
        onClick: () => openPreviewModal(item.thumbnail)
      },
      {
        label: t('common.view_details'),
        icon: 'i-heroicons-eye',
        onClick: () => handleItemClick(item)
      }
    ],
    [{
      label: t('catalog.add_to_cart'),
      icon: 'i-heroicons-shopping-cart',
      disabled: !hasAvailableStock(item, 1),
      onClick: () => addToCart(item)
    }]
  ]
}

const handleItemClick = async (item: any) => {
  activeTab.value = '0'
  quantity.value = 1
  selectedItem.value = item // Show immediate data first
  showDetailsModal.value = true
  itemLoading.value = true

  try {
    // Fetch full details including potentially fresher stock/variants info
    const fullItem = await fetchProduct(item._id)
    if (fullItem) {
      selectedItem.value = fullItem
    }
  } catch (e) {
    console.error('Failed to fetch item details', e)
  } finally {
    itemLoading.value = false
  }
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

// Lifecycle
onMounted(() => {
  fetchItems()
  fetchKeywords({ scope: ['content', 'share'] })
})
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-2 sm:px-2">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('catalog.title') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('catalog.description') }}
        </div>
      </div>
    </div>
    <!-- <div class="flex items-center gap-2">
      <UChip :text="cartItemCount" color="error" :show="cartItemCount > 0" size="2xl"
        :ui="{ base: 'text-white w-4 h-4' }">
        <UButton icon="i-lucide-shopping-cart" color="primary" variant="soft" size="lg"
          @click="navigateTo('/customer/cart')" />
      </UChip>
    </div> -->
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('products.search_placeholder')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template #trailing>
        <div class="flex items-center">
          <UButton v-if="filter.q?.length" color="neutral" variant="link" size="sm" icon="i-lucide-circle-x"
            aria-label="Clear input" @click="handleSearch('')" />
          <UTooltip :text="$t('common.scan_code')">
            <UButton color="neutral" variant="ghost" icon="i-lucide-scan-qr-code" size="sm"
              @click="showScanner = true" />
          </UTooltip>
        </div>
      </template>
    </UInput>

    <LazySharedCategoryUTree v-model="filter.categories" multiple type="product" mode="popover"
      :placeholder="$t('categories.product')" class="w-30 md:w-50 shrink-0" @change="fetchItems()" />

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton :icon="viewMode === 'grid' ? 'i-heroicons-squares-2x2' : 'i-heroicons-list-bullet'" color="neutral"
        variant="soft" @click="viewMode = viewMode === 'grid' ? 'list' : 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="items" :columns="columns" :loading="loading" :view-mode="viewMode"
      @update:view-mode="viewMode = $event" @click="handleItemClick" @load-more="onLoadMore"
      storage-key="portal-catalog" hide-header :action-options="getDropdownItems" actions-button-visibility="list"
      gridCols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <!-- Desktop List View Columns -->
      <template #image="{ item }">
        <div class="flex flex-col gap-2">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0">
              <NuxtImg v-if="getImage(item.thumbnail)" :src="getImage(item.thumbnail)"
                :alt="getLocalizedValue(item.title)" class="w-full h-full object-cover" width="48" height="48"
                loading="lazy" @click.stop="openPreviewModal(item.thumbnail)" />
              <UIcon v-else name="i-heroicons-photo" class="w-full h-full text-gray-400" />
            </div>
            <div class="min-w-0">
              <p class="font-semibold truncate">{{ getLocalizedValue(item.title) }}</p>
              <p class="text-xs text-gray-500 truncate">{{ item.sku }}</p>
            </div>
          </div>
          <div class="text-xs text-gray-500 truncate">
            {{ getLocalizedValue(item.shortDesc) || 'N/A' }}
          </div>
        </div>
      </template>

      <template #price="{ item }">
        <div class="flex gap-2 items-center">
          <span v-if="item.salePrice && item.salePrice < item.basePrice" class="text-xs text-gray-400 line-through">
            {{ formatCurrency(item.basePrice) }}
          </span>
          <span class="font-bold text-primary-500">
            {{ formatCurrency(getItemPrice(item)) }}
          </span>
        </div>
      </template>

      <template #stock="{ item }">
        <UBadge :color="item.available_stock > 0 ? 'primary' : 'error'" variant="soft">
          {{ getStockDisplay(item) }}
        </UBadge>
      </template>

      <!-- Mobile/Grid Card Content -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col h-full gap-3">
          <!-- Item Image -->
          <div class="relative aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0">
            <NuxtImg v-if="getImage(item.thumbnail)" :src="getImage(item.thumbnail)"
              :alt="getLocalizedValue(item.title)" class="w-full h-full object-cover" width="400" height="400"
              loading="lazy" @click.stop="openPreviewModal(item.thumbnail)" />
            <div v-else class="w-full h-full flex items-center justify-center">
              <UIcon name="i-heroicons-photo" class="text-6xl text-gray-400" />
            </div>

            <!-- Stock Badge -->
            <UBadge :color="item.available_stock > 0 ? 'primary' : 'error'" variant="solid"
              class="absolute top-2 right-2" :ui="{ base: 'text-white' }">
              {{ getStockDisplay(item) }}
            </UBadge>
          </div>

          <!-- Item Info -->
          <div class="flex-1 flex flex-col min-w-0">
            <h3 class="font-semibold text-lg line-clamp-2 mb-1">
              {{ getLocalizedValue(item.title) || $t('common.unknown_item') }}
            </h3>

            <p class="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 mb-2">
              {{ getLocalizedValue(item.shortDesc) || 'N/A' }}
            </p>

            <!-- Price -->
            <div class="flex items-center justify-between mb-3 mt-auto">
              <div class="flex gap-2 items-center">
                <span v-if="item.salePrice && item.salePrice < item.basePrice"
                  class="text-xs text-gray-400 line-through">
                  {{ formatCurrency(item.basePrice) }}
                </span>
                <span class="text-xl font-bold text-primary-500">
                  {{ formatCurrency(getItemPrice(item)) }}
                </span>
              </div>
            </div>

            <!-- Add to Cart Button -->
            <UButton block color="primary" variant="soft" :disabled="!hasAvailableStock(item, 1)"
              @click.stop="addToCart(item)">
              <UIcon name="i-heroicons-shopping-cart" class="mr-2" />
              {{ $t('catalog.add_to_cart') }}
            </UButton>
          </div>
        </div>
      </template>
      <!-- Empty State -->
      <template #empty>
        <div class="text-center py-12">
          <UIcon name="i-heroicons-shopping-bag" class="text-6xl text-gray-400 mb-4" />
          <p class="text-xl text-gray-500">{{ $t('catalog.no_items') }}</p>
        </div>
      </template>

      <!-- Load More Footer -->
      <template #footer>
        <div v-if="canLoadMore" class="flex justify-center p-4">
          <UButton :loading="loading" @click="onLoadMore" variant="soft">{{ $t('common.load_more') }}</UButton>
        </div>
      </template>
    </LazyGridList>
  </div>

  <!-- Premium Absolute Footer (Glassmorphism) -->
  <div
    class="absolute -bottom-1 left-0 right-0 z-30 h-16 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-t border-white/20 dark:border-gray-800/50 flex items-center justify-between px-6 shadow-[0_-8px_32px_-12px_rgba(0,0,0,0.1)] transition-all duration-300 pb-safe">
    <!-- Left: Scanner (Always visible) -->
    <div class="flex items-center">
      <UTooltip :text="$t('common.scan_code')">
        <UButton color="secondary" variant="soft" icon="i-lucide-scan-qr-code"
          class="rounded-2xl px-5 py-3 font-bold transition-all" @click="showScanner = true" />
      </UTooltip>
    </div>

    <!-- Center: Dynamic Info (Stats on Desktop, Status on Mobile) -->
    <div class="flex-1 flex justify-center items-center overflow-hidden">
      <!-- Desktop Stats -->
      <div class="hidden md:flex flex-col items-center">
        <!-- <span class="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mb-0.5">
          {{ $t('products.items') }}
        </span> -->
        <span class="text-sm font-bold text-primary-500">{{ total || 0 }} {{ $t('products.items') }}</span>
      </div>

      <!-- Mobile/Tablet Status Pill -->
      <div v-if="loading"
        class="flex items-center gap-2 px-4 py-2 bg-primary/10 dark:bg-primary-900/30 rounded-full border-primary/20 animate-pulse">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-4 text-primary" />
        <span class="text-[11px] font-black text-primary uppercase tracking-wider">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && items.length > 0"
        class="flex md:hidden items-center gap-1.5 opacity-40 px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-full">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        <span class="text-[10px] font-bold uppercase">{{ $t('common.no_more_data') }}</span>
      </div>
    </div>

    <!-- Right: Cart Checkout -->
    <div class="flex items-center">
      <div
        class="hidden lg:flex flex-col items-end mr-4 pr-4 border-r border-gray-200 dark:border-gray-800 h-10 justify-center">
        <span class="text-[9px] font-black text-gray-400 uppercase tracking-widest">{{ $t('common.selected') }}</span>
        <span class="text-xs text-gray-600 font-bold">{{ cartItemCount }} {{ $t('products.items') }}</span>
      </div>

      <UChip :text="cartItemCount" color="error" :show="cartItemCount > 0" size="2xl"
        :ui="{ base: 'text-white font-black min-w-5 h-5 shadow-sm ring-2 ring-white dark:ring-gray-900 ring-offset-0' }">
        <UButton icon="i-lucide-shopping-cart" color="primary" variant="soft"
          class="rounded-2xl px-5 py-3 font-bold transition-all" @click="navigateTo('/customer/cart')">
          <span class="hidden sm:inline ml-2">{{ $t('catalog.view_cart') }}</span>
        </UButton>
      </UChip>
    </div>
  </div>

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Scanner Slideover -->
  <LazyBaseResponsiveSlideover v-model="showScanner" :title="$t('common.scan_code')">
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
        {{ $t('common.close') }}
      </UButton>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Item Details Slideover -->
  <LazyBaseResponsiveSlideover v-if="showDetailsModal" v-model="showDetailsModal"
    :title="getLocalizedValue(selectedItem.title)" :description="selectedItem.sku"
    :ui="{ content: 'w-screen sm:max-w-2xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template v-if="selectedItem" #body>
      <UTabs v-model="activeTab" :items="tabs" class="w-full h-full flex flex-col"
        :ui="{ list: 'sticky mb-4 top-0 z-10 py-1 flex-nowrap overflow-x-auto', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0' }">
        <!-- Overview Tab -->
        <template #overview>
          <div class="p-1 space-y-8 h-full overflow-y-auto custom-scrollbar">
            <div class="flex flex-col md:flex-row gap-8">
              <!-- Image -->
              <div
                class="w-full md:w-60 h-60 shrink-0 mx-auto md:mx-0 rounded-3xl overflow-hidden bg-white dark:bg-gray-800/50 relative group cursor-pointer border border-gray-100 dark:border-gray-800 shadow-sm"
                @click="openPreviewModal(selectedItem.thumbnail)">
                <NuxtImg v-if="getImage(selectedItem.thumbnail)" :src="getImage(selectedItem.thumbnail)"
                  :alt="getLocalizedValue(selectedItem.title)"
                  class="w-full h-full object-cover transition-transform group-hover:scale-110" width="240"
                  height="240" />
                <div v-else class="w-full h-full flex items-center justify-center">
                  <UIcon name="i-heroicons-photo" class="text-6xl text-gray-200" />
                </div>
                <div
                  class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center backdrop-blur-[1px]">
                  <UIcon name="i-lucide-expand"
                    class="text-white text-3xl transform scale-75 group-hover:scale-100 transition-transform font-bold" />
                </div>
              </div>

              <!-- Main Info -->
              <div class="flex-1 flex flex-col justify-center gap-3">
                <div class="flex flex-col">
                  <div class="flex items-center gap-2 mb-1.5" v-if="selectedItem.type === 'variable'">
                    <UBadge color="info" variant="soft" size="xs"
                      class="font-black text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-md">
                      {{ $t('products.variable_product') }}
                    </UBadge>
                  </div>
                  <div v-if="selectedItem.salePrice && selectedItem.salePrice < selectedItem.basePrice"
                    class="flex items-center gap-2 mb-1">
                    <span class="text-xs text-error-500 line-through opacity-70 font-bold">
                      {{ formatCurrency(selectedItem.basePrice) }}
                    </span>
                    <UBadge v-if="discountPercent > 0" color="error" variant="subtle" size="xs"
                      class="font-black px-1 py-0 rounded-md text-[9px]">
                      -{{ discountPercent }}%
                    </UBadge>
                  </div>
                  <div class="text-3xl font-black text-primary-600 tracking-tighter tabular-nums">
                    {{ formatCurrency(getItemPrice(selectedItem)) }}
                  </div>
                </div>

                <div class="flex items-center gap-3">
                  <UBadge :color="selectedItem.available_stock > 0 ? 'success' : 'error'" size="md" variant="soft"
                    class="px-3 py-1 rounded-lg font-black text-[10px] uppercase tracking-wider">
                    <UIcon
                      :name="selectedItem.available_stock > 0 ? 'i-lucide-check-circle-2' : 'i-lucide-alert-triangle'"
                      class="mr-1.5 size-3.5" />
                    {{ getStockDisplay(selectedItem) }}
                  </UBadge>
                </div>
              </div>
            </div>

            <USeparator class="opacity-30" />

            <!-- Meta Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
              <!-- Categories -->
              <div v-if="selectedItem.categories && selectedItem.categories.length > 0" class="space-y-3">
                <h4 class="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 flex items-center gap-2">
                  <UIcon name="i-lucide-layout-grid" class="size-3" />
                  {{ $t('common.categories') }}
                </h4>
                <div class="flex flex-wrap gap-1.5">
                  <template v-for="cat in selectedItem.categories" :key="typeof cat === 'object' ? cat._id : cat">
                    <UBadge color="primary" variant="soft" size="sm"
                      class="rounded-md px-2 py-0.5 font-bold text-[10px]">
                      {{ getCategoryLabel(cat) }}
                    </UBadge>
                  </template>
                </div>
              </div>

              <!-- Tags -->
              <div v-if="selectedItem.tags && selectedItem.tags.length > 0" class="space-y-3">
                <h4 class="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 flex items-center gap-2">
                  <UIcon name="i-lucide-tags" class="size-3" />
                  {{ $t('common.tags') }}
                </h4>
                <div class="flex flex-wrap gap-1.5">
                  <UBadge v-for="tag in selectedItem.tags" :key="typeof tag === 'object' ? tag._id : tag"
                    color="neutral" variant="soft" size="sm"
                    class="rounded-md px-2 py-0.5 text-[10px] italic bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                    #{{ getTagLabel(tag) }}
                  </UBadge>
                </div>
              </div>

              <!-- Attributes -->
              <div v-if="selectedItem.attributes?.length" class="space-y-3">
                <h4 class="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 flex items-center gap-2">
                  <UIcon name="i-lucide-list" class="size-3" />
                  {{ $t('products.attributes') }}
                </h4>
                <div class="space-y-1.5">
                  <div v-for="attr in selectedItem.attributes" :key="attr._id"
                    class="flex justify-between items-center text-[11px]">
                    <span class="text-gray-500">{{ getLocalizedValue(attr.title) }}</span>
                    <span class="font-bold text-gray-900 dark:text-gray-100">{{ attr.v || attr.value }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Description summary if not using separate tab or just a snippet -->
            <div v-if="selectedItem.shortDesc" class="space-y-3">
              <h4 class="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 flex items-center gap-2">
                <UIcon name="i-lucide-align-left" class="size-3" />
                {{ $t('common.summary') }}
              </h4>
              <div class="bg-gray-50 dark:bg-gray-800/20 rounded-xl p-3 border border-gray-100 dark:border-gray-800/50">
                <p class="text-[13px] text-gray-600 dark:text-gray-400 leading-relaxed italic"
                  v-html="getLocalizedValue(selectedItem.shortDesc)">
                </p>
              </div>
            </div>
          </div>
        </template>

        <template #content>
          <div
            class="bg-white dark:bg-gray-950 p-8 rounded-2xl border border-gray-200 dark:border-gray-800 h-full overflow-y-auto custom-scrollbar pb-32 prose prose-sm dark:prose-invert max-w-none">
            <div v-if="getLocalizedValue(selectedItem.description)"
              v-html="getLocalizedValue(selectedItem.description)" />
            <div v-else class="flex flex-col items-center justify-center py-20 text-gray-400 italic">
              <UIcon name="i-lucide-file-text" class="w-12 h-12 opacity-20 mb-4" />
              <p>{{ t('common.no_data') }}</p>
            </div>
          </div>
        </template>

        <!-- Gallery Tab -->
        <template #gallery>
          <div class="p-6 h-full overflow-y-auto custom-scrollbar pb-32">
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
              <!-- Reusable images array or fallback to thumbnail -->
              <template v-if="selectedItem.gallery?.length">
                <div v-for="(img, idx) in selectedItem.gallery" :key="idx"
                  class="aspect-square rounded-2xl overflow-hidden border-2 border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 cursor-pointer hover:ring-2 hover:ring-primary-500 transition-all group relative"
                  @click="openPreviewModal(img)">
                  <NuxtImg :src="getImage(img)" :alt="img.display_name" loading="lazy"
                    class="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                  <div
                    class="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <UIcon name="i-lucide-expand" class="text-white text-2xl drop-shadow-md" />
                  </div>
                </div>
              </template>
              <template v-else-if="selectedItem.thumbnail?.url">
                <div
                  class="aspect-square rounded-2xl overflow-hidden border-2 border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 cursor-pointer hover:ring-2 hover:ring-primary-500 transition-all group relative"
                  @click="openPreviewModal(selectedItem.thumbnail)">
                  <NuxtImg :src="getImage(selectedItem.thumbnail)" :alt="getLocalizedValue(selectedItem.title)"
                    loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                  <div
                    class="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <UIcon name="i-lucide-expand" class="text-white text-2xl drop-shadow-md" />
                  </div>
                </div>
              </template>
            </div>
          </div>
        </template>
      </UTabs>
    </template>

    <template #footer>
      <div v-if="selectedItem" class="flex items-center gap-4 w-full p-2">
        <div
          class="flex items-center bg-gray-100 dark:bg-gray-800 rounded-2xl p-1 shrink-0 border border-gray-200 dark:border-gray-700">
          <UButton icon="i-lucide-minus" color="neutral" variant="ghost" size="sm" class="rounded-xl w-10 h-10"
            :disabled="quantity <= 1" @click="quantity--" />
          <span class="w-12 text-center font-black text-lg tabular-nums text-primary-600">{{ quantity }}</span>
          <UButton icon="i-lucide-plus" color="neutral" variant="ghost" size="sm" class="rounded-xl w-10 h-10"
            :disabled="!hasAvailableStock(selectedItem, quantity + 1)" @click="quantity++" />
        </div>
        <UButton block color="primary" icon="i-lucide-shopping-cart" size="xl"
          class="flex-1 h-12 rounded-2xl transition-all text-base" variant="soft"
          :disabled="!hasAvailableStock(selectedItem, quantity)" :loading="itemLoading"
          @click="addToCart(selectedItem, quantity); showDetailsModal = false">
          {{ $t('catalog.add_to_cart') }}
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
