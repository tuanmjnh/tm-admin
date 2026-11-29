<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const props = defineProps<{
  open: boolean
  warehouseId?: string
}>()

const warehouseIdModel = defineModel<string>('warehouseId')

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm', value: any[]): void
}>()

const isOpen = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val)
})

const toast = useToast()
const { t } = useI18n()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()
const { posSearch } = usePosSession()
const { fetchCategories, categories } = useAdminItemCategory()
const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()

// State
const search = ref('')
const categoryId = ref<string | undefined>(undefined)
const items = ref<any[]>([])
const loading = ref(false)
const canLoadMore = ref(false)
const nextCursor = ref<string | null>(null)
const selectedItems = ref<any[]>([])

// Initialization
onMounted(async () => {
  fetchCategories()
  fetchWarehouses({ limit: 100, sort: 'title' })
  loadList(true)
})

const categoryOptions = computed(() => {
  return [
    { id: undefined, label: t('common.all') },
    ...categories.value.map((c) => ({
      id: c._id,
      label: getLocalizedValue(c.title)
    }))
  ]
})

const warehouseOptions = computed(() => warehouses.value.map(w => ({
  id: w._id,
  label: w.title
})))

const loadList = async (reset = false) => {
  if (loading.value) return
  loading.value = true

  if (reset) {
    nextCursor.value = null
  }

  try {
    const res = await posSearch({
      q: search.value,
      categories: categoryId.value ? [categoryId.value] : undefined,
      warehouseId: warehouseIdModel.value || props.warehouseId,
      cursor: reset ? undefined : (nextCursor.value || undefined),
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
  } finally {
    loading.value = false
  }
}

watch([categoryId, () => props.warehouseId, warehouseIdModel], () => {
  loadList(true)
})

const handleSearch = useDebounceFn((val: string) => {
  search.value = val
  loadList(true)
}, 500)

const columns = computed(() => [
  {
    key: 'product',
    label: t('inventory.items'),
    class: 'flex-1 min-w-[200px]'
  },
  {
    key: 'price',
    label: t('products.price'),
    class: 'w-32 text-right justify-end flex'
  },
  {
    key: 'stock',
    label: t('inventory.on_hand'),
    class: 'w-24 text-center justify-center flex'
  }
])

const isSelected = (id: string) => {
  return selectedItems.value.some(i => i._id === id || (i.variantId && `${i.itemId}-${i.variantId}` === id))
}

const showVariantSelection = ref(false)
const itemForVariant = ref<any>(null)

const toggleSelect = (item: any) => {
  if (isSelected(item._id)) {
    selectedItems.value = selectedItems.value.filter(i => i._id !== item._id && `${i.itemId}-${i.variantId}` !== item._id)
    return
  }

  if (item.isVariable && item.variants?.length > 0) {
    itemForVariant.value = item
    showVariantSelection.value = true
  } else {
    // Stock Check
    if ((item.stock || 0) <= 0) {
      toast.add({
        title: t('inventory.out_of_stock'),
        description: getLocalizedValue(item.title),
        color: 'error'
      })
      return
    }

    // Standardized item object for selected list
    selectedItems.value.push({
      _id: item._id, // UI logical ID (can be hyphenated)
      itemId: item.itemId || item._id, // Database Item ID
      variantId: item.variantId || null, // Database Variant ID
      itemName: item.itemName || getLocalizedValue(item.title),
      sku: item.sku,
      price: item.price || item.basePrice || 0,
      quantity: 1,
      thumbnail: item.thumbnail,
      attributes: item.attributes,
      uom: item.uom,
      stock: item.stock
    })
  }
}

const selectVariant = (variant: any) => {
  const cartId = `${itemForVariant.value._id}-${variant._id}`
  if (!isSelected(cartId)) {
    // Stock Check
    if ((variant.stock || 0) <= 0) {
      toast.add({
        title: t('inventory.out_of_stock'),
        description: `${getLocalizedValue(itemForVariant.value.title)} (${variant.attributes.map((a: any) => a.v).join('/')})`,
        color: 'error'
      })
      return
    }

    selectedItems.value.push({
      _id: cartId,
      itemId: itemForVariant.value._id,
      variantId: variant._id,
      itemName: `${getLocalizedValue(itemForVariant.value.title)} (${variant.attributes.map((a: any) => a.v).join('/')})`,
      sku: variant.sku,
      price: variant.price || variant.salePrice || variant.basePrice || itemForVariant.value.price || 0,
      quantity: 1,
      thumbnail: variant.thumbnail || itemForVariant.value.thumbnail,
      attributes: variant.attributes,
      stock: variant.stock,
      uom: itemForVariant.value.uom
    })
  }
  showVariantSelection.value = false
  itemForVariant.value = null
}

const selectedColumns = computed(() => [
  { key: 'product', label: t('inventory.items'), class: 'flex-1 min-w-[200px]' },
  { key: 'price', label: t('products.price'), class: 'w-32 text-right justify-end flex' }
  // { key: 'actions', label: '', class: 'w-10 text-right' }
])

const showRemoveSelectedModal = ref(false)
const showClearAllModal = ref(false)
const selectedItemToRemove = ref<any>(null)

const confirmRemoveSelected = (item: any) => {
  selectedItemToRemove.value = item
  showRemoveSelectedModal.value = true
}

const onConfirmRemoveSelected = () => {
  if (selectedItemToRemove.value) {
    selectedItems.value = selectedItems.value.filter(i => i._id !== selectedItemToRemove.value._id)
    selectedItemToRemove.value = null
  }
  showRemoveSelectedModal.value = false
  showClearAllModal.value = false
}

const confirmClearAll = () => {
  showClearAllModal.value = true
}

const onConfirmClearAll = () => {
  selectedItems.value = []
  showClearAllModal.value = false
  showClearAllModal.value = false
}

const handleConfirm = () => {
  emit('confirm', selectedItems.value)
  selectedItems.value = []
  isOpen.value = false
}

defineExpose({
  selectedItems,
  handleConfirm
})
</script>

<template>
  <LazyBaseResponsiveSlideover v-model:open="isOpen" :title="t('products.select')"
    :ui="{ content: 'w-screen sm:max-w-2xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #body>
      <div class="h-full flex flex-col min-h-0 gap-4">
        <!-- Selected Items List -->
        <div class="flex flex-col min-h-0 h-[40%]">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold flex items-center gap-2">
              <UIcon name="i-lucide-shopping-cart" class="text-primary" />
              {{ $t('common.selected') }}
              <UBadge size="sm" variant="subtle">{{ selectedItems.length }}</UBadge>
            </h3>
            <UButton v-if="selectedItems.length > 0" :label="$t('common.clear_all')" color="error" variant="ghost"
              size="xs" @click="confirmClearAll" />
          </div>

          <div v-if="selectedItems.length > 0"
            class="flex-1 overflow-y-auto border border-gray-200 dark:border-gray-800 rounded-lg p-2 bg-gray-50/50 dark:bg-gray-900/50">
            <LazyGridList :items="selectedItems" :columns="selectedColumns" hide-header class="h-full">
              <template #product="{ item }">
                <div class="flex items-center gap-2 py-1">
                  <UAvatar :src="getImage(item?.thumbnail)" size="2xs" />
                  <div class="flex flex-col min-w-0">
                    <span class="text-xs font-bold truncate">{{ item.itemName || getLocalizedValue(item.title) }}</span>
                    <span class="text-[9px] text-gray-500 font-mono">{{ item.sku }}</span>
                  </div>
                </div>
              </template>

              <template #price="{ item }">
                <span class="text-xs font-bold text-primary">{{ formatCurrency(item.price || 0) }}</span>
              </template>

              <template #actions="{ item }">
                <UButton icon="i-lucide-x" color="error" variant="ghost" size="xs"
                  @click.stop="confirmRemoveSelected(item)" />
              </template>

              <!-- Mobile Selected View -->
              <template #mobile-content="{ item }">
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 min-w-0">
                    <UAvatar :src="getImage(item?.thumbnail)" size="xs" />
                    <div class="flex flex-col min-w-0">
                      <span class="text-xs font-bold truncate">{{ item.itemName || getLocalizedValue(item.title)
                      }}</span>
                      <span class="text-[9px] text-gray-500 font-mono">{{ item.sku }}</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <span class="text-xs font-bold text-primary">{{ formatCurrency(item.price || 0) }}</span>
                    <UButton icon="i-lucide-x" color="error" variant="ghost" size="xs"
                      @click.stop="confirmRemoveSelected(item)" />
                  </div>
                </div>
              </template>
            </LazyGridList>
          </div>
          <div v-else
            class="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-lg bg-gray-50/30 dark:bg-gray-900/30 text-gray-400">
            <UIcon name="i-lucide-shopping-bag" class="text-2xl mb-1 opacity-20" />
            <p class="text-xs">{{ $t('suppliers.no_items_selected_yet') }}</p>
          </div>
        </div>

        <USeparator />

        <!-- Available Items to Pick -->
        <div class="flex-1 flex flex-col min-h-0 overflow-x-hidden">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold flex items-center gap-2">
              <UIcon name="i-lucide-plus-circle" class="text-gray-400" />
              {{ $t('suppliers.available_items') }}
            </h3>
          </div>

          <!-- Search and Filter -->
          <div class="flex flex-col sm:flex-row gap-2 items-center shrink-0 mb-3">
            <UInput v-model="search" icon="i-lucide-search" :placeholder="$t('common.search')" autofocus
              class="flex-1 w-full" @update:modelValue="handleSearch" />
            <div class="flex gap-2 w-full sm:w-auto">
              <USelectMenu v-model="categoryId" :items="categoryOptions" value-key="id" label-key="label"
                :placeholder="$t('categories.product')" class="flex-1 sm:w-40"
                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                <template #empty>{{ $t('common.no_data') }}</template>
              </USelectMenu>

              <USelectMenu v-model="warehouseIdModel" :items="warehouseOptions" value-key="id" label-key="label"
                disabled :placeholder="$t('warehouses.select')" class="flex-1 sm:w-40"
                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" icon="i-lucide-warehouse">
                <template #empty>{{ $t('common.no_data') }}</template>
              </USelectMenu>
            </div>
          </div>

          <!-- Product List using GridList -->
          <div class="flex-1 min-h-0 bg-transparent flex flex-col">
            <LazyGridList :items="items" :columns="columns" :loading="loading" v-model:selected="selectedItems"
              :can-load-more="canLoadMore" @load-more="loadList(false)" @refresh="loadList(true)"
              @click="(item) => toggleSelect(item)" class="flex-1" hide-header>
              <!-- Desktop Templates -->
              <template #product="{ item }">
                <div class="flex items-center gap-3 py-1"
                  :class="{ 'opacity-50 grayscale-[0.5]': (item.stock || 0) <= 0 && !item.isVariable }">
                  <UAvatar :src="getImage(item?.thumbnail)" size="sm" />
                  <div class="flex flex-col min-w-0">
                    <span class="text-sm font-bold truncate group-hover:text-primary transition-colors">
                      {{ getLocalizedValue(item.title) }}
                    </span>
                    <div class="flex items-center gap-2 text-[10px] text-gray-500">
                      <span class="font-mono">{{ item.sku }}</span>
                      <span v-if="item.isVariable"
                        class="bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1 rounded">
                        {{ t('products.variants') }}
                      </span>
                    </div>
                  </div>
                </div>
              </template>

              <template #price="{ item }">
                <span class="text-sm font-bold text-primary">
                  {{ formatCurrency(item.price || 0) }}
                </span>
              </template>

              <template #stock="{ item }">
                <div class="flex items-center gap-1">
                  <UIcon name="i-lucide-package" class="w-3 h-3 text-gray-400" />
                  <UBadge :color="(item.stock || 0) > 0 ? 'success' : 'error'" variant="soft" size="xs">
                    {{ item.stock || 0 }}
                  </UBadge>
                </div>
              </template>

              <!-- Mobile Template -->
              <template #mobile-content="{ item }">
                <div class="flex gap-3"
                  :class="{ 'opacity-50 grayscale-[0.5]': (item.stock || 0) <= 0 && !item.isVariable }">
                  <UAvatar :src="getImage(item?.thumbnail)" size="md" />
                  <div class="flex-1 min-w-0">
                    <div class="flex justify-between items-start">
                      <div class="flex flex-col min-w-0">
                        <span class="text-sm font-bold truncate">
                          {{ getLocalizedValue(item.title) }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="text-[10px] text-gray-500 font-mono">{{ item.sku }}</span>
                          <span v-if="item.isVariable"
                            class="bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1 rounded text-[10px]">
                            {{ t('products.variants') }}
                          </span>
                        </div>
                      </div>
                      <div class="flex flex-col min-w-0">
                        <span class="text-sm font-bold text-primary">
                          {{ formatCurrency(item.price || 0) }}
                        </span>
                        <div class="flex items-center gap-1">
                          <UIcon name="i-lucide-package" class="w-3 h-3 text-gray-400" />
                          <span class="text-xs" :class="(item.stock || 0) > 0 ? 'text-success-500' : 'text-error-500'">
                            {{ item.stock || 0 }}
                          </span>
                        </div>
                      </div>
                    </div>
                    <!-- <div class="flex items-center justify-between mt-2">
                      <div class="flex items-center gap-1">
                        <span v-if="item.isVariable"
                          class="bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1 rounded text-[10px]">
                          {{ t('products.variants') }}
                        </span>
                      </div>
                      <div class="flex items-center gap-1">
                        <UIcon name="i-lucide-package" class="w-3 h-3 text-gray-400" />
                        <span class="text-xs" :class="(item.stock || 0) > 0 ? 'text-success-500' : 'text-error-500'">
                          {{ item.stock || 0 }}
                        </span>
                      </div>
                    </div> -->
                  </div>
                </div>
              </template>

              <template #empty>
                <div class="h-full flex flex-col items-center justify-center p-12 text-center opacity-50">
                  <UIcon name="i-lucide-shopping-bag" class="w-12 h-12 mb-2" />
                  <p class="text-sm">{{ $t('common.no_data') }}</p>
                </div>
              </template>
            </LazyGridList>
          </div>
        </div>

        <!-- Variant Selector Overlay -->
        <div v-if="showVariantSelection && itemForVariant"
          class="absolute inset-0 z-50 bg-white dark:bg-gray-900 flex flex-col animate-in slide-in-from-right duration-200">
          <div class="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
            <UButton variant="ghost" color="neutral" icon="i-lucide-arrow-left" @click="showVariantSelection = false" />
            <div class="flex flex-col">
              <h3 class="font-bold truncate">{{ getLocalizedValue(itemForVariant.title) }}</h3>
              <span class="text-[10px] text-gray-500 font-mono">{{ itemForVariant.sku }}</span>
            </div>
          </div>
          <div class="flex-1 overflow-y-auto p-4 space-y-2">
            <div v-for="variant in itemForVariant.variants" :key="variant._id"
              class="flex items-center justify-between p-3 rounded-xl border border-gray-100 dark:border-gray-800 hover:border-primary-300 transition-all cursor-pointer group"
              :class="{ 'opacity-50 grayscale-[0.5]': (variant.stock || 0) <= 0 }" @click="selectVariant(variant)">
              <div class="flex items-center gap-3">
                <UAvatar :src="getImage(variant?.thumbnail || itemForVariant.thumbnail)" size="sm" />
                <div class="flex flex-col">
                  <span class="text-sm font-bold">{{variant.attributes.map((a: any) => a.v).join(' / ')}}</span>
                  <span class="text-[10px] text-gray-500 font-mono">{{ variant.sku }}</span>
                </div>
              </div>
              <div class="flex flex-col items-end">
                <span class="text-sm font-bold text-primary">
                  {{ formatCurrency(variant.price || itemForVariant.price) }}
                </span>
                <div class="flex items-center gap-1">
                  <UIcon name="i-lucide-package" class="w-3 h-3 text-gray-400" />
                  <span class="text-[10px]" :class="(variant.stock || 0) > 0 ? 'text-success-500' : 'text-error-500'">
                    {{ variant.stock || 0 }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Confirm Modals -->
        <LazyBaseConfirmModal v-if="showRemoveSelectedModal" v-model="showRemoveSelectedModal"
          :title="$t('confirm.delete_title')"
          :description="$t('confirm.delete_desc_name', [selectedItemToRemove?.itemName || getLocalizedValue(selectedItemToRemove?.title)])"
          color="error" :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.trash_title')"
          @confirm="onConfirmRemoveSelected" />

        <LazyBaseConfirmModal v-if="showClearAllModal" v-model="showClearAllModal" :title="$t('common.clear_all')"
          :description="$t('confirm.delete_desc_all')" color="error" :cancel-label="$t('common.cancel')"
          :confirm-label="$t('confirm.trash_title')" @confirm="onConfirmClearAll" />
      </div>
    </template>

    <template #footer>
      <div class="flex justify-between items-center w-full">
        <span class="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-2">
          {{ selectedItems.length }} {{ $t('common.selected') }}
        </span>
        <div class="flex gap-2">
          <UButton color="neutral" variant="ghost" @click="isOpen = false">
            {{ $t('common.cancel') }}
          </UButton>
          <UButton color="primary" variant="soft" :disabled="!selectedItems.length" @click="handleConfirm">
            {{ $t('common.confirm') }}
          </UButton>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
