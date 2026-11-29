<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const props = defineProps<{
  open: boolean
  supplierId?: string | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm', value: (string | Models.Item)[]): void
}>()

const { getLocalizedValue } = useContentLocale()
const { t } = useI18n()
const isOpen = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val)
})

// Local State
const search = ref('')
const selectedItems = ref<(string | Models.Item)[]>([])
const loadingSelected = ref(false)
const { items, loading, canLoadMore, fetchList, getUomLabel, getTotalStock } = useAdminItem()
const { categories, fetchCategories } = useAdminItemCategory()
// const { fetchSupplierItems } = useAdminSupplier()
const categoryId = ref<string | undefined>(undefined)

// Initialization
onMounted(async () => {
  fetchCategories()
  loadList(true)

  // if (props.supplierId) {
  //   loadingSelected.value = true
  //   try {
  //     const supplierItems = await fetchSupplierItems(props.supplierId)
  //     selectedItems.value = supplierItems || []
  //   } finally {
  //     loadingSelected.value = false
  //   }
  // }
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

const columns = computed(() => [
  { key: 'title', label: t('common.title'), class: 'flex-1' }
])

const selectedIds = computed(() => {
  return new Set(selectedItems.value.map(i => typeof i === 'string' ? i : i._id!))
})

// Filter out already selected items from the available items list
const filteredAvailableItems = computed(() => {
  return items.value.filter(item => !selectedIds.value.has(item._id!))
})

const isAllSelected = computed({
  get() {
    if (filteredAvailableItems.value.length === 0) return false
    return filteredAvailableItems.value.every(p => isSelected(p._id!))
  },
  set(val) {
    if (val) {
      const newItems = [...selectedItems.value]
      filteredAvailableItems.value.forEach(p => {
        newItems.push(p)
      })
      selectedItems.value = newItems
    } else {
      // Unselect all available items
      const availableIds = new Set(filteredAvailableItems.value.map(p => p._id))
      selectedItems.value = selectedItems.value.filter(i => {
        const id = typeof i === 'string' ? i : i._id
        return !availableIds.has(id)
      })
    }
  }
})

const loadList = async (reset = false) => {
  if (loading.value.list) return

  await fetchList(
    {
      q: search.value,
      category: categoryId.value ? [categoryId.value] : undefined,
      sort: { createdAt: -1 },
      isDeleted: false,
      fields: 'title sku type variants basePrice thumbnail stock uom createdAt'
    },
    reset
  )
}

watch(categoryId, () => {
  loadList(true)
})

const handleSearch = useDebounceFn((val: string) => {
  search.value = val
  loadList(true)
}, 500)

const isSelected = (id: string) => {
  return selectedItems.value.some(i => {
    const sid = typeof i === 'string' ? i : i._id
    return sid === id
  })
}

const showVariantSelection = ref(false)
const itemForVariant = ref<any>(null)

const toggleSelect = (item: Models.Item) => {
  const id = item._id!
  if (isSelected(id)) {
    selectedItems.value = selectedItems.value.filter((i) => {
      const selectedId = typeof i === 'string' ? i : i._id
      return selectedId !== id
    })
    return
  }

  if (item.type === 'variable' && item.variants && item.variants.length > 0) {
    itemForVariant.value = item
    showVariantSelection.value = true
  } else {
    selectedItems.value.push(item)
  }
}

const selectVariant = (variant: any) => {
  if (!itemForVariant.value) return

  const cartId = `${itemForVariant.value._id}-${variant._id}`
  if (!isSelected(cartId)) {
    selectedItems.value.push({
      ...itemForVariant.value,
      _id: cartId,
      itemId: itemForVariant.value._id,
      variantId: variant._id,
      variantSku: variant.sku,
      title: itemForVariant.value.title, // keep original title for localization
      displayName: `${getLocalizedValue(itemForVariant.value.title)} (${variant.attributes.map((a: any) => a.v).join(' / ')})`,
      sku: variant.sku,
      basePrice: variant.price || variant.salePrice || variant.basePrice || itemForVariant.value.basePrice || 0,
      thumbnail: variant.thumbnail || itemForVariant.value.thumbnail,
      attributes: variant.attributes,
      stock: variant.stock
    })
  }
  showVariantSelection.value = false
  itemForVariant.value = null
}

const showConfirmModal = ref(false)
const showClearAllModal = ref(false)
const itemToRemove = ref<any>(null)

const confirmRemove = (item: any) => {
  itemToRemove.value = item
  showConfirmModal.value = true
}

const onConfirmRemove = () => {
  if (itemToRemove.value) {
    const id = typeof itemToRemove.value === 'string' ? itemToRemove.value : itemToRemove.value._id
    removeItem(id)
    itemToRemove.value = null
  }
  showConfirmModal.value = false
}

const confirmClearAll = () => {
  showClearAllModal.value = true
}

const onConfirmClearAll = () => {
  selectedItems.value = []
  showClearAllModal.value = false
}

const removeItem = (id: string) => {
  selectedItems.value = selectedItems.value.filter((i) => {
    const selectedId = typeof i === 'string' ? i : i._id
    return selectedId !== id
  })
}

const handleConfirm = () => {
  emit('confirm', selectedItems.value)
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
        <!-- Section 1: Selected Items -->
        <div class="flex flex-col h-[40%]">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold flex items-center gap-2">
              <UIcon name="i-lucide-check-circle-2" class="text-primary" />
              {{ $t('suppliers.selected_items') }}
              <UBadge size="sm" variant="subtle">{{ selectedItems.length }}</UBadge>
            </h3>
            <UButton v-if="selectedItems.length > 0" :label="$t('common.clear_all')" color="error" variant="ghost"
              size="xs" @click="confirmClearAll" />
          </div>

          <div v-if="loadingSelected"
            class="flex-1 flex flex-col items-center justify-center p-6 border border-gray-200 dark:border-gray-800 rounded-lg bg-gray-50/10 dark:bg-gray-900/10">
            <UIcon name="i-lucide-loader-2" class="text-2xl animate-spin text-primary opacity-50 mb-2" />
            <p class="text-xs text-gray-500">{{ $t('common.loading') }}...</p>
          </div>
          <div v-else-if="selectedItems.length > 0"
            class="flex-1 overflow-y-auto border border-gray-200 dark:border-gray-800 rounded-lg p-2 bg-gray-50/50 dark:bg-gray-900/50">
            <div class="space-y-1">
              <div v-for="item in selectedItems" :key="typeof item === 'string' ? item : item._id"
                class="flex items-center justify-between p-2 rounded-md hover:bg-white dark:hover:bg-gray-800 border border-transparent hover:border-gray-200 dark:hover:border-gray-700 transition-colors bg-white/50 dark:bg-gray-800/50">
                <div class="flex items-center gap-3 pr-4 overflow-hidden min-w-0 flex-1">
                  <UAvatar :src="getImage(typeof item === 'string' ? undefined : item?.thumbnail)"
                    :alt="typeof item === 'string' ? item : getLocalizedValue(item.title)" size="xs"
                    img-class="object-cover" />
                  <div class="flex flex-col min-w-0">
                    <span class="text-sm font-medium truncate">
                      {{ typeof item === 'string' ? item : getLocalizedValue(item.title) }}
                    </span>
                    <span v-if="typeof item !== 'string' && item.sku" class="text-[10px] text-gray-500 font-mono">
                      SKU: {{ item.sku }}
                    </span>
                  </div>
                </div>
                <UTooltip :text="$t('common.remove')">
                  <UButton icon="i-lucide-x" size="xs" color="error" variant="ghost" @click="confirmRemove(item)" />
                </UTooltip>
              </div>
            </div>
          </div>
          <div v-else
            class="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-lg bg-gray-50/30 dark:bg-gray-900/30 text-gray-400">
            <UIcon name="i-lucide-shopping-bag" class="text-2xl mb-1 opacity-20" />
            <p class="text-xs">{{ $t('suppliers.no_items_selected_yet') }}</p>
          </div>
        </div>

        <USeparator />

        <!-- Section 2: Available Items to Pick -->
        <div class="flex-1 flex flex-col min-h-0">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold flex items-center gap-2">
              <UIcon name="i-lucide-plus-circle" class="text-gray-400" />
              {{ $t('suppliers.available_items') }}
            </h3>
          </div>

          <div class="flex gap-2 items-center mb-3">
            <UInput v-model="search" icon="i-lucide-search" :placeholder="$t('common.search')" autofocus class="flex-1"
              @update:modelValue="handleSearch" />
            <USelectMenu v-model="categoryId" :items="categoryOptions" value-key="id" label-key="label"
              :placeholder="$t('categories.product')" class="w-40"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </div>

          <div class="flex-1 min-h-0">
            <LazyGridList :items="filteredAvailableItems" :columns="columns" :loading="loading.list" item-key="_id"
              hide-header :has-more="canLoadMore" @load-more="loadList(false)" viewMode="list"
              @refresh="loadList(true)">
              <template #title="{ item }">
                <div class="flex items-center justify-between w-full group cursor-pointer" @click="toggleSelect(item)">
                  <div class="flex items-center gap-3 overflow-hidden">
                    <UAvatar :src="getImage(item?.thumbnail)" :alt="getLocalizedValue(item.title)" size="md"
                      img-class="object-cover" />
                    <div class="flex flex-col min-w-0 pr-2">
                      <span class="font-medium text-sm truncate group-hover:text-primary">
                        {{ getLocalizedValue(item.title) }}
                      </span>
                      <div class="flex items-center gap-2 mt-0.5">
                        <span v-if="item.sku" class="font-mono text-[10px] text-gray-500 truncate">{{ item.sku }}</span>
                        <!-- Stock Info -->
                        <span class="text-[10px] font-medium flex items-center gap-1"
                          :class="getTotalStock(item) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                          <UIcon name="i-lucide-box" class="w-3 h-3" />
                          {{ getTotalStock(item) }}
                        </span>
                        <span class="text-[10px] font-medium">{{ getUomLabel(item.uom) }}</span>
                        <span v-if="item.type === 'variable'"
                          class="text-[9px] text-primary bg-primary-50 dark:bg-primary-900/20 px-1 rounded">
                          {{ item.variants?.length || 0 }} {{ $t("products.variants") }}
                        </span>
                      </div>
                    </div>
                  </div>
                  <UTooltip :text="$t('common.add')">
                    <UButton icon="i-lucide-plus" size="xs" color="primary" variant="soft" square />
                  </UTooltip>
                </div>
              </template>

              <template #mobile-content="{ item }">
                <div class="flex items-center justify-between w-full group py-1" @click="toggleSelect(item)">
                  <div class="flex items-center gap-3 overflow-hidden">
                    <UAvatar :src="getImage(item?.thumbnail)" :alt="getLocalizedValue(item.title)" size="sm"
                      img-class="object-cover" />
                    <div class="flex flex-col min-w-0 pr-2">
                      <span class="font-medium text-sm truncate">{{ getLocalizedValue(item.title) }}</span>
                      <div class="flex items-center gap-2">
                        <span v-if="item.sku" class="font-mono text-[10px] text-gray-500 truncate mt-0.5">
                          SKU: {{ item.sku }}
                        </span>
                        <!-- <span class="text-[10px] font-medium"
                          :class="getTotalStock(item) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                          {{ $t('products.stock') }}: {{ getTotalStock(item) }}
                        </span> -->
                        <span class="text-[10px] font-medium flex items-center gap-1"
                          :class="getTotalStock(item) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                          <UIcon name="i-lucide-box" class="w-3 h-3" />
                          {{ getTotalStock(item) }}/{{ getUomLabel(item.uom) }}
                        </span>
                        <span v-if="item.type === 'variable'"
                          class="text-[9px] text-primary bg-primary-50 dark:bg-primary-900/20 px-1 rounded">
                          {{ item.variants?.length || 0 }} {{ $t("products.variants") }}
                        </span>
                      </div>
                    </div>
                  </div>
                  <UButton icon="i-lucide-plus" size="xs" color="primary" variant="subtle" square />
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
              @click="selectVariant(variant)">
              <div class="flex items-center gap-3">
                <UAvatar :src="getImage(variant?.thumbnail || itemForVariant?.thumbnail)" size="sm" />
                <div class="flex flex-col">
                  <span class="text-sm font-bold">{{variant.attributes.map((a: any) => a.v).join(' / ')}}</span>
                  <span class="text-[10px] text-gray-500 font-mono">{{ variant.sku }}</span>
                </div>
              </div>
              <div class="flex flex-col items-end">
                <span class="text-sm font-bold text-primary">
                  {{ formatCurrency(variant.price || variant.salePrice ||
                    variant.basePrice || itemForVariant.basePrice) }}
                </span>
                <div class="flex items-center gap-1">
                  <UIcon name="i-lucide-box" class="w-3 h-3 text-gray-400" />
                  <span class="text-[10px]" :class="(variant.stock || 0) > 0 ? 'text-success-500' : 'text-error-500'">
                    {{ variant.stock || 0 }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Confirm Remove Modal -->
        <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t('confirm.delete_title')"
          :description="$t('confirm.delete_desc_name', [typeof itemToRemove === 'string' ? itemToRemove : getLocalizedValue(itemToRemove?.title)])"
          color="error" :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.trash_title')"
          @confirm="onConfirmRemove" />

        <!-- Confirm Clear All Modal -->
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
