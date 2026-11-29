<script setup lang="ts">
const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { fetchList: fetchSuppliers, suppliers } = useAdminSupplier()
const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()
const { createOrder, purchaseOrderSchema: schema, loading, fetchItemPriceBySupplier, fetchItemSuggestions } = useAdminInventory()
const { getUomLabel, getTotalStock } = useAdminItem()
const { formatCurrency, getCurrencySymbol } = useCurrency()
const { t } = useI18n()
const toast = useToast()
const formRef = ref()

const form = reactive({
  supplierId: '',
  warehouseId: '',
  expectedDeliveryDate: undefined as number | undefined,
  items: [] as any[],
  totalAmount: 0
})

const showProductSelector = ref(false)
const showConfirmModal = ref(false)
const showRemoveModal = ref(false)
const itemToRemove = ref<any>(null)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const productSelectorRef = ref()

onMounted(() => {
  fetchSuppliers({ isDeleted: false, limit: 100 })
  fetchWarehouses({ isDeleted: false, limit: 0, sort: 'title' })
})

const supplierOptions = computed(() => suppliers.value.map(s => ({
  id: s._id,
  label: s.title,
  code: s.code
})))

const selectedSupplier = computed(() => suppliers.value.find(s => s._id === form.supplierId))

const warehouseOptions = computed(() => warehouses.value.map(w => ({
  id: w._id,
  label: w.title
})))

// Watch for supplier change to update prices
watch(() => form.supplierId, async (newVal) => {
  if (!newVal || form.items.length === 0) return

  // Loading overlay or toast could be added here
  for (const item of form.items) {
    const price = await fetchItemPriceBySupplier(item.itemId, newVal, item.variantSku)
    if (price > 0) {
      item.purchasePrice = price
    }
  }
})

// Product Selection
const handleSelectProducts = async (selectedProducts: any[]) => {
  for (const p of selectedProducts) {
    const existing = form.items.find(i =>
      i.itemId === (p.itemId || p._id) && i.variantId === p.variantId
    )
    if (!existing) {
      // Auto-fill price logic
      let price = p.lastImportPrice || p.basePrice || 0
      if (form.supplierId) {
        const supplierPrice = await fetchItemPriceBySupplier(p.itemId || p._id, form.supplierId, p.variantSku)
        if (supplierPrice > 0) price = supplierPrice
      }

      const newItem = reactive({
        itemId: p.itemId || p._id,
        sku: p.sku,
        title: p.title,
        displayName: p.displayName,
        uom: p.uom, // Ensure uom is carried over
        thumbnail: p.thumbnail,
        type: p.type, // crucial for getTotalStock
        stock: p.stock, // crucial for getTotalStock
        variants: p.variants, // crucial for getTotalStock
        quantity: 1,
        purchasePrice: price,
        variantId: p.variantId,
        variantSku: p.variantSku, // tracked for price suggestions
        suggestions: [] as any[]
      })

      form.items.push(newItem)

      // Fetch suggestions for insight
      fetchItemSuggestions(p.itemId || p._id, p.variantSku).then(res => {
        newItem.suggestions = res
      })
    }
  }
  showProductSelector.value = false
}

const removeItem = (item: any) => {
  itemToRemove.value = item
  showRemoveModal.value = true
}

const confirmRemoveItem = () => {
  if (itemToRemove.value) {
    const index = form.items.indexOf(itemToRemove.value)
    if (index !== -1) {
      form.items.splice(index, 1)
    }
    itemToRemove.value = null
  }
  showRemoveModal.value = false
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

// Helpers for Price Insight
const minPrice = (item: any) => {
  if (!item.suggestions?.length) return 0
  return Math.min(...item.suggestions.map((s: any) => s.price))
}

const getPriceStatus = (item: any) => {
  if (!item.suggestions?.length) return 'none'
  const min = minPrice(item)
  if (min === 0) return 'none'
  return item.purchasePrice <= min ? 'best' : 'expensive'
}

const isExpensive = (item: any) => {
  return getPriceStatus(item) === 'expensive'
}

const totalAmount = computed(() => {
  return form.items.reduce((sum, item) => sum + ((item.quantity || 0) * (item.purchasePrice || 0)), 0)
})

const columns = computed(() => [
  { key: 'product', label: t('common.name'), slot: 'product', class: 'flex-[2]' },
  { key: 'stock', label: t('products.stock'), slot: 'stock', class: 'w-30 justify-center', rowClass: 'justify-center' },
  { key: 'quantity', label: t('common.quantity'), slot: 'quantity', class: 'justify-center w-32', rowClass: 'justify-center' },
  { key: 'purchasePrice', label: `${t('products.unit_price')} (${getCurrencySymbol()})`, slot: 'price', class: 'justify-end w-56', rowClass: 'justify-end' },
  { key: 'total', label: `${t('common.total')} (${getCurrencySymbol()})`, slot: 'total', class: 'justify-end w-44', rowClass: 'justify-end font-bold text-primary' }
  // { key: 'actions', label: '', slot: 'actions', class: 'w-12' }
])

watch(totalAmount, (val) => {
  form.totalAmount = val
})

const onError = (event) => {
  // console.log(event)
}
const onSave = async () => {
  try {
    if (!form.items || !form.items.length)
      toast.add({ title: t('common.error'), description: t('error.one_item_required'), color: 'error' })
    await formRef.value.validate()
  } catch (e) {
    return null
  }
  showConfirmModal.value = true
}

const handleCreateOrder = async () => {
  if (loading.action) return

  const payload = {
    ...form,
    expectedDeliveryDate: form.expectedDeliveryDate ? new Date(form.expectedDeliveryDate).getTime() : undefined
  }

  const res = await createOrder(payload)
  if (res) {
    showConfirmModal.value = false
    navigateTo(localePath(`/inventory/purchase-orders/${res._id}`))
  }
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center w-full md:w-auto gap-2">
      <UButton :to="localePath('/inventory/purchase-orders')" color="neutral" variant="ghost"
        icon="i-lucide-arrow-left" />
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('common.create') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('inventory.new_purchase_orders') }}
          </div>
        </div>
      </div>
    </div>
    <!-- Desktop Actions -->
    <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
      <UButton type="submit" color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
        :label="$t('common.create')" @click="onSave" />
    </div>
  </div>

  <div class="flex-1 flex flex-col overflow-hidden">
    <UForm ref="formRef" :schema="schema" :state="form" class="flex-1 flex flex-col overflow-hidden" @error="onError"
      @submit="onSave">
      <!-- Main Info -->
      <div class="shrink-0 p-3 sm:p-5 space-y-6 pb-0">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <UFormField :label="$t('suppliers.title')" name="supplierId" required>
            <div class="flex flex-col gap-2">
              <USelectMenu v-model="form.supplierId" :items="supplierOptions" value-key="id" label-key="label"
                searchable icon="i-lucide-truck" :placeholder="$t('suppliers.select')"
                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                <template #item-label="{ item }">
                  <div class="flex items-center gap-2">
                    <span class="font-medium">{{ item.label }}</span>
                    <span class="text-xs text-gray-400 font-mono">{{ item.code }}</span>
                  </div>
                </template>
                <template #empty>{{ $t('common.no_data') }}</template>
              </USelectMenu>

              <!-- Supplier Info -->
              <div v-if="selectedSupplier"
                class="bg-gray-50 dark:bg-gray-800 rounded-md p-3 text-sm space-y-1.5 border border-gray-100 dark:border-gray-700">
                <div class="flex items-center gap-2" v-if="selectedSupplier.rating">
                  <UIcon name="i-lucide-star" class="w-4 h-4 text-yellow-500" />
                  <span class="font-medium">
                    {{ $t('common.rating') }}: {{ selectedSupplier.rating }}/5
                  </span>
                </div>
                <!-- Contact Info -->
                <div class="flex items-center gap-2" v-if="selectedSupplier.email || selectedSupplier.phone">
                  <UIcon name="i-lucide-phone" class="w-4 h-4" />
                  <span class="font-medium">{{ $t('common.phone') }}: </span>
                  <span class="text-gray-600 dark:text-gray-400">
                    {{ selectedSupplier.phone || selectedSupplier.email }}
                  </span>
                </div>
              </div>
            </div>
          </UFormField>

          <UFormField :label="$t('warehouses.title')" name="warehouseId" required>
            <USelectMenu v-model="form.warehouseId" :items="warehouseOptions" value-key="id" label-key="label"
              icon="i-lucide-warehouse" :placeholder="$t('warehouses.select')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>

          <UFormField :label="$t('common.delivery_date')" name="expectedDeliveryDate">
            <LazyInputsInputDate v-model="form.expectedDeliveryDate" :min-value="Date.now()" />
          </UFormField>
        </div>
      </div>

      <!-- Products Selection -->
      <div class="flex-1 flex flex-col min-h-0 p-3 sm:p-5">
        <div class="flex justify-between items-center mb-4">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-package" class="w-5 h-5 text-primary" />
            <h2 class="text-xs font-bold uppercase italic tracking-tight text-primary">
              {{ $t('products.list') }}
            </h2>
          </div>
          <UButton icon="i-lucide-plus" size="sm" variant="soft" :label="$t('products.add')"
            @click=" showProductSelector = true" />
        </div>

        <!-- <UFormField name="items" class="flex-1 flex flex-col h-full"> -->
        <div class="flex flex-col flex-1 min-h-0 relative">
          <LazyGridList :items="form.items" :columns="columns" item-key="itemId">
            <!-- Product Column -->
            <template #product="{ item }">
              <div class="flex items-center gap-2">
                <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="sm"
                  img-class="object-cover" @click.stop="openPreviewModal(item.thumbnail)" />
                <div class="flex flex-col min-w-0">
                  <span class="font-bold text-gray-900 dark:text-gray-100 truncate">
                    {{ item.displayName || getLocalizedValue(item.title) }}
                  </span>
                  <span class="text-xs text-gray-500 font-mono">{{ item.sku }}</span>
                </div>
              </div>
            </template>

            <!-- Stock Column -->
            <template #stock="{ item }">
              <div class="flex items-center gap-1">
                <span class="text-sm font-medium flex items-center gap-1"
                  :class="getTotalStock(item) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                  <UIcon name="i-lucide-box" class="w-3 h-3" />
                  {{ getTotalStock(item) }}
                </span>
                <span class="text-sm font-medium">
                  {{ getUomLabel(item.uom) }}
                </span>
              </div>
            </template>

            <!-- Quantity Column -->
            <template #quantity="{ item }">
              <UInputNumber v-model="item.quantity" :min="1" size="sm" class="w-full text-center" />
            </template>

            <!-- Price Column -->
            <template #price="{ item }">
              <div class="flex items-center gap-1 min-w-[120px]">
                <UInputNumber v-model="item.purchasePrice" :min="0" size="sm" class="flex-1 text-right"
                  :ui="{ base: isExpensive(item) ? 'ring-2 ring-warning-200 dark:ring-warning-900 border-warning-500 font-bold' : 'font-semibold' }" />
                <UTooltip v-if="getPriceStatus(item) === 'best'" :text="$t('inventory.best_price_tooltip')">
                  <UIcon name="i-lucide-check-circle" class="w-4 h-4 text-green-500" />
                </UTooltip>
                <UPopover v-else-if="getPriceStatus(item) === 'expensive'" mode="hover" :popper="{ placement: 'top' }">
                  <UIcon name="i-lucide-alert-triangle" class="w-4 h-4 text-orange-500 animate-pulse cursor-help" />
                  <template #content>
                    <div class="p-3 w-72 space-y-2">
                      <div
                        class="flex items-center gap-2 text-orange-500 font-bold text-xs uppercase border-b border-orange-100 pb-1 mb-1">
                        <UIcon name="i-lucide-trending-down" class="w-3 h-3" />
                        <span>{{ $t('inventory.cheaper_supplier_available') }}</span>
                      </div>
                      <div class="space-y-1">
                        <div v-for="(s, idx) in item.suggestions" :key="idx"
                          class="flex justify-between items-center text-xs py-1 border-b border-gray-100 dark:border-gray-800 last:border-0"
                          :class="{ 'font-bold bg-green-50 dark:bg-green-900/20 px-1 -mx-1 rounded': s.price === minPrice(item) }">
                          <div class="flex flex-col">
                            <span class="truncate pr-2 font-medium">
                              {{ s.supplier?.title }}
                            </span>
                            <span v-if="s.price < item.purchasePrice" class="text-[10px] text-green-600">
                              📉 {{ $t('inventory.cheaper_by') }}:
                              {{ formatCurrency(item.purchasePrice - s.price) }}
                            </span>
                          </div>
                          <span class="whitespace-nowrap font-mono">
                            {{ formatCurrency(s.price) }}
                          </span>
                        </div>
                      </div>
                      <p class="text-[10px] text-gray-400 italic mt-1">
                        {{ $t('inventory.cheaper_supplier_hint') }}
                      </p>
                    </div>
                  </template>
                </UPopover>
                <UIcon v-else name="i-lucide-clock-plus" class="w-4 h-4 text-gray-500" />
              </div>
            </template>

            <!-- Total Column -->
            <template #total="{ item }">
              <span class="font-bold text-primary">
                {{ formatCurrency((item.quantity || 0) * (item.purchasePrice || 0)) }}
              </span>
            </template>

            <!-- Actions Column -->
            <template #actions="{ item }">
              <UButton icon="i-lucide-trash" color="error" variant="ghost" size="xs" @click="removeItem(item)" />
            </template>

            <!-- Mobile Content -->
            <template #mobile-content="{ item }">
              <div class="space-y-3">
                <div class="flex justify-between items-start">
                  <div class="flex items-center gap-2">
                    <UAvatar :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="sm"
                      img-class="object-cover" @click.stop="openPreviewModal(item.thumbnail)" />
                    <div class="flex flex-col min-w-0">
                      <span class="font-bold text-gray-900 dark:text-gray-100 line-clamp-2">
                        {{ item.displayName || getLocalizedValue(item.title) }}
                      </span>
                      <span class="text-xs text-gray-500 font-mono">{{ item.sku }}</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1">
                    <span class="text-sm font-medium flex items-center gap-1"
                      :class="getTotalStock(item) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                      <UIcon name="i-lucide-box" class="w-3 h-3" />
                      {{ getTotalStock(item) }}
                    </span>
                    <span class="text-sm font-medium">
                      {{ getUomLabel(item.uom) }}
                    </span>
                  </div>
                  <UButton icon="i-lucide-trash" color="error" variant="ghost" size="xs" @click="removeItem(item)" />
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">
                      {{ $t('common.quantity') }}
                    </label>
                    <UInputNumber v-model="item.quantity" :min="1" size="sm" />
                  </div>
                  <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">
                      {{ $t('products.unit_price') }}
                    </label>
                    <div class="flex items-center gap-2">
                      <UInputNumber v-model="item.purchasePrice" :min="0" size="sm" class="flex-1 text-right"
                        :ui="{ base: isExpensive(item) ? 'ring-2 ring-warning-200 dark:ring-warning-900 border-warning-500 font-bold' : 'font-semibold' }" />
                      <UTooltip v-if="getPriceStatus(item) === 'best'" :text="$t('inventory.best_price_tooltip')">
                        <UIcon name="i-lucide-check-circle" class="w-4 h-4 text-green-500" />
                      </UTooltip>
                      <UPopover v-else-if="getPriceStatus(item) === 'expensive'" mode="hover"
                        :popper="{ placement: 'top' }">
                        <UIcon name="i-lucide-alert-triangle"
                          class="w-4 h-4 text-orange-500 animate-pulse cursor-help" />
                        <template #content>
                          <div class="p-3 w-72 space-y-2">
                            <div
                              class="flex items-center gap-2 text-orange-500 font-bold text-xs uppercase border-b border-orange-100 pb-1 mb-1">
                              <UIcon name="i-lucide-trending-down" class="w-3 h-3" />
                              <span>{{ $t('inventory.cheaper_supplier_available') }}</span>
                            </div>
                            <div class="space-y-1">
                              <div v-for="(s, idx) in item.suggestions" :key="idx"
                                class="flex justify-between items-center text-xs py-1 border-b border-gray-100 dark:border-gray-800 last:border-0"
                                :class="{ 'font-bold bg-green-50 dark:bg-green-900/20 px-1 -mx-1 rounded': s.price === minPrice(item) }">
                                <div class="flex flex-col">
                                  <span class="truncate pr-2 font-medium">
                                    {{ s.supplier?.title }}
                                  </span>
                                  <span v-if="s.price < item.purchasePrice" class="text-[10px] text-green-600">
                                    📉 {{ $t('inventory.cheaper_by') }}:
                                    {{ formatCurrency(item.purchasePrice - s.price) }}
                                  </span>
                                </div>
                                <span class="whitespace-nowrap font-mono">
                                  {{ formatCurrency(s.price) }}
                                </span>
                              </div>
                            </div>
                          </div>
                        </template>
                      </UPopover>
                    </div>
                  </div>
                </div>

                <div class="flex justify-between items-center pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span class="text-xs font-bold text-gray-500 uppercase">{{ $t('common.total') }}</span>
                  <span class="text-sm font-bold text-primary">
                    {{ formatCurrency((item.quantity || 0) * (item.purchasePrice || 0)) }}
                  </span>
                </div>
              </div>
            </template>
            <template #last-item>
              <div class="pb-12"></div>
            </template>
            <!-- Empty State -->
            <template #empty>
              <div class="flex flex-col items-center gap-3 py-8">
                <UIcon name="i-lucide-shopping-cart" class="w-12 h-12 text-gray-300" />
                <p class="text-sm text-gray-500">{{ $t('common.no_data') }}</p>
                <UButton variant="link" size="sm" @click="showProductSelector = true">
                  {{ $t('products.add') }}
                </UButton>
              </div>
            </template>
          </LazyGridList>
        </div>
        <!-- </UFormField> -->
      </div>
    </UForm>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px] z-30">
    <div class="flex items-center gap-2 text-xs font-medium px-1">
      <div class="flex flex-col">
        <span class="text-gray-500 uppercase text-[10px] tracking-widest font-bold">
          {{ $t('inventory.total_amount') }}
        </span>
        <span class="text-lg font-bold text-primary leading-none">
          {{ formatCurrency(totalAmount) }}
        </span>
      </div>
      <div v-if="form.items.length" class="ml-4 pl-4 border-l border-gray-200 dark:border-gray-800 flex flex-col">
        <span class="text-gray-500 uppercase text-[10px] tracking-widest font-bold">
          {{ $t('products.items') }}
        </span>
        <span class="text-sm font-bold">
          {{ form.items.length }}
        </span>
      </div>
    </div>

    <div class="flex md:hidden items-center gap-2">
      <!-- <UButton v-if="form.items.length" icon="i-lucide-plus" size="sm" variant="ghost" class="hidden sm:flex"
          @click="showProductSelector = true">
          {{ $t('products.add') }}
        </UButton> -->
      <UButton color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
        :label="$t('common.create')" @click="onSave" class="px-6" />
    </div>
  </div>

  <!-- Product Selector -->
  <LazyInventorySuppliersItemSelector v-if="showProductSelector" v-model:open="showProductSelector"
    :supplier-id="form.supplierId" @confirm="handleSelectProducts" />
  <!-- Create Order Confirmation -->
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t('inventory.create')"
    :description="$t('inventory.create_confirm')" :cancel-label="$t('common.cancel')"
    :confirm-label="$t('common.confirm')" color="primary" @confirm="handleCreateOrder"
    :loading="loading.action" />

  <!-- Remove Item Confirmation -->
  <LazyBaseConfirmModal v-if="showRemoveModal" v-model="showRemoveModal" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc_name', [getLocalizedValue(itemToRemove?.title)])"
    :cancel-label="$t('common.cancel')" :confirm-label="$t('common.remove')" color="error"
    @confirm="confirmRemoveItem" />

  <!-- Preview Modal -->
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
</template>
