<script setup lang="ts">
import type { z } from 'zod'
import type { FormSubmitEvent } from '#ui/types'

const props = defineProps<{
  type: 'import' | 'export' | 'transfer' | 'adjustment' | 'damaged' | 'return_order',
  initialItem?: {
    item: string
    variant?: string | null
    quantity?: number
    unitCost?: number
  }
}>()

const emit = defineEmits<{
  (e: 'success'): void
  (e: 'close'): void
}>()

const { getLocalizedValue } = useContentLocale()
const { adjustStock, adjustmentSchema, loading, fetchAdjustmentData, searchProducts } = useAdminInventory()

type Schema = z.output<typeof adjustmentSchema>

const state = reactive<Schema>({
  type: props.type,
  warehouse: '',
  toWarehouse: '',
  items: props.initialItem ? [{
    item: props.initialItem.item,
    variant: props.initialItem.variant || null,
    quantity: props.initialItem.quantity || 1,
    unitCost: props.initialItem.unitCost || 0
  }] : [{ item: '', variant: null, quantity: 1, unitCost: 0 }],
  note: '',
  reference: ''
})

const formRef = ref()

const onSubmit = async (event?: FormSubmitEvent<Schema>) => {
  const data = event?.data || state
  const res = await adjustStock(data)
  if (res) {
    emit('success')
  }
}

const submit = () => {
  formRef.value?.submit()
}

defineExpose({
  submit
})

const { warehouses, items: initialItems, purchaseOrders, orders: salesOrders } = await fetchAdjustmentData()

// Cache for products to ensure variants are always available even if item is not in current search list
const productCache = ref<any[]>(initialItems || [])

const warehouseOptions = computed(() => (warehouses || []).map((w: any) => ({
  label: w.title || w.name,
  value: w._id
})))

const productOptions = computed(() => (productCache.value || []).map((p: any) => ({
  label: getLocalizedValue(p.title) || p.name,
  value: p._id
})))

const onSearchProducts = async (q: string) => {
  if (!q) return productOptions.value
  const results = await searchProducts(q)
  // Add new items to cache if not already there
  results.forEach((p: any) => {
    if (!productCache.value.find(existing => existing._id === p._id)) {
      productCache.value.push(p)
    }
  })
  return results.map((p: any) => ({
    label: getLocalizedValue(p.title) || p.name,
    value: p._id
  }))
}

const referenceOptions = computed(() => {
  if (props.type === 'import' || props.type === 'return_order') {
    return (purchaseOrders || []).map((po: any) => po.code)
  }
  if (props.type === 'export') {
    return (salesOrders || []).map((o: any) => o.code)
  }
  return []
})

const onReferenceCreate = (val: string) => {
  state.reference = val
}

const getVariantOptions = (productId: string) => {
  const p = productCache.value.find((p: any) => p._id === productId)
  if (!p?.variants) return []
  return p.variants.map((v: any) => ({
    label: `${v.sku} (${v.attributes?.map((a: any) => a.v).join(', ')})`,
    value: v._id
  }))
}

const addItem = () => {
  state.items.push({ item: '', variant: null, quantity: 1, unitCost: 0 })
}

const isRemoveConfirmOpen = ref(false)
const removingIndex = ref<number | null>(null)

const removeItem = (index: number) => {
  const item = state.items[index]
  // Only confirm if the item has a product selected
  if (item.item) {
    removingIndex.value = index
    isRemoveConfirmOpen.value = true
  } else {
    state.items.splice(index, 1)
  }
}

const confirmRemove = () => {
  if (removingIndex.value !== null) {
    state.items.splice(removingIndex.value, 1)
    removingIndex.value = null
    isRemoveConfirmOpen.value = false
  }
}
</script>

<template>
  <UForm ref="formRef" :schema="adjustmentSchema" :state="state" class="flex flex-col gap-3" @submit="onSubmit">
    <!-- Main Content: Items List -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex justify-between items-center">
          <h3 class="font-semibold text-sm">{{ $t('inventory.items') }}</h3>
          <UButton size="sm" icon="i-lucide-plus" variant="soft" @click="addItem">
            {{ $t('common.add') }}
          </UButton>
        </div>
      </template>

      <!-- Scrollable Body -->
      <div class="h-[330px] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 font-sans">
        <div v-for="(item, index) in state.items" :key="index"
          class="p-3 flex gap-3 group relative transition-colors hover:bg-gray-50/50 dark:hover:bg-gray-800/50">
          <!-- Column Left: Product & Variant -->
          <div class="flex flex-1 flex-col md:flex-row gap-2 overflow-hidden">
            <div class="flex flex-1 flex-col gap-2 min-w-0">
              <UFormField :name="`items.${index}.item`" required>
                <USelectMenu v-model="item.item" :items="productOptions" :search="onSearchProducts" value-key="value"
                  label-key="label" searchable :placeholder="$t('products.select')" icon="i-lucide-package"
                  class="w-full" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                  @update:model-value="item.variant = null">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>

              <UFormField v-if="getVariantOptions(item.item).length > 0" :name="`items.${index}.variant`" required>
                <USelectMenu v-model="item.variant" :items="getVariantOptions(item.item)" value-key="value"
                  label-key="label" searchable :placeholder="$t('products.select_variant')" class="w-full"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" />
              </UFormField>
            </div>

            <!-- Column Right: Quantity & Price -->
            <div class="md:w-32 flex md:flex-col gap-2">
              <UFormField :name="`items.${index}.quantity`" required>
                <UTooltip :text="$t('products.stock_quantity')">
                  <UInputNumber v-model="item.quantity" :min="1" icon="i-lucide-hash" class="w-full"
                    :placeholder="$t('products.stock_quantity')" />
                </UTooltip>
              </UFormField>

              <UFormField :name="`items.${index}.unitCost`" required>
                <UTooltip v-if="props.type === 'import'" :text="$t('products.price')">
                  <UInputNumber v-model="item.unitCost" :min="0" icon="i-lucide-circle-dollar-sign" class="w-full"
                    :placeholder="$t('products.price')" />
                </UTooltip>
              </UFormField>
            </div>
          </div>
          <!-- Remove Action -->
          <div class="flex-none self-start mt-1">
            <UTooltip :text="$t('common.remove')">
              <UButton color="error" variant="ghost" icon="i-lucide-trash" size="sm" @click="removeItem(index)" />
            </UTooltip>
          </div>
        </div>

        <div v-if="state.items.length === 0" class="p-12 text-center text-gray-400 italic">
          <UIcon name="i-lucide-package-open" class="w-12 h-12 mx-auto mb-2 opacity-20" />
          <p>{{ $t('common.no_data') }}</p>
        </div>
      </div>
    </UCard>

    <!-- Sidebar: Configuration & Notes -->
    <UCard :ui="{ body: 'p-3 sm:p-3 flex flex-col gap-3' }">
      <template #header>
        <h3 class="font-semibold">{{ $t('common.info') }}</h3>
      </template>
      <UFormField :label="$t('inventory.warehouse')" name="warehouse" required>
        <USelectMenu v-model="state.warehouse" :items="warehouseOptions" value-key="value" label-key="label" searchable
          :placeholder="$t('warehouses.select')" icon="i-lucide-container"
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>

      <UFormField v-if="props.type === 'transfer'" :label="$t('inventory.to_warehouse')" name="toWarehouse" required>
        <USelectMenu v-model="state.toWarehouse" :items="warehouseOptions" value-key="value" label-key="label"
          searchable :placeholder="$t('warehouses.select')" icon="i-lucide-warehouse"
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>

      <UFormField :label="$t('inventory.reference')" name="reference">
        <USelectMenu v-model="state.reference" :items="referenceOptions" creatable
          :create-item="{ when: 'always', position: 'top' }" :placeholder="$t('inventory.reference')"
          icon="i-lucide-tag" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
          class="w-full" @create="onReferenceCreate">
          <template #create-item-label="{ item }">
            <div class="flex items-center gap-1">
              <span class="shrink-0">{{ $t('common.create') }}:</span>
              <UBadge class="shrink-0 truncate font-medium" variant="subtle" color="primary" size="sm">
                {{ item }}
              </UBadge>
            </div>
          </template>
        </USelectMenu>
      </UFormField>

      <UFormField :label="$t('inventory.note')" name="note">
        <UTextarea v-model="state.note" :rows="3" class="w-full" :maxlength="500" v-format-text:first />
        <span class="text-[10px] text-muted tabular-nums absolute top-[-20px] right-[15px]">
          {{ state.note?.length || 0 }}/500
        </span>
      </UFormField>
    </UCard>

    <!-- Remove Item Confirm Modal -->
    <LazyBaseConfirmModal v-model="isRemoveConfirmOpen" :title="$t('common.confirm_delete')"
      :description="$t('inventory.confirm_remove_item')" :confirm-label="$t('common.confirm')"
      :cancel-label="$t('common.cancel')" color="error" @confirm="confirmRemove" />
  </UForm>
</template>
