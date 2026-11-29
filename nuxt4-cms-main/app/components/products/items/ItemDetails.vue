<script setup lang="ts">
/**
 * @file ItemDetails.vue
 * @description A comprehensive component to display all details of an item (product).
 * Can be used in POS, Inventory, Products, and other modules.
 * Supports both Simple and Variable items.
 */

const props = defineProps<{
  /** Item ID to fetch details for */
  itemId?: string
  /** Item object if already available */
  item?: Models.Item
  /** Optional variant ID to highlight or focus */
  variantId?: string
  /** Whether to show in a compact mode (e.g. for POS sidebars) */
  compact?: boolean
}>()

const { t, n } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { getLocalizedValue, contentLocale, defaultContentLocale } = useContentLocale()
const { localeWebsiteUrl } = useWebsite()

const localizedKeywords = computed(() => {
  const keywords = (currentItem.value?.seo as any)?.keywords
  if (!keywords) return []
  if (typeof keywords === 'string') return [keywords]
  if (Array.isArray(keywords)) return keywords
  return (keywords[contentLocale.value] || keywords[defaultContentLocale.value] || Object.values(keywords)[0] || []) as string[]
})
const { fetchItem, loading, getUomLabel, getTotalStock, getTotalReserved, fetchSerials } = useAdminItem()
const { fetchStockDetails } = useAdminInventory()
const { tagOptions, fetchKeywords } = useAdminKeyword()
const { fetchOptions } = useSystemData()
const { currentRights } = usePermission()

const priceTypeOptions = ref<any[]>([])
const fetchPriceTypes = async () => {
  const types = await fetchOptions('price_type')
  priceTypeOptions.value = types
}

// Helper for tags mapping
const getTagLabel = (tag: any) => {
  if (typeof tag === 'object' && tag !== null) {
    return getLocalizedValue(tag.title) || getLocalizedValue(tag.name) || tag
  }
  // Find in pre-loaded options
  const found = tagOptions.value.find(t => t._id === tag)
  return found ? getLocalizedValue(found.title) : tag
}

// Internal state
const currentItem = ref<Models.Item | null>(props.item || null)
const stockData = ref<any>(null)
const activeTab = ref('0')
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const isPreviewGalleryOpen = ref(false)
const previewGalleryFile = ref<any>(null)
const isQrViewOpen = ref(false)
const qrCodeVal = ref('')
const isSerialsOpen = ref(false)

const isBarcodeViewOpen = ref(false)
const barcodeVal = ref('')

const showQr = (val: string) => {
  qrCodeVal.value = val
  isQrViewOpen.value = true
}

const showBarcode = (val: string) => {
  barcodeVal.value = val
  isBarcodeViewOpen.value = true
}

// Initialize data
const init = async () => {
  if (props.itemId) {
    currentItem.value = await fetchItem(props.itemId)
    // Fetch stock details for incoming count and other inventory info
    fetchStockDetails(props.itemId).then(res => {
      stockData.value = res
    })
  }
  if (tagOptions.value.length === 0) {
    fetchKeywords({ scope: ['content', 'share'] })
  }
  fetchPriceTypes()
}
onMounted(() => {
  init()
})

watch(() => props.itemId, () => {
  init()
})

watch(() => props.item, (newVal) => {
  if (newVal) currentItem.value = newVal
})

// Tab configuration
const tabs = computed(() => {
  if (!currentItem.value) return []

  const list = [
    { label: t('common.general_info'), icon: 'i-lucide-info', slot: 'overview' },
    { label: t('common.gallery'), icon: 'i-lucide-images', slot: 'gallery' },
    { label: t('common.content'), icon: 'i-lucide-file-text', slot: 'content' },
    { label: t('common.seo_info'), icon: 'i-lucide-search', slot: 'seo' }
  ]

  if (currentItem.value.attributes?.length) {
    list.push({ label: t('common.attributes'), icon: 'i-lucide-list', slot: 'specs' })
  }

  // if (currentItem.value.type === 'variable') {
  //   list.push({ label: t('products.variations'), icon: 'i-lucide-layers', slot: 'variants' })
  //   list.push({ label: t('products.variant_ids') || 'Variant IDs', icon: 'i-lucide-qr-code', slot: 'variant_ids' })
  // }

  if (currentItem.value.prices?.length)
    list.push({ label: t('pricing.short_name') || 'Pricing', icon: 'i-lucide-badge-dollar-sign', slot: 'pricing' })

  list.push({ label: t('inventory.title'), icon: 'i-lucide-warehouse', slot: 'inventory' })

  if (currentItem.value.supplierPrices?.length)
    list.push({ label: t('suppliers.title'), icon: 'i-lucide-truck', slot: 'suppliers' })

  list.push({ label: t('common.history'), icon: 'i-lucide-history', slot: 'transactions' })

  return list
})

defineEmits(['close'])

// Helpers
const openPreview = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

const openPreviewGallery = (file: any) => {
  if (!file) return
  previewGalleryFile.value = file
  isPreviewGalleryOpen.value = true
}
const totalIncoming = computed(() => {
  if (!stockData.value?.variantsStock) return 0
  return stockData.value.variantsStock.reduce((sum: number, v: any) => sum + (v.incoming || 0), 0)
})

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

const discountPercent = computed(() => {
  if (!currentItem.value) return 0
  const base = displayBasePrice.value || 0
  const sale = (displayPrice.value < base) ? displayPrice.value : 0
  if (base <= 0 || sale <= 0 || sale >= base) return 0
  return Math.round(((base - sale) / base) * 100)
})

const selectedVariant = computed(() => {
  if (!currentItem.value || !props.variantId || !currentItem.value.variants) return null
  return currentItem.value.variants.find(v => v._id === props.variantId || v.sku === props.variantId)
})

const displayPrice = computed(() => {
  if (!currentItem.value) return 0
  if (selectedVariant.value) {
    return selectedVariant.value.salePrice || selectedVariant.value.basePrice || 0
  }
  return currentItem.value.salePrice || currentItem.value.basePrice || 0
})

const displayBasePrice = computed(() => {
  if (!currentItem.value) return 0
  if (selectedVariant.value) {
    return selectedVariant.value.basePrice || 0
  }
  return currentItem.value.basePrice || 0
})

const supplierPrices = computed(() => {
  return (currentItem.value?.supplierPrices || []).map((sp: any) => {
    let supplierName = ''
    if (typeof sp.supplierId === 'object' && sp.supplierId !== null) {
      supplierName = getLocalizedValue(sp.supplierId.title) || sp.supplierId.name || sp.supplierId.code || ''
    } else if (sp.supplierId) {
      supplierName = sp.supplierId
    }
    return { ...sp, supplierName }
  })
})

const getPriceLabel = (key: string) => {
  const type = priceTypeOptions.value.find(t => t.code === key)
  if (!type) return key
  return getLocalizedValue(type.title) || key
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading State -->
    <div v-if="loading.item && !currentItem" class="p-6 space-y-6">
      <div class="flex gap-6">
        <USkeleton class="w-32 h-32 rounded-2xl" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-4 w-1/4" />
          <div class="flex gap-2">
            <USkeleton class="h-6 w-20" />
            <USkeleton class="h-6 w-20" />
          </div>
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Data State -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header Summary -->
      <div class="pb-3 shrink-0 transition-all">
        <div class="flex items-center gap-4 md:gap-6">
          <!-- Thumbnail -->
          <div class="relative group cursor-pointer shrink-0" @click="openPreview(currentItem.thumbnail)">
            <div
              class="w-20 h-20 md:w-32 md:h-32 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shadow-sm group-hover:shadow-md transition-shadow">
              <NuxtImg :src="getImage(currentItem?.thumbnail)" :alt="getLocalizedValue(currentItem?.title)"
                loading="lazy" placeholder width="96" height="96"
                class="w-full h-full object-cover transition-transform group-hover:scale-105" />
            </div>
            <div
              class="absolute inset-0 opacity-0 group-hover:opacity-100 bg-black/5 flex items-center justify-center transition-opacity rounded-2xl">
              <UIcon name="i-lucide-image-upscale" class="text-white drop-shadow-md" />
            </div>
          </div>

          <!-- Basic Info & Pricing -->
          <div class="flex-1 min-w-0 flex flex-col">
            <!-- Path & External Link -->
            <div class="flex items-center gap-2 mb-1" v-if="currentItem.fullPath || currentItem.slug">
              <div
                class="text-[10px] text-gray-400 font-mono truncate max-w-[200px] sm:max-w-[350px] py-0.5 px-1.5 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
                /{{ getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug) }}
              </div>
              <UButton
                :to="localeWebsiteUrl(getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug) || '')"
                target="_blank" variant="ghost" color="neutral" size="xs" icon="i-lucide-external-link" square
                class="h-4 w-4" />
            </div>

            <!-- SKU & Status Section -->
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
              <div v-if="currentItem.sku"
                class="text-[10px] md:text-xs font-mono font-bold text-gray-500 flex items-center gap-1 cursor-pointer hover:text-primary-500 transition-colors group"
                @click="showQr(currentItem.sku)">
                <UIcon name="i-lucide-hash" class="w-3 h-3 group-hover:scale-110 transition-transform" />
                {{ currentItem.sku }}
              </div>
              <UBadge size="xs" variant="soft" :color="getStatusColor(currentItem.status)" class="font-bold py-0 h-4">
                {{ t(`status.${currentItem.status}`) }}
              </UBadge>
              <UBadge v-if="currentItem.type !== 'simple'" size="xs" color="neutral" variant="outline"
                class="font-black text-[9px] uppercase tracking-widest py-0 h-4">
                {{ t(`products.${currentItem.type}_product`) }}
              </UBadge>
            </div>

            <!-- Pricing Highlight (Optimized Mobile) -->
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 mt-1">
              <div class="flex items-baseline gap-1.5 text-sky-600 dark:text-primary-400">
                <div class="text-2xl md:text-3xl font-black leading-tight">
                  {{ formatCurrency(displayPrice) }}
                </div>
                <span v-if="currentItem.type === 'variable' && !variantId"
                  class="text-[10px] text-gray-400 font-medium normal-case tracking-normal">
                  ({{ t('products.starting') || 'Starting' }})
                </span>
              </div>

              <!-- Discounts -->
              <div v-if="displayPrice < displayBasePrice" class="flex items-center gap-2">
                <span class="text-xs md:text-sm text-gray-400 line-through font-medium">
                  {{ formatCurrency(displayBasePrice) }}
                </span>
                <UBadge v-if="discountPercent > 0" color="error" variant="subtle" size="xs"
                  class="font-black px-1.5 py-0.5 rounded-lg text-[10px]">
                  -{{ discountPercent }}%
                </UBadge>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Stats Grid (Separated) -->
      <div class="pb-2">
        <div
          class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4 bg-gray-100/30 dark:bg-gray-800/20 p-3 md:p-4 rounded-2xl border border-gray-200 dark:border-gray-800/50">
          <div class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-emerald-100/50 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
              <UIcon name="i-lucide-warehouse" class="w-4 h-4 md:w-5 md:h-5 text-emerald-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('products.stock') }}</span>
              <div class="flex items-baseline gap-1 truncate">
                <span class="text-xs md:text-sm font-black text-gray-900 dark:text-gray-100">
                  {{ n(getTotalStock(currentItem)) }}</span>
                <span class="text-[9px] font-mono text-gray-500">
                  {{ getUomLabel(currentItem.uom) }}
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-orange-100/50 dark:bg-orange-900/30 flex items-center justify-center shrink-0">
              <UIcon name="i-lucide-shopping-cart" class="w-4 h-4 md:w-5 md:h-5 text-orange-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('inventory.reserved') }}</span>
              <div class="flex items-baseline gap-1 truncate">
                <span
                  :class="['text-xs md:text-sm font-black', getTotalReserved(currentItem) > 0 ? 'text-orange-500' : 'text-gray-900 dark:text-gray-100']">
                  {{ n(getTotalReserved(currentItem)) }}
                </span>
                <span class="text-[9px] font-mono text-gray-500">
                  {{ getUomLabel(currentItem.uom) }}
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-blue-100/50 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
              <UIcon name="i-lucide-truck" class="w-4 h-4 md:w-5 md:h-5 text-blue-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('inventory.incoming') }}</span>
              <div class="flex items-baseline gap-1 truncate">
                <span
                  :class="['text-xs md:text-sm font-black', totalIncoming > 0 ? 'text-blue-500' : 'text-gray-900 dark:text-gray-100']">
                  {{ n(totalIncoming) }}
                </span>
                <span class="text-[9px] font-mono text-gray-500">
                  {{ getUomLabel(currentItem.uom) }}
                </span>
              </div>
            </div>
          </div>

          <div v-if="currentItem.barcode" class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-blue-100/50 dark:bg-blue-900/30 flex items-center justify-center cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors shrink-0"
              @click="showBarcode(currentItem.barcode)">
              <UIcon name="i-lucide-barcode" class="w-4 h-4 md:w-5 md:h-5 text-blue-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('products.barcode') }}
              </span>
              <span class="text-[10px] md:text-xs font-mono font-bold cursor-pointer hover:text-primary-500 truncate"
                @click="showBarcode(currentItem.barcode)">
                {{ currentItem.barcode }}
              </span>
            </div>
          </div>

          <!-- QR Code Stat -->
          <div v-if="currentItem.qrCode" class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-purple-100/50 dark:bg-purple-900/30 flex items-center justify-center cursor-pointer hover:bg-purple-100 dark:hover:bg-purple-900 transition-colors shrink-0"
              @click="showQr(currentItem.qrCode)">
              <UIcon name="i-lucide-qr-code" class="w-4 h-4 md:w-5 md:h-5 text-purple-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('common.qr_code_custom') || 'QR Code' }}
              </span>
              <span class="text-[10px] md:text-xs font-mono font-bold cursor-pointer hover:text-primary-500 truncate"
                @click="showQr(currentItem.qrCode)">
                {{ currentItem.qrCode }}
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2 md:gap-3">
            <div
              class="w-8 h-8 md:w-9 md:h-9 rounded-full bg-amber-100/50 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
              <UIcon name="i-lucide-clock" class="w-4 h-4 md:w-5 md:h-5 text-amber-500" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                {{ t('common.updatedAt') }}</span>
              <span class="text-[10px] md:text-xs font-bold truncate">
                {{ formatDate(currentItem.updatedAt) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <USeparator class="opacity-50" />

      <div class="flex-1 min-h-0 flex flex-col">
        <UTabs v-model="activeTab" :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'w-full mb-4 sticky top-0 z-10 py-1 flex-nowrap overflow-x-auto max-sm:scrollbar-hide justify-start gap-1 after:content-[\'\'] after:block after:w-10 after:shrink-0', trigger: 'flex-shrink-0 whitespace-nowrap px-3 sm:px-4', content: 'flex-1 min-h-0' }">
          <!-- Overview Tab -->
          <template #overview>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4 pb-4' }">
              <div class="space-y-8">
                <!-- 1. Short Description / Summary (Highlight) -->
                <div v-if="getLocalizedValue(currentItem.shortDesc)"
                  class="relative p-6 rounded-3xl bg-primary-50/30 dark:bg-primary-900/10 border border-primary-100/50 dark:border-primary-800/30 overflow-hidden group">
                  <UIcon name="i-lucide-quote"
                    class="absolute -right-4 -top-4 w-24 h-24 text-primary-500/5 dark:text-primary-500/10 -rotate-12 group-hover:rotate-0 group-hover:scale-110 transition-all duration-700" />
                  <div class="relative z-10">
                    <span
                      class="text-[10px] font-black uppercase tracking-[0.2em] text-primary-500 mb-3 block opacity-60">
                      {{ t('common.summary') }}
                    </span>
                    <p class="text-sm md:text-base text-gray-700 dark:text-gray-300 leading-relaxed font-medium italic">
                      "{{ getLocalizedValue(currentItem.shortDesc) }}"
                    </p>
                  </div>
                </div>

                <!-- 2. Main Grid Sections -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <!-- Left Column: Organization & Logistics -->
                  <div class="space-y-8 text-sky-800">
                    <!-- Organization -->
                    <div class="space-y-3">
                      <div
                        class="flex items-center gap-2 text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                        <UIcon name="i-lucide-tag" class="text-primary-500" />
                        {{ t('products.organization') }}
                      </div>
                      <div
                        class="p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-4 shadow-sm">
                        <div class="flex flex-col gap-1.5 font-bold">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none mb-1">
                            {{ t('common.category') }}
                          </span>
                          <div class="flex flex-wrap gap-2">
                            <template v-if="currentItem.categories?.length">
                              <UBadge v-for="cat in currentItem.categories"
                                :key="typeof cat === 'string' ? cat : cat._id" variant="subtle" color="primary"
                                class="rounded-lg shadow-xs">
                                {{ typeof cat === 'string' ? cat : getLocalizedValue(cat.title) }}
                              </UBadge>
                            </template>
                            <span v-else class="text-xs text-gray-400 italic">
                              {{ t('content.uncategorized') }}
                            </span>
                          </div>
                        </div>

                        <div v-if="currentItem.tags?.length" class="flex flex-col gap-1.5 pt-1">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none mb-1">
                            {{ t('common.tags') }}
                          </span>
                          <div class="flex flex-wrap gap-2">
                            <NuxtLink v-for="(tag, idx) in currentItem.tags" :key="idx"
                              :to="localeWebsiteUrl(`/tag/${typeof tag === 'string' ? tag : getLocalizedValue(tag.slug)}`)"
                              target="_blank">
                              <UBadge variant="soft" color="secondary" size="sm"
                                class="transition-colors hover:bg-gray-800/10 dark:hover:bg-gray-200/10">
                                #{{ typeof tag === 'string' ? tag : getLocalizedValue(tag.title) || tag.slug }}
                              </UBadge>
                            </NuxtLink>
                          </div>
                        </div>

                        <div v-if="currentItem.uom"
                          class="flex flex-col gap-1.5 pt-3 border-t border-gray-100 dark:border-gray-700/50">
                          <div class="flex justify-between items-center text-xs">
                            <span class="uppercase font-bold text-gray-400 tracking-tighter">{{ t('products.uom')
                            }}</span>
                            <span class="font-bold text-gray-700 dark:text-gray-300">{{ getUomLabel(currentItem.uom)
                            }}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- Shipping & Size -->
                    <div v-if="currentItem.shipping && (currentItem.shipping.weight || currentItem.shipping.length)"
                      class="space-y-3">
                      <div
                        class="flex items-center gap-2 text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                        <UIcon name="i-lucide-package" class="text-primary-500" />
                        {{ t('products.shipping') }}
                      </div>
                      <div class="grid grid-cols-2 gap-3">
                        <div
                          class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 flex flex-col items-center gap-1 shadow-xs ring-4 ring-transparent hover:ring-primary-50 transition-all">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none">
                            {{ t('common.weight') }}
                          </span>
                          <span class="text-sm font-black text-gray-700 dark:text-gray-200">
                            {{ currentItem.shipping.weight }}g
                          </span>
                        </div>
                        <div
                          class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 flex flex-col items-center gap-1 shadow-xs ring-4 ring-transparent hover:ring-primary-50 transition-all">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none">
                            {{ t('common.dimensions') }}
                          </span>
                          <span class="text-sm font-black text-gray-700 dark:text-gray-200">
                            {{ currentItem.shipping.length }}x{{ currentItem.shipping.width }}x{{
                              currentItem.shipping.height }}cm
                          </span>
                        </div>
                      </div>
                    </div>

                    <!-- IMEI / Serial Numbers -->
                    <div v-if="currentItem.hasImei" class="space-y-3 pb-4">
                      <div
                        class="flex items-center gap-2 text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                        <UIcon name="i-lucide-list-ordered" class="text-primary-500" />
                        {{ t('products.imei_serial') || 'IMEI / Serials' }}
                      </div>
                      <UButton block color="neutral" variant="soft" icon="i-lucide-layout-list"
                        class="rounded-xl py-3 border border-gray-100 dark:border-gray-800 shadow-xs"
                        @click="isSerialsOpen = true">
                        {{ t('products.view_serials') || 'View Serial Numbers' }}
                        <template #trailing>
                          <UIcon name="i-lucide-arrow-right" class="w-4 h-4 ml-auto opacity-50" />
                        </template>
                      </UButton>
                    </div>
                  </div>

                  <!-- Right Column: Visibility & Visuals -->
                  <div class="space-y-8">
                    <!-- Display Settings -->
                    <div v-if="currentItem.display" class="space-y-3">
                      <div
                        class="flex items-center gap-2 text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                        <UIcon name="i-lucide-monitor-play" class="text-primary-500" />
                        {{ t('common.display_settings') || 'Display Settings' }}
                      </div>
                      <div
                        class="p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-4 shadow-sm">
                        <div class="flex justify-between items-center text-xs">
                          <span class="text-xs text-gray-400 font-bold tracking-tighter uppercase">
                            {{ t('common.show_on_home') || 'Show on Home' }}
                          </span>
                          <UBadge :color="currentItem.display?.showOnHome ? 'success' : 'neutral'" variant="soft"
                            size="xs">
                            {{ currentItem.display?.showOnHome ? t('common.show_on_home') : t('common.hidden') }}
                          </UBadge>
                        </div>
                        <div class="flex justify-between items-center text-xs">
                          <span class="text-xs text-gray-400 font-bold tracking-tighter uppercase">
                            {{ t('common.priority') }}
                          </span>
                          <span class="text-xs font-bold">{{ currentItem.display?.priority || 0 }}</span>
                        </div>
                        <div v-if="currentItem.display?.flags?.length" class="space-y-2">
                          <span class="text-xs text-gray-400 font-bold tracking-tighter block uppercase">
                            {{ t('common.mark') || 'Mark' }}
                          </span>
                          <div class="flex flex-wrap gap-1.5 px-0.5">
                            <UBadge v-for="flag in currentItem.display.flags" :key="flag" variant="subtle"
                              color="primary" size="sm" class="rounded-lg shadow-xs font-bold">
                              {{ t(`common.${flag}`) }}
                            </UBadge>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </UScrollArea>
          </template>

          <!-- Gallery Tab -->
          <template #gallery>
            <UScrollArea class="h-full" :ui="{ viewport: 'p-2 pb-12' }">
              <div v-if="currentItem.gallery?.length"
                class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                <div v-for="(img, idx) in currentItem.gallery" :key="idx"
                  class="aspect-square rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 cursor-pointer hover:ring-4 hover:ring-primary-500 transition-all group relative"
                  @click="openPreviewGallery(img)">
                  <NuxtImg :src="getImage(img)" :alt="getLocalizedValue(img?.title)" loading="lazy"
                    class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    width="160" height="160" />
                  <div
                    class="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-4">
                    <UIcon name="i-lucide-zoom-in" class="text-white w-8 h-8 drop-shadow-lg mb-2" />
                    <span v-if="getLocalizedValue(img?.title)"
                      class="text-white text-xs font-bold text-center line-clamp-2">
                      {{ getLocalizedValue(img?.title) }}
                    </span>
                  </div>
                  <div v-if="getLocalizedValue(img.badge)" class="absolute top-2 left-2 z-10">
                    <UBadge size="xs" color="primary" variant="solid" class="rounded-lg shadow-lg text-white">
                      {{ getLocalizedValue(img.badge) }}
                    </UBadge>
                  </div>
                </div>
              </div>
              <div v-else
                class="flex flex-col items-center justify-center py-24 text-gray-400 italic bg-gray-50/50 dark:bg-gray-800/10 rounded-3xl border-2 border-dashed border-gray-100 dark:border-gray-800">
                <UIcon name="i-lucide-images" class="w-16 h-16 opacity-10 mb-4" />
                <p>{{ t('common.no_data') }}</p>
              </div>
            </UScrollArea>
          </template>

          <!-- Content Tab -->
          <template #content>
            <UScrollArea
              class="h-full bg-white dark:bg-gray-950 rounded-2xl border border-gray-200 dark:border-gray-800"
              :ui="{ viewport: 'p-8 pb-32' }">
              <div v-if="getLocalizedValue(currentItem.description)" class="prose prose-sm dark:prose-invert max-w-none"
                v-html="getLocalizedValue(currentItem.description)" />
              <div v-else class="flex flex-col items-center justify-center py-20 text-gray-400 italic">
                <UIcon name="i-lucide-file-text" class="w-12 h-12 opacity-20 mb-4" />
                <p>{{ t('common.no_data') }}</p>
              </div>
            </UScrollArea>
          </template>

          <!-- SEO Tab -->
          <template #seo>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4 pb-4' }">
              <div v-if="currentItem.seo" class="space-y-6">
                <!-- Google Search Preview -->
                <div
                  class="p-6 bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-2">
                  <div class="flex items-center gap-2 text-primary-500 font-bold text-sm">
                    <UIcon name="i-lucide-search" />
                    {{ t('content.search_engine_preview') }}
                  </div>
                  <div class="text-blue-600 dark:text-blue-400 text-xl font-medium hover:underline cursor-pointer">
                    {{ getLocalizedValue(currentItem.seo.title) || getLocalizedValue(currentItem.title) }}
                  </div>
                  <div class="text-emerald-700 dark:text-emerald-500 text-sm truncate">
                    {{ localeWebsiteUrl(getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug)
                      || '') }}
                  </div>
                  <p class="text-gray-600 dark:text-gray-400 text-sm line-clamp-2">
                    {{ getLocalizedValue(currentItem.seo.description) || getLocalizedValue(currentItem.shortDesc) }}
                  </p>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <!-- SEO Basic -->
                  <div class="space-y-4">
                    <div
                      class="p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-4">
                      <div class="flex flex-col gap-1">
                        <span class="text-[10px] uppercase font-bold text-gray-400">
                          {{ t('common.seo_title') }}
                        </span>
                        <div class="text-sm font-bold">
                          {{ getLocalizedValue(currentItem.seo.title) || '-' }}
                        </div>
                      </div>
                      <div class="flex flex-col gap-1">
                        <span class="text-[10px] uppercase font-bold text-gray-400">
                          {{ t('common.seo_description') }}
                        </span>
                        <div class="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                          {{ getLocalizedValue(currentItem.seo.description) || '-' }}
                        </div>
                      </div>
                      <div class="flex flex-col gap-1">
                        <div class="flex flex-wrap gap-2 mt-1">
                          <template v-if="localizedKeywords.length">
                            <UButton v-for="key in localizedKeywords" :key="key" variant="soft" color="secondary"
                              size="xs" :to="localeWebsiteUrl(`/search?q=${key}`)" target="_blank">
                              {{ key }}
                            </UButton>
                          </template>
                          <span v-else class="text-xs text-gray-400 italic">{{ t('common.none') }}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- SEO Advanced -->
                  <div class="space-y-4">
                    <div
                      class="p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-4">
                      <div class="grid grid-cols-2 gap-4">
                        <div class="flex flex-col gap-1">
                          <span class="text-[10px] uppercase font-bold text-gray-400">OG Type</span>
                          <UBadge size="xs" variant="outline" color="primary" class="w-fit">
                            {{ currentItem.seo.ogType || 'website' }}
                          </UBadge>
                        </div>
                        <div class="flex flex-col gap-1">
                          <span class="text-[10px] uppercase font-bold text-gray-400">Robots</span>
                          <div class="text-xs font-mono font-bold">
                            {{ currentItem.seo.robots || 'index, follow' }}
                          </div>
                        </div>
                      </div>
                      <div v-if="currentItem.seo.image" class="flex flex-col gap-2 pt-2">
                        <span class="text-[10px] uppercase font-bold text-gray-400">
                          {{ t('common.seo_image') }}
                        </span>
                        <div
                          class="w-full aspect-[1.91/1] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800">
                          <NuxtImg :src="getImage(currentItem.seo.image)" class="w-full h-full object-cover" width="300"
                            height="168" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div v-else class="flex items-center justify-center py-20 text-gray-400 italic">
                <p>{{ t('common.no_data') }}</p>
              </div>
            </UScrollArea>
          </template>

          <!-- Inventory Tab -->
          <template #inventory>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4' }">
              <LazyInventoryStockItemDetails :item-id="currentItem._id" :variant-id="variantId"
                :uom="getUomLabel(currentItem.uom)" />
            </UScrollArea>
          </template>

          <!-- Transactions Tab -->
          <template #transactions>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4' }">
              <div class="space-y-4">
                <div class="text-[11px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-history" class="text-amber-500" />
                  {{ t('inventory.latest_stock_movements') }}
                </div>
                <LazyInventoryStockItemDetails :item-id="currentItem._id" :variant-id="variantId"
                  :uom="getUomLabel(currentItem.uom)" />
              </div>
            </UScrollArea>
          </template>

          <!-- Pricing Tab -->
          <template #pricing>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4' }">
              <div class="space-y-4">
                <div class="text-[11px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-badge-dollar-sign" class="text-primary-500" />
                  {{ t('pricing.list') }}
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div v-for="price in currentItem.prices" :key="price.k"
                    class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-800 flex items-center justify-between group hover:border-primary-500/30 transition-all">
                    <div class="flex flex-col">
                      <span class="text-[10px] font-black uppercase tracking-widest text-gray-400 leading-none mb-1">
                        {{ getPriceLabel(price.k) }}
                      </span>
                      <span class="text-[10px] font-mono text-gray-500">{{ price.k }}</span>
                    </div>
                    <div
                      class="text-base md:text-lg font-black text-primary-500 transition-transform group-hover:scale-110">
                      {{ formatCurrency(price.v) }}
                    </div>
                  </div>
                </div>
              </div>
            </UScrollArea>
          </template>

          <!-- Specifications Tab -->
          <template #specs>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4' }">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-1">
                <div v-for="(attr, idx) in currentItem.attributes" :key="idx"
                  class="flex items-center justify-between py-4 border-b border-gray-50 dark:border-gray-800 group hover:bg-gray-50/50 dark:hover:bg-gray-800/20 px-2 rounded-lg transition-colors">
                  <div class="flex flex-col">
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{{ attr.k }}</span>
                    <span v-if="(attr as any).g || (attr as any).group" class="text-[9px] text-primary-400">
                      {{ (attr as any).g || (attr as any).group }}
                    </span>
                  </div>
                  <span class="text-sm font-bold text-gray-700 dark:text-gray-200">{{ attr.v }}</span>
                </div>
              </div>
            </UScrollArea>
          </template>

          <!-- Variants Tab -->
          <template #variants>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4 pb-12' }">
              <LazyProductsItemsVariantsList :item="currentItem" :uom="getUomLabel(currentItem.uom)" />
            </UScrollArea>
          </template>

          <!-- Variant IDs Tab -->
          <template #variant_ids>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4 pb-12' }">
              <div
                class="overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-800">
                      <th class="p-4 text-[10px] uppercase font-black text-gray-400 tracking-widest">
                        {{ t('products.variation') }}
                      </th>
                      <th class="p-4 text-[10px] uppercase font-black text-gray-400 tracking-widest">SKU</th>
                      <th class="p-4 text-[10px] uppercase font-black text-gray-400 tracking-widest">
                        {{ t('products.barcode') }}
                      </th>
                      <th class="p-4 text-[10px] uppercase font-black text-gray-400 tracking-widest">QR Code</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                    <tr v-for="v in currentItem.variants" :key="v._id"
                      class="hover:bg-gray-50 dark:hover:bg-gray-800/20 transition-colors">
                      <td class="p-4">
                        <div class="flex flex-wrap gap-1">
                          <UBadge v-for="attr in v.attributes" :key="attr.k" color="neutral" variant="subtle" size="xs">
                            {{ attr.v }}
                          </UBadge>
                        </div>
                      </td>
                      <td class="p-4 font-mono text-xs font-bold">{{ v.sku }}</td>
                      <td class="p-4">
                        <div v-if="v.barcode" class="flex items-center gap-2 cursor-pointer hover:text-primary-500"
                          @click="showBarcode(v.barcode)">
                          <UIcon name="i-lucide-barcode" class="w-4 h-4" />
                          <span class="font-mono text-[10px]">{{ v.barcode }}</span>
                        </div>
                        <span v-else class="text-gray-400">-</span>
                      </td>
                      <td class="p-4">
                        <div v-if="v.qrCode" class="flex items-center gap-2 cursor-pointer hover:text-primary-500"
                          @click="showQr(v.qrCode)">
                          <UIcon name="i-lucide-qr-code" class="w-4 h-4" />
                          <span class="font-mono text-[10px]">{{ v.qrCode }}</span>
                        </div>
                        <span v-else class="text-gray-400">-</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </UScrollArea>
          </template>

          <template #suppliers>
            <UScrollArea class="h-full" :ui="{ viewport: 'pr-4 pb-12' }">
              <div class="space-y-6">
                <!-- Grouping Supplier Prices if needed, but here we just list them -->
                <div v-for="(sp, idx) in supplierPrices" :key="idx"
                  class="p-5 bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm flex items-start justify-between gap-4 group hover:border-primary-500/50 transition-all">
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1">
                      <UIcon name="i-lucide-building-2" class="w-4 h-4 text-gray-400" />
                      <span class="font-bold text-gray-900 dark:text-gray-100">
                        {{ sp.supplierName }}
                      </span>
                      <UBadge v-if="sp.isPreferred" color="success" variant="soft" size="xs">
                        {{ t('suppliers.preferred') }}
                      </UBadge>
                    </div>
                    <div class="flex flex-wrap gap-x-4 gap-y-2 mt-3">
                      <div class="flex flex-col">
                        <span class="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                          {{ t('suppliers.sku') }}
                        </span>
                        <span class="text-xs font-mono font-bold">
                          {{ sp.supplierSku || '-' }}
                        </span>
                      </div>
                      <div class="flex flex-col">
                        <span class="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                          {{ t('suppliers.moq') }}
                        </span>
                        <span class="text-xs font-black">
                          {{ n(sp.moq) }}
                        </span>
                      </div>
                      <div class="flex flex-col">
                        <span class="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                          {{ t('suppliers.lead_time') }}
                        </span>
                        <span class="text-xs font-bold">
                          {{ sp.leadTime }} {{ t('common.days') }}
                        </span>
                      </div>
                      <div v-if="sp.notes" class="flex flex-col w-full mt-2">
                        <span class="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                          {{ t('suppliers.notes') }}
                        </span>
                        <p class="text-xs italic text-gray-500 dark:text-gray-400 leading-relaxed">
                          {{ sp.notes }}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div class="text-right flex flex-col items-end">
                    <span class="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                      {{ t('suppliers.import_price') }}
                    </span>
                    <div class="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      {{ formatCurrency(sp.price) }}
                    </div>
                    <span class="text-[9px] text-gray-400 mt-1">
                      {{ t('suppliers.updated_at') }}: {{ formatDate(sp.updatedAt) }}
                    </span>
                  </div>
                </div>
              </div>
            </UScrollArea>
          </template>
        </UTabs>
      </div>
    </div>

    <!-- Error State -->
    <div v-else class="h-full flex flex-col items-center justify-center p-12 text-center space-y-4">
      <div class="w-16 h-16 rounded-full bg-red-50 dark:bg-red-950 flex items-center justify-center">
        <UIcon name="i-lucide-alert-triangle" class="w-8 h-8 text-red-500" />
      </div>
      <div class="space-y-1">
        <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ t('products.item_not_found') }}</h3>
        <p class="text-sm text-gray-500 max-w-xs">
          {{ t('products.item_not_found_desc') }}
        </p>
      </div>
    </div>

    <!-- QR Code View Modal -->
    <LazyUModal v-if="isQrViewOpen" v-model:open="isQrViewOpen">
      <template #content>
        <div class="flex flex-col items-center justify-center space-y-4 p-4">
          <div class="bg-white p-3 rounded-xl border-2 border-gray-100 shadow-sm">
            <LazyCodeQrcodeGenerator :value="qrCodeVal || ''" :size="200" :options="{ quietZone: 10 }" />
          </div>
          <div class="flex flex-col items-center gap-1 px-4 text-center">
            <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest">{{ t('products.sku') }}</span>
            <p class="font-mono text-sm font-bold text-gray-700 dark:text-gray-300 break-all">{{ qrCodeVal }}</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 p-4 sm:px-6">
          <UButton block color="neutral" variant="soft" @click="isQrViewOpen = false">
            {{ t('common.close') }}
          </UButton>
        </div>
      </template>
    </LazyUModal>
    <!-- Barcode View Modal -->
    <LazyUModal v-if="isBarcodeViewOpen" v-model:open="isBarcodeViewOpen">
      <template #content>
        <div class="flex flex-col items-center justify-center space-y-4 p-8 text-center">
          <div class="bg-white p-4 rounded-xl border-2 border-gray-100 shadow-sm">
            <LazyCodeBarcodeGenerator :value="barcodeVal || ''"
              :options="{ width: 2, height: 80, displayValue: true }" />
          </div>
          <div class="flex flex-col items-center gap-1 px-4">
            <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest">
              {{ t('products.barcode') }}
            </span>
            <p class="font-mono text-sm font-bold text-gray-700 dark:text-gray-300 break-all">{{ barcodeVal }}</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 p-4 sm:px-6">
          <UButton block color="neutral" variant="soft" @click="isBarcodeViewOpen = false">
            {{ t('common.close') }}
          </UButton>
        </div>
      </template>
    </LazyUModal>

    <!-- Serials Slideover -->
    <LazyBaseResponsiveSlideover v-if="isSerialsOpen" v-model:open="isSerialsOpen"
      :title="t('products.imei_serial') || 'IMEI / Serial Numbers'" :description="getLocalizedValue(currentItem.title)">
      <template #body>
        <LazyProductsItemsSerialList :item-id="currentItem._id" :variant-id="variantId" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Modals -->
    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
    <LazyMediaImagePreview v-if="previewGalleryFile" v-model:open="isPreviewGalleryOpen" :file="previewGalleryFile"
      :files="currentItem.gallery" />
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #e2e8f0;
  border-radius: 10px;
}

.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background: #1e293b;
}
</style>
