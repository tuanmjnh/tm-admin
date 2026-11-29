<script setup lang="ts">
const { t } = useI18n()
const { formatCurrency } = useCurrency()
const localePath = useLocalePath()
const toast = useToast()

const {
  createQuotation,
  searchProducts,
  loading
} = useAdminQuotation()

const form = reactive({
  customerId: '',
  warehouseId: null as string | null,
  validUntil: null as number | null,
  items: [] as any[],
  discountAmount: 0,
  shippingFee: 0,
  customerNote: '',
  adminNote: '',
  internalNote: '',
  shippingAddress: {
    fullName: '',
    phone: '',
    street: '',
    ward: '',
    district: '',
    city: '',
    country: 'Vietnam'
  }
})

const customerSearch = ref('')
const customersList = ref<any[]>([])
const loadingCustomers = ref(false)

const loadCustomers = async () => {
  loadingCustomers.value = true
  try {
    const res: any = await $api('/api/v1/admin/commerce/customers/list', {
      method: 'POST',
      body: { q: customerSearch.value, limit: 50 }
    })
    customersList.value = res.data || []
  } catch (e) {
  } finally {
    loadingCustomers.value = false
  }
}

const customerOptions = computed(() => {
  return customersList.value.map(c => ({
    label: `${c.fullName || t('common.unknown')} (${c.phone || c.email || c.code || ''})`,
    value: c._id
  }))
})

watch(() => form.customerId, (newId) => {
  if (!newId) return
  const c = customersList.value.find((x: any) => x._id === newId)
  if (c) {
    form.shippingAddress.fullName = c.fullName || ''
    form.shippingAddress.phone = c.phone || ''
    if (c.addresses && c.addresses.length > 0) {
      const addr = c.addresses[0]
      form.shippingAddress.street = addr.street || ''
      form.shippingAddress.ward = addr.ward || ''
      form.shippingAddress.district = addr.district || ''
      form.shippingAddress.city = addr.city || ''
    }
  }
})

const warehouses = ref<any[]>([])
const loadWarehouses = async () => {
  try {
    const res: any = await $api('/api/v1/admin/inventory/warehouses/list', { method: 'POST', body: { limit: 50 } })
    warehouses.value = res.data || []
  } catch (e) {
  }
}

const warehouseOptions = computed(() => [
  { label: t('quotations.warehouse'), value: null },
  ...warehouses.value.map(w => ({
    label: `${w.title} (${w.code})`,
    value: w._id
  }))
])

const { duplicateState, clearDuplicateData } = useDuplicateData()
const showCloneOrderModal = ref(false)
const isProductModalOpen = ref(false)

const openProductModal = () => {
  isProductModalOpen.value = true
}

const addItemFromProduct = (product: any, variant: any = null) => {
  const basePrice = Number(variant?.salePrice || variant?.basePrice || product.salePrice || product.basePrice || 0)
  const importPrice = Number(variant?.lastImportPrice || variant?.costPrice || product.lastImportPrice || product.costPrice || 0)

  const existingIdx = form.items.findIndex(
    i => String(i.itemId) === String(product._id) && (!variant || String(i.variantId) === String(variant._id))
  )

  if (existingIdx >= 0) {
    form.items[existingIdx].quantity += 1
    return
  }

  form.items.push({
    itemId: product._id,
    variantId: variant?._id || undefined,
    itemName: product.title?.vi || product.title?.en || product.title || 'Product',
    variantName: variant?.title?.vi || variant?.title?.en || variant?.title || undefined,
    sku: variant?.sku || product.sku || '',
    thumbnail: formatImage(variant?.thumbnail || product.thumbnail) ?? undefined,
    uom: product.uom || '',
    importPrice,
    basePrice,
    quotedPrice: basePrice,
    quantity: 1,
    availableStock: variant?.availableStock ?? product.availableStock ?? 0,
    note: ''
  })
}

const onModalRemoveItem = (payload: { product: any, variant?: any }) => {
  const { product, variant } = payload
  const idx = form.items.findIndex(
    i => String(i.itemId) === String(product._id) && (!variant || String(i.variantId) === String(variant._id))
  )
  if (idx >= 0) {
    form.items.splice(idx, 1)
  }
}

const onModalUpdateQuantity = (payload: { product: any, variant?: any, quantity: number }) => {
  const { product, variant, quantity } = payload
  const idx = form.items.findIndex(
    i => String(i.itemId) === String(product._id) && (!variant || String(i.variantId) === String(variant._id))
  )
  if (idx >= 0) {
    if (quantity <= 0) {
      form.items.splice(idx, 1)
    } else {
      form.items[idx].quantity = quantity
    }
  } else if (quantity > 0) {
    addItemFromProduct(product, variant)
    const newIdx = form.items.length - 1
    form.items[newIdx].quantity = quantity
  }
}

const applyClonedData = (source: any) => {
  if (!source) return

  const rawCustomer = source.customerId
  form.customerId = (typeof rawCustomer === 'object' && rawCustomer?._id) ? rawCustomer._id : (rawCustomer || '')

  const rawWarehouse = source.warehouseId
  form.warehouseId = (typeof rawWarehouse === 'object' && rawWarehouse?._id) ? rawWarehouse._id : (rawWarehouse || null)

  if (source.shippingAddress) {
    form.shippingAddress = {
      fullName: source.shippingAddress.fullName || '',
      phone: source.shippingAddress.phone || '',
      street: source.shippingAddress.street || '',
      ward: source.shippingAddress.ward || '',
      district: source.shippingAddress.district || '',
      city: source.shippingAddress.city || '',
      country: source.shippingAddress.country || 'Vietnam'
    }
  }

  if (Array.isArray(source.items)) {
    form.items = source.items.map((i: any) => {
      const basePrice = Number(i.basePrice || i.price || i.salePrice || 0)
      const importPrice = Number(i.importPrice || i.costPrice || 0)
      const quotedPrice = Number(i.quotedPrice || i.price || i.salePrice || basePrice || 0)

      return {
        itemId: i.itemId?._id || i.itemId || i._id,
        variantId: i.variantId?._id || i.variantId || undefined,
        itemName: i.itemName || (typeof i.title === 'object' ? (i.title?.vi || i.title?.en) : i.title) || '',
        variantName: i.variantName || undefined,
        sku: i.sku || '',
        thumbnail: formatImage(i.thumbnail) ?? undefined,
        uom: i.uom || '',
        importPrice,
        basePrice,
        quotedPrice,
        quantity: Number(i.quantity || 1),
        availableStock: i.availableStock ?? i.stock ?? 0,
        note: i.note || ''
      }
    })
  }

  form.discountAmount = Number(source.discountAmount || 0)
  form.shippingFee = Number(source.shippingFee || 0)
  form.customerNote = source.customerNote || source.note || ''
  form.adminNote = source.adminNote || ''
  form.internalNote = source.internalNote || ''

  // toast.add({
  //   title: t('common.success'),
  //   description: t('quotations.clone_success'),
  //   color: 'info'
  // })
}

onMounted(async () => {
  await Promise.all([
    loadCustomers(),
    loadWarehouses()
  ])

  if (duplicateState.value) {
    applyClonedData(duplicateState.value)
    clearDuplicateData()
  }
})

const removeItem = (idx: number) => {
  form.items.splice(idx, 1)
}

const financialSummary = computed(() => {
  const itemsPrice = form.items.reduce((sum, item) => sum + (Number(item.quotedPrice) || 0) * (Number(item.quantity) || 1), 0)
  const estimatedCost = form.items.reduce((sum, item) => sum + (Number(item.importPrice) || 0) * (Number(item.quantity) || 1), 0)
  const safeDiscount = Math.max(0, Number(form.discountAmount) || 0)
  const safeShipping = Math.max(0, Number(form.shippingFee) || 0)
  const totalAmount = Math.max(0, itemsPrice + safeShipping - safeDiscount)
  const estimatedProfit = totalAmount - estimatedCost
  const marginPercent = totalAmount > 0 ? (estimatedProfit / totalAmount) * 100 : 0

  const hasBelowCost = form.items.some(
    (item: any) => Number(item.quotedPrice) < Number(item.importPrice) && Number(item.importPrice) > 0
  )

  return {
    itemsPrice,
    estimatedCost,
    totalAmount,
    estimatedProfit,
    marginPercent,
    hasBelowCost
  }
})

const submitting = ref(false)
const onSubmit = async (action: 'draft' | 'send_quote') => {
  if (submitting.value) return
  if (!form.customerId) {
    toast.add({ title: t('quotations.select_customer'), color: 'error' })
    return
  }
  if (!form.items.length) {
    toast.add({ title: t('quotations.empty'), color: 'error' })
    return
  }

  submitting.value = true
  try {
    const payload = {
      ...form,
      action
    }
    const res = await createQuotation(payload)
    if (res?._id) {
      navigateTo(localePath(`/commerce/quotations/${res._id}`))
    }
  } catch (error) {
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadCustomers()
  loadWarehouses()
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center w-full md:w-auto gap-2">
        <UButton :to="localePath('/commerce/quotations')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('quotations.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('quotations.create_desc') }}
            </div>
          </div>
        </div>
      </div>

      <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
        <UButton color="primary" variant="soft" icon="i-lucide-send" :label="$t('quotations.send_quote')"
          :loading="submitting" @click="onSubmit('send_quote')" />
        <UButton color="neutral" variant="soft" icon="i-lucide-copy" :label="$t('quotations.clone_from_existing')"
          @click="showCloneOrderModal = true" />
        <UButton color="neutral" variant="ghost" :label="$t('quotations.save_draft')" :loading="submitting"
          @click="onSubmit('draft')" />
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 space-y-6">
      <UAlert v-if="financialSummary.hasBelowCost" icon="i-lucide-triangle-alert" color="error" class="text-white"
        :title="$t('quotations.margin_warning')" />

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 space-y-6">
          <UCard :ui="{ body: 'space-y-4' }">
            <template #header>
              <h3 class="font-semibold text-base flex items-center gap-2">
                <UIcon name="i-lucide-user" class="size-5 text-primary" />
                {{ $t('quotations.customer') }} & {{ $t('quotations.warehouse') }}
              </h3>
            </template>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <UFormField :label="$t('quotations.customer')" required>
                <USelect v-model="form.customerId" :items="customerOptions"
                  :placeholder="$t('quotations.select_customer')" class="w-full" />
              </UFormField>

              <UFormField :label="$t('quotations.warehouse')">
                <USelect v-model="form.warehouseId" :items="warehouseOptions" class="w-full" />
              </UFormField>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <UFormField :label="$t('checkout.full_name')">
                <UInput v-model="form.shippingAddress.fullName" :placeholder="$t('checkout.full_name')"
                  class="w-full" />
              </UFormField>
              <UFormField :label="$t('quotations.phone')">
                <UInput v-model="form.shippingAddress.phone" :placeholder="$t('quotations.phone')" class="w-full" />
              </UFormField>
            </div>

            <UFormField :label="$t('quotations.shipping_address')">
              <UInput v-model="form.shippingAddress.street" :placeholder="$t('checkout.street')" class="w-full" />
            </UFormField>
          </UCard>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <div class="flex items-center justify-between">
                <h3 class="font-semibold text-base flex items-center gap-2">
                  <UIcon name="i-lucide-package" class="size-5 text-primary" />
                  {{ $t('quotations.items') }} ({{ form.items.length }})
                </h3>
                <UButton size="sm" icon="i-lucide-plus" color="primary" variant="soft"
                  :label="$t('quotations.select_products')" :ui="{ label: 'hidden md:block' }"
                  @click="openProductModal" />
              </div>
            </template>

            <div class="hidden sm:block overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead
                  class="text-xs uppercase bg-gray-50 dark:bg-gray-800 text-gray-500 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th class="px-3 py-2.5">{{ $t('quotations.items') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.estimated_cost') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.price_per_unit') }}</th>
                    <th class="px-2 py-2.5 text-center w-24">{{ $t('common.quantity') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.total') }}</th>
                    <th class="px-2 py-2.5 text-center w-12"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-800">
                  <tr v-if="!form.items.length">
                    <td colspan="6" class="py-8 text-center text-gray-500">
                      {{ $t('quotations.empty') }}
                    </td>
                  </tr>
                  <tr v-for="(item, idx) in form.items" :key="idx"
                    class="hover:bg-gray-50/50 dark:hover:bg-gray-800/50">
                    <td class="px-3 py-2.5">
                      <div class="font-medium text-gray-900 dark:text-white">{{ item.itemName }}</div>
                      <div class="text-xs text-gray-400 font-mono">SKU: {{ item.sku || 'N/A' }}</div>
                      <div v-if="form.warehouseId" class="text-xs text-info">
                        {{ $t('inventory.available') }}: {{ item.availableStock }}
                      </div>
                    </td>

                    <td class="px-2 py-2.5 text-right text-xs text-gray-500">
                      {{ formatCurrency(item.importPrice || 0) }}
                    </td>

                    <td class="px-2 py-2.5 text-right">
                      <UInput v-model.number="item.quotedPrice" type="number" size="xs"
                        class="w-28 text-right font-medium ml-auto"
                        :color="item.quotedPrice < item.importPrice ? 'error' : undefined" />
                    </td>

                    <td class="px-2 py-2.5 text-center">
                      <UInput v-model.number="item.quantity" type="number" size="xs" min="1"
                        class="w-16 mx-auto text-center" />
                    </td>

                    <td class="px-2 py-2.5 text-right font-semibold text-gray-900 dark:text-white">
                      {{ formatCurrency((item.quotedPrice || 0) * (item.quantity || 1)) }}
                    </td>

                    <td class="px-2 py-2.5 text-center">
                      <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                        @click="removeItem(idx)" />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="sm:hidden divide-y divide-gray-100 dark:divide-gray-800">
              <div v-if="!form.items.length" class="p-6 text-center text-gray-500 text-sm">
                {{ $t('quotations.empty') }}
              </div>
              <div v-for="(item, idx) in form.items" :key="idx" class="p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex flex-col min-w-0">
                    <span class="text-sm font-bold text-gray-900 dark:text-white truncate">{{ item.itemName }}</span>
                    <span class="text-[10px] text-gray-400 font-mono">SKU: {{ item.sku || 'N/A' }}</span>
                  </div>
                  <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" @click="removeItem(idx)" />
                </div>

                <div class="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('quotations.price_per_unit')
                      }}</span>
                    <UInput v-model.number="item.quotedPrice" type="number" size="sm" class="w-full text-right"
                      :color="item.quotedPrice < item.importPrice ? 'error' : undefined" />
                  </div>
                  <div>
                    <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('common.quantity') }}</span>
                    <UInput v-model.number="item.quantity" type="number" size="sm" min="1" class="w-full text-center" />
                  </div>
                </div>

                <div
                  class="flex justify-between items-center pt-2 border-t border-gray-100 dark:border-gray-800 text-xs">
                  <span class="text-gray-400">{{ $t('quotations.estimated_cost') }}: {{ formatCurrency(item.importPrice
                    || 0)
                    }}</span>
                  <span class="font-bold text-sky-600 text-sm">
                    {{ formatCurrency((item.quotedPrice || 0) * (item.quantity || 1)) }}
                  </span>
                </div>
              </div>
            </div>
          </UCard>

          <UCard :ui="{ body: 'space-y-3' }">
            <template #header>
              <h3 class="font-semibold text-sm">{{ $t('quotations.notes') }}</h3>
            </template>

            <UFormField :label="$t('quotations.admin_notes')">
              <UTextarea v-model="form.adminNote" :rows="2" class="w-full" />
            </UFormField>

            <UFormField :label="$t('quotations.internal_notes')">
              <UTextarea v-model="form.internalNote" :rows="2" class="w-full" />
            </UFormField>
          </UCard>
        </div>

        <div class="space-y-6">
          <UCard :ui="{ body: 'space-y-4' }">
            <template #header>
              <h3 class="font-semibold text-base flex items-center gap-2">
                <UIcon name="i-lucide-calculator" class="size-5 text-primary" />
                {{ $t('quotations.total_amount') }}
              </h3>
            </template>

            <div class="space-y-3 text-sm">
              <div class="flex justify-between text-gray-600 dark:text-gray-400">
                <span>{{ $t('quotations.subtotal') }}:</span>
                <span class="font-medium text-gray-900 dark:text-white">{{ formatCurrency(financialSummary.itemsPrice)
                  }}</span>
              </div>

              <div class="flex items-center justify-between gap-2">
                <span class="text-gray-600 dark:text-gray-400">{{ $t('quotations.discount') }}:</span>
                <UInput v-model.number="form.discountAmount" type="number" size="xs" min="0" class="w-32 text-right" />
              </div>

              <div class="flex items-center justify-between gap-2">
                <span class="text-gray-600 dark:text-gray-400">{{ $t('quotations.shipping_fee') }}:</span>
                <UInput v-model.number="form.shippingFee" type="number" size="xs" min="0" class="w-32 text-right" />
              </div>

              <div class="border-t border-gray-200 dark:border-gray-800 pt-3 flex justify-between items-center">
                <span class="font-semibold text-base">{{ $t('quotations.total_amount') }}:</span>
                <span class="font-bold text-lg text-primary">{{ formatCurrency(financialSummary.totalAmount) }}</span>
              </div>
            </div>

            <div class="border-t border-dashed border-gray-200 dark:border-gray-800 pt-4 space-y-2.5">
              <div class="flex justify-between text-xs text-gray-500">
                <span>{{ $t('quotations.estimated_cost') }}:</span>
                <span>{{ formatCurrency(financialSummary.estimatedCost) }}</span>
              </div>

              <div class="flex justify-between text-sm font-semibold"
                :class="financialSummary.estimatedProfit >= 0 ? 'text-success' : 'text-error'">
                <span>{{ $t('quotations.estimated_profit') }}:</span>
                <span>{{ formatCurrency(financialSummary.estimatedProfit) }}</span>
              </div>

              <div class="flex justify-between text-xs text-gray-400">
                <span>{{ $t('quotations.profit_rate') }}:</span>
                <span>{{ financialSummary.marginPercent.toFixed(1) }}%</span>
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </div>

    <div
      class="md:hidden fixed bottom-0 left-0 right-0 p-3 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 z-30">
      <div class="flex flex-col">
        <span class="text-[10px] text-gray-400 uppercase tracking-tight">{{ $t('quotations.total_amount') }}</span>
        <span class="text-sm font-bold text-sky-600">{{ formatCurrency(financialSummary.totalAmount) }}</span>
      </div>
      <div class="flex items-center gap-2">
        <UButton color="neutral" variant="ghost" size="sm" :label="$t('quotations.save_draft')" :loading="submitting"
          @click="onSubmit('draft')" />
        <UButton color="primary" variant="soft" size="sm" icon="i-lucide-send" :label="$t('quotations.send_quote')"
          :loading="submitting" @click="onSubmit('send_quote')" />
      </div>
    </div>

    <LazyCommerceQuotationsProductSelectorModal v-model:open="isProductModalOpen" :warehouse-id="form.warehouseId"
      :items="form.items" @add-item="({ product, variant }) => addItemFromProduct(product, variant)"
      @remove-item="onModalRemoveItem" @update-quantity="onModalUpdateQuantity" />

    <LazyCommerceOrdersCloneOrderModal v-model:open="showCloneOrderModal" @select="applyClonedData" />
  </div>
</template>
