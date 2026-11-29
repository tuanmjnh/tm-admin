<script setup lang="ts">
import { useDebounceFn, useInfiniteScroll } from '@vueuse/core'

interface HistoryEntry {
  itemId: string
  variantId?: string
  title: string
  sku: string
  thumbnail?: any
  count: number
  lastUsedAt: number
}

const props = defineProps<{
  open: boolean
  warehouseId?: string | null
  items: any[]
}>()

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void
  (e: 'add-item', payload: { product: any, variant?: any }): void
  (e: 'remove-item', payload: { product: any, variant?: any }): void
  (e: 'update-quantity', payload: { product: any, variant?: any, quantity: number }): void
}>()

const isOpen = computed({
  get: () => props.open,
  set: (val: boolean) => emit('update:open', val)
})

const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()
const { searchProducts } = useAdminQuotation()

const searchQuery = ref('')
const categoryIds = ref<string[]>([])
const currentTab = ref<'all' | 'frequent' | 'recent'>('all')
const viewMode = ref<'grid' | 'list'>('grid')

const products = ref<any[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const nextCursor = ref<string | null>(null)
const canLoadMore = ref(false)
const scrollContainerRef = ref<HTMLElement | null>(null)

const HISTORY_STORAGE_KEY = 'cms_quotation_product_history'

const getHistory = (): HistoryEntry[] => {
  if (!import.meta.client) return []
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const saveHistory = (product: any, variant: any = null) => {
  if (!import.meta.client) return
  try {
    const history = getHistory()
    const pId = String(product._id)
    const vId = variant?._id ? String(variant._id) : undefined
    const idx = history.findIndex(h => h.itemId === pId && h.variantId === vId)

    if (idx >= 0) {
      history[idx].count = (history[idx].count || 0) + 1
      history[idx].lastUsedAt = Date.now()
      history[idx].thumbnail = variant?.thumbnail || product.thumbnail || history[idx].thumbnail
      history[idx].title = getLocalizedValue(product.title) || history[idx].title
      history[idx].sku = variant?.sku || product.sku || history[idx].sku
    } else {
      history.unshift({
        itemId: pId,
        variantId: vId,
        title: getLocalizedValue(product.title),
        sku: variant?.sku || product.sku || '',
        thumbnail: variant?.thumbnail || product.thumbnail,
        count: 1,
        lastUsedAt: Date.now()
      })
    }

    const trimmed = history.slice(0, 50)
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed))
  } catch { }
}

const loadProducts = async (reset = false) => {
  if (reset) {
    if (loading.value) return
    loading.value = true
    nextCursor.value = null
  } else {
    if (loadingMore.value || !canLoadMore.value) return
    loadingMore.value = true
  }

  try {
    if (currentTab.value === 'frequent' || currentTab.value === 'recent') {
      const history = getHistory()
      if (!history.length) {
        products.value = []
        canLoadMore.value = false
        return
      }

      const sortedHistory = [...history].sort((a, b) => {
        if (currentTab.value === 'frequent') return (b.count || 0) - (a.count || 0)
        return (b.lastUsedAt || 0) - (a.lastUsedAt || 0)
      })

      const targetIds = Array.from(new Set(sortedHistory.map(h => h.itemId))).slice(0, 30)

      const res = await searchProducts({
        ids: targetIds,
        warehouseId: props.warehouseId || undefined,
        limit: 30
      })

      const loadedItems = res?.data || []
      const orderMap = new Map(targetIds.map((id, index) => [id, index]))
      products.value = loadedItems.sort((a: any, b: any) => {
        const idxA = orderMap.has(String(a._id)) ? orderMap.get(String(a._id))! : 999
        const idxB = orderMap.has(String(b._id)) ? orderMap.get(String(b._id))! : 999
        return idxA - idxB
      })
      canLoadMore.value = false
      nextCursor.value = null
      return
    }

    const res = await searchProducts({
      q: searchQuery.value || undefined,
      categories: categoryIds.value.length ? categoryIds.value : undefined,
      warehouseId: props.warehouseId || undefined,
      cursor: reset ? undefined : (nextCursor.value || undefined),
      limit: 24
    })

    const newItems = res?.data || []
    if (reset) {
      products.value = newItems
    } else {
      const existingIds = new Set(products.value.map(p => String(p._id)))
      products.value = [...products.value, ...newItems.filter((p: any) => !existingIds.has(String(p._id)))]
    }

    nextCursor.value = res?.nextCursor || null
    canLoadMore.value = !!res?.nextCursor
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

const onSearchDebounced = useDebounceFn(() => {
  loadProducts(true)
}, 350)

watch(searchQuery, () => {
  onSearchDebounced()
})

watch([categoryIds, currentTab, () => props.warehouseId], () => {
  loadProducts(true)
})

useInfiniteScroll(scrollContainerRef, () => {
  if (canLoadMore.value && !loading.value && !loadingMore.value && currentTab.value === 'all') {
    loadProducts(false)
  }
}, { distance: 60 })

watch(() => props.open, (isOpenVal) => {
  if (isOpenVal) {
    loadProducts(true)
  }
})

const getItemQuantity = (productId: string, variantId?: string): number => {
  const item = props.items.find(i => {
    const matchProduct = String(i.itemId) === String(productId)
    if (variantId) {
      return matchProduct && String(i.variantId) === String(variantId)
    }
    return matchProduct && !i.variantId
  })
  return item ? Number(item.quantity || 0) : 0
}

const handleAdd = (product: any, variant: any = null) => {
  saveHistory(product, variant)
  const currentQty = getItemQuantity(product._id, variant?._id)
  if (currentQty === 0) {
    emit('add-item', { product, variant })
  } else {
    emit('update-quantity', { product, variant, quantity: currentQty + 1 })
  }
}

const handleDecrement = (product: any, variant: any = null) => {
  const currentQty = getItemQuantity(product._id, variant?._id)
  if (currentQty > 1) {
    emit('update-quantity', { product, variant, quantity: currentQty - 1 })
  } else if (currentQty === 1) {
    emit('remove-item', { product, variant })
  }
}

const totalSelectedCount = computed(() => {
  return props.items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
})

const totalDistinctCount = computed(() => props.items.length)

const totalAmount = computed(() => {
  return props.items.reduce((sum, item) => sum + (Number(item.quotedPrice) || 0) * (Number(item.quantity) || 1), 0)
})

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

const openPreviewModal = (file: any) => {
  if (!file) return
  if (typeof file === 'string') {
    previewFile.value = { url: getImage(file) || file }
  } else if (file && !file.url && getImage(file)) {
    previewFile.value = { ...file, url: getImage(file) }
  } else {
    previewFile.value = file
  }
  isPreviewOpen.value = true
}

const getStockColorClass = (stock: number, darkOverlay = false) => {
  if (darkOverlay) {
    if (stock > 10) return 'bg-black/75 text-emerald-300 border-emerald-500/40 shadow-emerald-950/20'
    if (stock > 0) return 'bg-black/75 text-amber-300 border-amber-500/40 shadow-amber-950/20'
    return 'bg-black/75 text-rose-300 border-rose-500/40 shadow-rose-950/20'
  }
  if (stock > 10) return 'bg-emerald-500/15 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
  if (stock > 0) return 'bg-amber-500/15 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-500/30'
  return 'bg-rose-500/15 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-500/30'
}

const getStockIcon = (stock: number) => {
  if (stock > 10) return 'i-lucide-warehouse'
  if (stock > 0) return 'i-lucide-boxes'
  return 'i-lucide-package-x'
}
</script>

<template>
  <UModal v-model:open="isOpen" fullscreen
    :ui="{ content: 'max-w-full h-full flex flex-col bg-white dark:bg-gray-900' }">
    <template #header>
      <div class="flex items-center justify-between w-full py-1">
        <div class="flex items-center gap-3">
          <div class="size-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <UIcon name="i-lucide-boxes" class="size-5" />
          </div>
          <div>
            <h3 class="font-bold text-base md:text-lg text-gray-900 dark:text-white leading-tight">
              {{ $t('quotations.select_products') }}
            </h3>
            <p class="text-xs text-gray-500">
              {{ $t('quotations.selected_items_count', { count: totalSelectedCount }) }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UBadge v-if="totalDistinctCount > 0" color="primary" variant="subtle" size="md">
            {{ totalDistinctCount }} {{ $t('quotations.items') }}
          </UBadge>
          <UButton color="neutral" variant="ghost" icon="i-lucide-x" @click="isOpen = false" />
        </div>
      </div>
    </template>

    <template #body>
      <div class="flex flex-col h-full min-h-0 -m-4">
        <div
          class="p-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/20 space-y-3 shrink-0">
          <div class="flex flex-wrap items-center gap-3">
            <div class="flex-1 min-w-[220px]">
              <UInput v-model="searchQuery" icon="i-lucide-search" :placeholder="$t('quotations.search_products')"
                class="w-full">
                <template #trailing>
                  <UButton v-if="searchQuery" color="neutral" variant="link" size="xs" icon="i-lucide-circle-x"
                    @click="searchQuery = ''" />
                </template>
              </UInput>
            </div>

            <div class="w-full sm:w-64">
              <LazySharedCategoryUTree v-model="categoryIds" multiple type="product" mode="popover"
                :placeholder="$t('quotations.filter_by_category')" class="w-full" />
            </div>

            <UFieldGroup class="hidden sm:flex shrink-0">
              <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'"
                :variant="viewMode === 'grid' ? 'solid' : 'ghost'" size="sm" @click="viewMode = 'grid'" />
              <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'"
                :variant="viewMode === 'list' ? 'solid' : 'ghost'" size="sm" @click="viewMode = 'list'" />
            </UFieldGroup>
          </div>

          <div class="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <UButton size="xs" :variant="currentTab === 'all' ? 'soft' : 'ghost'"
              :color="currentTab === 'all' ? 'primary' : 'neutral'" :label="$t('common.all')" icon="i-lucide-grid"
              @click="currentTab = 'all'" />

            <UButton size="xs" :variant="currentTab === 'frequent' ? 'soft' : 'ghost'"
              :color="currentTab === 'frequent' ? 'primary' : 'neutral'" :label="$t('quotations.frequent_products')"
              icon="i-lucide-flame" @click="currentTab = 'frequent'" />

            <UButton size="xs" :variant="currentTab === 'recent' ? 'soft' : 'ghost'"
              :color="currentTab === 'recent' ? 'primary' : 'neutral'" :label="$t('quotations.recent_products')"
              icon="i-lucide-history" @click="currentTab = 'recent'" />
          </div>
        </div>

        <div ref="scrollContainerRef" class="flex-1 overflow-y-auto p-4 min-h-0">
          <div v-if="loading && !products.length"
            class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <div v-for="n in 8" :key="n"
              class="h-56 rounded-2xl border border-gray-200 dark:border-gray-800 animate-pulse bg-gray-100/50 dark:bg-gray-800/40 p-4" />
          </div>

          <div v-else-if="!products.length"
            class="h-full min-h-[300px] flex flex-col items-center justify-center text-center p-8">
            <div
              class="size-16 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 mb-3">
              <UIcon name="i-lucide-box-open" class="size-8" />
            </div>
            <h4 class="font-semibold text-gray-900 dark:text-white text-base mb-1">
              {{ $t('products.item_not_found') }}
            </h4>
            <p class="text-xs text-gray-500 max-w-sm mb-4">
              {{ currentTab !== 'all' ? $t('common.no_data') : $t('quotations.empty') }}
            </p>
            <UButton v-if="currentTab !== 'all'" color="primary" variant="soft" size="xs" :label="$t('common.all')"
              @click="currentTab = 'all'" />
          </div>

          <div v-else-if="viewMode === 'grid'"
            class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            <div v-for="p in products" :key="p._id"
              class="group relative bg-white dark:bg-gray-900/80 rounded-2xl border border-gray-200/80 dark:border-gray-800/80 p-3.5 hover:shadow-lg hover:border-primary/40 transition-all duration-200 flex flex-col justify-between">
              <div class="space-y-2.5">
                <div
                  class="relative aspect-video w-full rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800/50 flex items-center justify-center">
                  <NuxtImg v-if="getImage(p.thumbnail)" :src="getImage(p.thumbnail)" loading="lazy"
                    class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-zoom-in"
                    @click.stop="openPreviewModal(p.thumbnail)" />
                  <div v-else class="text-gray-300 dark:text-gray-600 flex flex-col items-center gap-1">
                    <UIcon name="i-lucide-package" class="size-8" />
                  </div>

                  <div class="absolute top-2 right-2">
                    <UTooltip :text="`${$t('quotations.available_stock')}: ${p.availableStock ?? p.stock ?? 0}`">
                      <div
                        class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold shadow-md backdrop-blur-md border"
                        :class="getStockColorClass(p.availableStock ?? p.stock ?? 0, true)">
                        <UIcon :name="getStockIcon(p.availableStock ?? p.stock ?? 0)" class="size-3.5 shrink-0" />
                        <span class="font-mono font-bold leading-none">{{ p.availableStock ?? p.stock ?? 0 }}</span>
                      </div>
                    </UTooltip>
                  </div>
                </div>

                <div>
                  <h4 class="font-semibold text-sm text-gray-900 dark:text-white line-clamp-1"
                    :title="getLocalizedValue(p.title)">
                    {{ getLocalizedValue(p.title) }}
                  </h4>

                  <p v-if="getLocalizedValue(p.shortDesc) || getLocalizedValue(p.description)"
                    class="text-xs text-gray-500 line-clamp-2 mt-0.5 min-h-[2rem]">
                    {{ getLocalizedValue(p.shortDesc) || getLocalizedValue(p.description) }}
                  </p>
                  <p v-else class="text-xs text-gray-400 italic mt-0.5 min-h-[2rem]">
                    -
                  </p>

                  <div class="flex items-center gap-2 mt-2 font-mono text-[11px] text-gray-400">
                    <span class="truncate">SKU: {{ p.sku || 'N/A' }}</span>
                    <span v-if="p.uom" class="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[10px]">
                      {{ p.uom }}
                    </span>
                  </div>
                </div>
              </div>

              <div class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800/60 space-y-2">
                <div class="flex items-baseline justify-between gap-1">
                  <div>
                    <span class="text-base font-bold text-primary">
                      {{ formatCurrency(p.salePrice || p.basePrice || 0) }}
                    </span>
                    <div class="text-[10px] text-gray-400">
                      {{ $t('quotations.estimated_cost') }}: {{ formatCurrency(p.lastImportPrice || 0) }}
                    </div>
                  </div>
                </div>

                <SharedProductVariantPicker v-if="p.type === 'variable' && p.variants?.length" :product="p"
                  :items="items" block size="xs" @add="(v) => handleAdd(p, v)"
                  @decrement="(v) => handleDecrement(p, v)" />

                <div v-else class="flex items-center justify-end">
                  <div v-if="getItemQuantity(p._id) > 0"
                    class="flex items-center gap-1.5 bg-primary/5 p-1 rounded-xl border border-primary/20">
                    <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-minus"
                      @click="handleDecrement(p)" />
                    <span class="px-2 text-xs font-bold text-primary font-mono">
                      {{ getItemQuantity(p._id) }}
                    </span>
                    <UButton size="xs" color="primary" variant="soft" icon="i-lucide-plus" @click="handleAdd(p)" />
                  </div>
                  <UButton v-else block size="sm" color="primary" variant="soft" icon="i-lucide-plus"
                    :label="$t('common.add')" @click="handleAdd(p)" />
                </div>
              </div>
            </div>
          </div>

          <div v-else
            class="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            <div v-for="p in products" :key="p._id"
              class="p-3 sm:p-4 hover:bg-gray-50/60 dark:hover:bg-gray-800/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors">
              <div class="flex items-start gap-3.5 min-w-0 flex-1">
                <NuxtImg v-if="getImage(p.thumbnail)" :src="getImage(p.thumbnail)" loading="lazy"
                  class="size-16 rounded-xl object-cover shrink-0 border border-gray-100 dark:border-gray-800 cursor-zoom-in hover:opacity-90 transition-opacity"
                  @click.stop="openPreviewModal(p.thumbnail)" />
                <div v-else
                  class="size-16 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 shrink-0">
                  <UIcon name="i-lucide-package" class="size-6" />
                </div>

                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <h4 class="font-semibold text-sm text-gray-900 dark:text-white truncate">
                      {{ getLocalizedValue(p.title) }}
                    </h4>
                    <UTooltip :text="`${$t('quotations.available_stock')}: ${p.availableStock ?? p.stock ?? 0}`">
                      <div
                        class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold border backdrop-blur-md shrink-0 shadow-xs"
                        :class="getStockColorClass(p.availableStock ?? p.stock ?? 0)">
                        <UIcon :name="getStockIcon(p.availableStock ?? p.stock ?? 0)" class="size-3 shrink-0" />
                        <span class="font-mono font-bold leading-none">{{ p.availableStock ?? p.stock ?? 0 }}</span>
                      </div>
                    </UTooltip>
                  </div>

                  <p v-if="getLocalizedValue(p.shortDesc) || getLocalizedValue(p.description)"
                    class="text-xs text-gray-500 line-clamp-1 mt-0.5">
                    {{ getLocalizedValue(p.shortDesc) || getLocalizedValue(p.description) }}
                  </p>

                  <div class="flex items-center gap-3 mt-1.5 text-xs font-mono text-gray-400">
                    <span>SKU: {{ p.sku || 'N/A' }}</span>
                    <span v-if="p.uom" class="px-1.5 py-0.2 bg-gray-100 dark:bg-gray-800 rounded text-[10px]">
                      {{ p.uom }}
                    </span>
                    <span class="text-primary font-bold">
                      {{ formatCurrency(p.salePrice || p.basePrice || 0) }}
                    </span>
                  </div>
                </div>
              </div>

              <div
                class="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-gray-800">
                <template v-if="p.type === 'variable' && p.variants?.length">
                  <SharedProductVariantPicker :product="p" :items="items" size="sm" @add="(v) => handleAdd(p, v)"
                    @decrement="(v) => handleDecrement(p, v)" />
                </template>
                <template v-else>
                  <div v-if="getItemQuantity(p._id) > 0"
                    class="flex items-center gap-1.5 bg-primary/5 p-1 rounded-xl border border-primary/20">
                    <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-minus"
                      @click="handleDecrement(p)" />
                    <span class="px-2 text-xs font-bold text-primary font-mono">
                      {{ getItemQuantity(p._id) }}
                    </span>
                    <UButton size="xs" color="primary" variant="soft" icon="i-lucide-plus" @click="handleAdd(p)" />
                  </div>
                  <UButton v-else size="sm" color="primary" variant="soft" icon="i-lucide-plus"
                    :label="$t('common.add')" @click="handleAdd(p)" />
                </template>
              </div>
            </div>
          </div>

          <div v-if="loadingMore" class="py-4 flex items-center justify-center">
            <UIcon name="i-lucide-loader-2" class="size-6 animate-spin text-primary" />
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-3 w-full py-1">
        <div class="flex items-center gap-3 text-xs sm:text-sm">
          <div class="flex items-center gap-1.5">
            <span class="text-gray-400 uppercase tracking-wider text-[11px]">{{ $t('quotations.total_amount') }}:</span>
            <span class="font-bold text-base text-primary">{{ formatCurrency(totalAmount) }}</span>
          </div>
          <span class="text-gray-300 dark:text-gray-700">|</span>
          <span class="text-gray-500">{{ totalDistinctCount }} {{ $t('quotations.items') }} ({{ totalSelectedCount
            }})</span>
        </div>

        <UButton color="primary" variant="soft" icon="i-lucide-check" :label="$t('common.update')"
          @click="isOpen = false" />
      </div>
    </template>
  </UModal>

  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
</template>
