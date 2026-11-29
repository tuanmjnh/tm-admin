<script setup lang="ts">
import type { PaymentMethod, PaymentType } from '~~/shared/utils/constants'

const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { fetchCustomers, customers } = useAdminCustomer()
const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()
const { createOrder, loading } = useAdminOrder()
const { getUomLabel } = useAdminItem()
const { formatCurrency, getCurrencyCode, getCurrencySymbol } = useCurrency()
const { t } = useI18n()
const toast = useToast()
const { paymentMethodOptions, paymentTypeOptions } = useTransaction()

const formRef = ref()
const showProductSelector = ref(false)
const showConfirmModal = ref(false)
const showRemoveModal = ref(false)
const showCloneModal = ref(false)
const itemToRemove = ref<any>(null)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const productSelectorRef = ref()
const completeModalRef = ref()

const { duplicateState, clearDuplicateData } = useDuplicateData()

const form = reactive({
  customerId: '',
  warehouseId: '',
  userId: undefined as string | undefined,
  shippingAddress: {
    fullName: '',
    phone: '',
    street: '',
    city: '',
    country: 'Vietnam'
  },
  items: [] as any[],
  itemsPrice: 0,
  shippingFee: 0,
  discountAmount: 0,
  totalAmount: 0,
  paymentMethod: 'cash' as PaymentMethod,
  paymentType: 'debt' as PaymentType,
  paidAmount: 0,
  paymentStatus: 'unpaid',
  note: ''
})

const applyClonedOrder = (source: any) => {
  if (!source) return

  const rawCustomer = source.customerId
  form.customerId = (typeof rawCustomer === 'object' && rawCustomer?._id) ? rawCustomer._id : (rawCustomer || '')
  form.userId = (typeof rawCustomer === 'object' && rawCustomer?.userId) ? (rawCustomer.userId?._id || rawCustomer.userId) : source.userId

  const rawWarehouse = source.warehouseId
  form.warehouseId = (typeof rawWarehouse === 'object' && rawWarehouse?._id) ? rawWarehouse._id : (rawWarehouse || '')

  if (source.shippingAddress) {
    form.shippingAddress = {
      fullName: source.shippingAddress.fullName || '',
      phone: source.shippingAddress.phone || '',
      street: source.shippingAddress.street || '',
      city: source.shippingAddress.city || '',
      country: source.shippingAddress.country || 'Vietnam'
    }
  }

  if (Array.isArray(source.items)) {
    form.items = source.items.map((i: any) => ({
      _id: i._id ? `${i.itemId || i._id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}` : undefined,
      itemId: i.itemId?._id || i.itemId || i._id,
      variantId: i.variantId?._id || i.variantId || undefined,
      itemName: i.itemName || i.title || '',
      sku: i.sku || '',
      thumbnail: i.thumbnail,
      price: Number(i.price || i.salePrice || i.basePrice || i.quotedPrice || 0),
      quantity: Number(i.quantity || 1),
      uom: i.uom || '',
      attributes: i.attributes || [],
      stock: i.stock || 0
    }))
  }

  form.discountAmount = Number(source.discountAmount || 0)
  form.shippingFee = Number(source.shippingFee || 0)
  form.note = source.note ? `${source.note} (Copy)` : ''
  if (source.paymentMethod) form.paymentMethod = source.paymentMethod
  if (source.paymentType) form.paymentType = source.paymentType

  toast.add({
    title: t('common.success'),
    description: t('orders.clone_success'),
    color: 'info'
  })
}

onMounted(async () => {
  fetchCustomers({ limit: 100 })
  fetchWarehouses({ limit: 100, sort: 'title' })

  if (duplicateState.value) {
    applyClonedOrder(duplicateState.value)
    clearDuplicateData()
  }
})

const customerValue = computed({
  get: () => form.customerId ? { customerId: form.customerId, userId: form.userId } : null,
  set: (val: any) => {
    form.customerId = val?.customerId || ''
    form.userId = val?.userId

    if (val?.customerId) {
      const customer = val.raw || val
      const user = customer.userId || customer
      form.shippingAddress.fullName = user.profile?.fullName || user.fullName || user.profile?.fullName || user.username
      form.shippingAddress.phone = user.profile?.phone || user.phone || ''

      const addresses = customer.addresses || user.profile?.addresses || []
      if (addresses.length > 0) {
        const addr = addresses[0]
        form.shippingAddress.street = addr.street || ''
        form.shippingAddress.city = addr.city || ''
        form.shippingAddress.country = addr.country || 'Vietnam'
      }
    }
  }
})

const warehouseOptions = computed(() => warehouses.value.map(w => ({
  id: w._id,
  label: w.title
})))

// Stock Check Logic
const checkStock = (item: any, variant?: any, quantity = 1) => {
  const stock = variant ? (variant.stock || 0) : (item.stock || 0)
  const reserved = variant ? (variant.reserved || 0) : (item.reserved || 0)
  const available = stock - reserved

  const existing = form.items.find(i =>
    i.itemId === (item._id || item.itemId) && i.variantId === (variant?._id || variant?.variantId)
  )
  const inForm = existing ? existing.quantity : 0

  return available >= (inForm + quantity)
}

// Product Selection Logic
const handleSelectProducts = (selectedItems: any[]) => {
  showProductSelector.value = false
  selectedItems.forEach(item => {
    addItemToForm(item)
  })
}

const addItemToForm = (item: any) => {
  const itemId = item.itemId || item._id
  const variantId = item.variantId

  if (!checkStock(item, undefined, 1)) {
    toast.add({
      title: t('inventory.out_of_stock'),
      description: item.itemName || getLocalizedValue(item.title),
      color: 'error'
    })
    return
  }

  const existing = form.items.find(i => i.itemId === itemId && i.variantId === variantId)
  if (existing) {
    existing.quantity++
    return
  }

  const cartId = item._id || (variantId ? `${itemId}-${variantId}` : `${itemId}-base`)
  form.items.push({
    _id: cartId,
    itemId,
    variantId,
    itemName: item.itemName || getLocalizedValue(item.title),
    sku: item.sku,
    price: item.price || 0,
    quantity: 1,
    thumbnail: item.thumbnail,
    attributes: item.attributes,
    uom: item.uom,
    stock: item.stock
  })
}

const removeItem = (item: any) => {
  itemToRemove.value = item
  showRemoveModal.value = true
}

const confirmRemoveItem = () => {
  if (itemToRemove.value) {
    const index = form.items.indexOf(itemToRemove.value)
    if (index !== -1) form.items.splice(index, 1)
  }
  showRemoveModal.value = false
}

// Calculations
const itemsPrice = computed(() => {
  return form.items.reduce((sum, item) => sum + (item.price * item.quantity), 0)
})

const totalAmount = computed(() => {
  return itemsPrice.value + (Number(form.shippingFee) || 0) - (Number(form.discountAmount) || 0)
})

watch([itemsPrice, () => form.shippingFee, () => form.discountAmount], () => {
  form.itemsPrice = itemsPrice.value
  form.totalAmount = totalAmount.value
  if (form.paymentType === 'now') {
    form.paidAmount = totalAmount.value
  }
})

watch(() => form.paymentType, (val: any) => {
  if (val === 'now') {
    form.paidAmount = totalAmount.value
    if (!form.paymentMethod) form.paymentMethod = 'cash'
  } else if (val === 'partial') {
    if (form.paidAmount >= totalAmount.value || form.paidAmount <= 0) {
      form.paidAmount = Math.floor(totalAmount.value / 2)
    }
    if (!form.paymentMethod) form.paymentMethod = 'cash'
  } else {
    form.paidAmount = 0
  }
})

const columns = [
  { key: 'itemName', label: t('products.items'), class: 'flex-1 min-w-[200px]' },
  { key: 'stock', label: t('inventory.on_hand'), class: 'w-24 text-center justify-center flex' },
  { key: 'quantity', label: t('common.quantity'), class: 'w-24 text-center justify-center flex' },
  { key: 'price', label: t('products.unit_price'), class: 'w-32 text-right justify-end flex' },
  { key: 'total', label: t('common.total'), class: 'w-40 text-right justify-end flex font-bold text-primary' }
  // { key: 'actions', label: '', class: 'w-12 text-right' }
]

const onSave = async () => {
  if (!form.customerId) {
    toast.add({ title: t('error.required'), description: t('common.customer'), color: 'error' })
    return
  }
  if (!form.warehouseId) {
    toast.add({ title: t('error.required'), description: t('warehouses.title'), color: 'error' })
    return
  }
  if (form.items.length === 0) {
    toast.add({ title: t('error.one_item_required'), color: 'error' })
    return
  }
  showConfirmModal.value = true
}

const handleCreateOrder = async () => {
  if (completeModalRef.value?.handleConfirm) {
    completeModalRef.value.handleConfirm()
    return
  }
}

const onConfirmComplete = async (payload: any) => {
  const res = await createOrder({
    ...form,
    ...payload,
    channel: 'admin'
  })
  if (res) {
    showConfirmModal.value = false
    navigateTo(localePath('/commerce/orders'))
  }
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center w-full md:w-auto gap-2">
        <UButton :to="localePath('/commerce/orders')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('orders.create') }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
        <UButton color="neutral" variant="soft" icon="i-lucide-copy"
          :label="$t('orders.clone_from_existing')" @click="showCloneModal = true" />
        <UButton type="submit" color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
          :label="$t('common.create')" @click="onSave" />
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-y-auto p-4 sm:p-6 pb-24">
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <!-- Left Column: Info & Items -->
        <div class="lg:col-span-3 space-y-6">
          <!-- Main Customer & Warehouse Info -->
          <UCard :ui="{ body: 'p-4 sm:p-6' }">
            <template #header>
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <UIcon name="i-lucide-info" class="w-4 h-4 text-primary" />
                </div>
                <h2 class="font-bold text-sm uppercase tracking-widest">{{ $t('common.general_info') }}</h2>
              </div>
            </template>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <UFormField :label="$t('warehouses.title')" required class="w-full">
                <USelectMenu v-model="form.warehouseId" :items="warehouseOptions" value-key="id" label-key="label"
                  icon="i-lucide-warehouse" :placeholder="$t('warehouses.select')" class="w-full"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>
              <UFormField :label="$t('common.customer')" required class="w-full">
                <LazyCommerceCustomersInput v-model="customerValue" />
              </UFormField>
            </div>
          </UCard>

          <!-- Shipping Address -->
          <UCard :ui="{ body: 'p-4 sm:p-6' }">
            <template #header>
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg bg-sky-500/10 flex items-center justify-center">
                  <UIcon name="i-lucide-map-pin" class="w-4 h-4 text-sky-500" />
                </div>
                <h2 class="font-bold text-sm uppercase tracking-widest">{{ $t('checkout.shipping_address') }}</h2>
              </div>
            </template>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <UFormField :label="$t('checkout.full_name')" required
                :hint="`${form.shippingAddress.fullName?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="form.shippingAddress.fullName" icon="i-lucide-user" class="w-full" v-format-text:first
                  :maxlength="100" />
              </UFormField>
              <UFormField :label="$t('checkout.phone')" required :hint="`${form.shippingAddress.phone?.length || 0}/20`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="form.shippingAddress.phone" icon="i-lucide-phone" class="w-full" v-format-text
                  :maxlength="20" />
              </UFormField>
              <UFormField :label="$t('checkout.city')" :hint="`${form.shippingAddress.city?.length || 0}/100`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="form.shippingAddress.city" icon="i-lucide-building-2" class="w-full"
                  v-format-text:first :maxlength="100" />
              </UFormField>
              <UFormField :label="$t('checkout.country')" :hint="`${form.shippingAddress.country?.length || 0}/100`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="form.shippingAddress.country" icon="i-lucide-globe" class="w-full" v-format-text:first
                  :maxlength="100" />
              </UFormField>
              <UFormField :label="$t('checkout.street')" class="md:col-span-2"
                :hint="`${form.shippingAddress.street?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="form.shippingAddress.street" icon="i-lucide-navigation" class="w-full"
                  v-format-text:first :maxlength="255" />
              </UFormField>
            </div>
          </UCard>

          <!-- Items Card -->
          <UCard :ui="{ body: 'p-0' }">
            <template #header>
              <div class="flex justify-between items-center">
                <div class="flex items-center gap-2">
                  <div class="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center">
                    <UIcon name="i-lucide-shopping-bag" class="w-4 h-4 text-orange-500" />
                  </div>
                  <h2 class="font-bold text-sm uppercase tracking-widest">{{ $t('products.items') }}</h2>
                </div>
                <UButton icon="i-lucide-plus" size="sm" color="primary" variant="subtle" :disabled="!form.warehouseId"
                  @click="showProductSelector = true">
                  {{ $t('products.add') }}
                </UButton>
              </div>
            </template>

            <div class="min-h-0 max-h-[700px] flex flex-col">
              <LazyGridList :items="form.items" :columns="columns" hide-header-mobile
                :ui-scroll-area="{ root: 'flex-1 min-h-0' }">
                <template #itemName="{ item }">
                  <div class="flex items-center gap-3 py-1">
                    <UAvatar :src="typeof item.thumbnail === 'string' ? item.thumbnail : item.thumbnail?.url" size="sm"
                      class="ring-1 ring-gray-100 dark:ring-gray-800" @click.stop="openPreviewModal(item.thumbnail)" />
                    <div class="flex flex-col min-w-0">
                      <span class="text-sm font-bold truncate text-gray-900 dark:text-gray-100">
                        {{ item.itemName }}
                      </span>
                      <span class="text-[10px] font-mono text-gray-500 tracking-wider uppercase">
                        {{ item.sku }}
                      </span>
                    </div>
                  </div>
                </template>

                <template #stock="{ item }">
                  <div class="flex flex-col items-center">
                    <UBadge :color="(item.stock || 0) > 0 ? 'success' : 'error'" variant="soft" size="xs"
                      class="font-mono">
                      {{ item.stock || 0 }}
                    </UBadge>
                    <span class="text-[9px] text-gray-400 mt-0.5 uppercase font-bold">{{
                      getUomLabel(item.uom) }}
                    </span>
                  </div>
                </template>

                <template #quantity="{ item }">
                  <UInputNumber v-model="item.quantity" :min="1" size="sm" class="w-24 mx-auto" @update:model-value="(val) => {
                    if (!checkStock(item, null, 0)) {
                      item.quantity = item.stock || 0;
                      toast.add({ title: t('inventory.low_stock'), color: 'error' });
                    }
                  }" />
                </template>

                <template #price="{ item }">
                  <UInputNumber v-model="item.price" :min="0" size="sm" class="w-32 ml-auto text-right" />
                </template>

                <template #total="{ item }">
                  <span class="font-bold text-sm text-primary">
                    {{ formatCurrency(item.price * item.quantity) }}
                  </span>
                </template>

                <template #actions="{ item }">
                  <UButton icon="i-lucide-trash" color="error" variant="ghost" size="xs" square
                    @click="removeItem(item)" />
                </template>

                <!-- Mobile UI Optimized -->
                <template #mobile-content="{ item }">
                  <div class="flex flex-col gap-4">
                    <!-- Header Row -->
                    <div class="flex gap-3">
                      <UAvatar :src="typeof item.thumbnail === 'string' ? item.thumbnail : item.thumbnail?.url"
                        size="lg" rounded="xl" />
                      <div class="flex-1 min-w-0">
                        <div class="flex justify-between items-start gap-2">
                          <div class="flex flex-col min-w-0">
                            <span class="text-sm font-bold truncate text-gray-900 dark:text-white">
                              {{ item.itemName }}
                            </span>
                            <span class="text-[10px] text-gray-500 font-mono tracking-tight uppercase">
                              {{ item.sku }}
                            </span>
                          </div>
                          <UButton icon="i-lucide-trash" color="error" variant="soft" size="xs" square
                            @click="removeItem(item)" />
                        </div>
                        <div class="flex items-center gap-2 mt-2">
                          <UBadge :color="(item.stock || 0) > 0 ? 'success' : 'error'" variant="subtle" size="xs">
                            <template #leading>
                              <UIcon name="i-lucide-box" class="w-3 h-3" />
                            </template>
                            {{ item.stock || 0 }} {{ getUomLabel(item.uom) }}
                          </UBadge>
                        </div>
                      </div>
                    </div>

                    <!-- Controls Grid -->
                    <div class="grid grid-cols-2 gap-4 pt-3 border-t border-gray-100 dark:border-gray-800">
                      <div class="flex flex-col gap-1.5">
                        <span class="text-[10px] text-gray-400 font-black uppercase tracking-widest">
                          {{ $t('common.quantity') }}
                        </span>
                        <UInputNumber v-model="item.quantity" :min="1" size="sm" class="w-full" @update:model-value="(val) => {
                          if (!checkStock(item, null, 0)) {
                            item.quantity = item.stock || 0;
                            toast.add({ title: t('inventory.low_stock'), color: 'error' });
                          }
                        }" />
                      </div>
                      <div class="flex flex-col gap-1.5">
                        <span class="text-[10px] text-gray-400 font-black uppercase tracking-widest text-right">
                          {{ $t('common.price') }}
                        </span>
                        <UInputNumber v-model="item.price" :min="0" size="sm" class="w-full text-right" />
                      </div>
                    </div>

                    <!-- Total Summary Bar -->
                    <div
                      class="flex justify-between items-center bg-primary-50 dark:bg-primary-900/10 p-2.5 rounded-xl">
                      <span class="text-[10px] font-black text-primary uppercase tracking-[0.2em]">
                        {{ $t('common.total') }}
                      </span>
                      <span class="text-base font-black text-primary">{{
                        formatCurrency(item.price * item.quantity) }}
                      </span>
                    </div>
                  </div>
                </template>

                <template #empty>
                  <div
                    class="p-16 text-center flex flex-col items-center gap-4 bg-gray-50/30 dark:bg-gray-900/20 m-4 rounded-3xl border-2 border-dashed border-gray-100 dark:border-gray-800">
                    <UIcon name="i-lucide-shopping-cart" class="w-16 h-16 text-gray-200" />
                    <div class="space-y-1">
                      <p class="text-gray-500 font-bold">{{ $t('common.no_data') }}</p>
                      <p class="text-xs text-gray-400">{{ $t('cart.add_products_to_start') }}</p>
                    </div>
                    <UButton variant="soft" size="sm" color="primary" :disabled="!form.warehouseId"
                      @click="showProductSelector = true">
                      {{ $t('products.add') }}
                    </UButton>
                  </div>
                </template>
              </LazyGridList>
            </div>
          </UCard>
        </div>

        <!-- Right Column: Summary & Notes -->
        <div class="lg:col-span-1">
          <div class="sticky top-0 space-y-6 pb-24 lg:pb-0">
            <!-- Summary Card -->
            <UCard>
              <template #header>
                <div class="flex items-center gap-2">
                  <div class="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <UIcon name="i-lucide-calculator" class="w-4 h-4 text-primary" />
                  </div>
                  <h2 class="font-bold text-sm uppercase tracking-widest">
                    {{ $t('checkout.order_summary') }}
                  </h2>
                </div>
              </template>
              <div class="space-y-4">
                <div class="flex justify-between items-center px-1">
                  <span class="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    {{ $t('checkout.subtotal') }}
                  </span>
                  <span class="text-sm font-bold text-gray-700 dark:text-gray-200">
                    {{ formatCurrency(itemsPrice) }}
                  </span>
                </div>

                <div class="space-y-3 pt-2">
                  <UFormField :label="$t('cart.shipping_fee')">
                    <UInputNumber v-model="form.shippingFee" :min="0" size="sm" class="w-full" icon="i-lucide-truck" />
                  </UFormField>
                  <UFormField :label="$t('cart.discount_amount')">
                    <UInputNumber v-model="form.discountAmount" :min="0" size="sm" class="w-full" icon="i-lucide-tag" />
                  </UFormField>
                </div>

                <div class="pt-4 mt-4 border-t border-dashed border-gray-100 dark:border-gray-800">
                  <div class="flex justify-between items-end">
                    <div class="flex flex-col">
                      <span class="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-1">
                        {{ $t('common.total') }}
                      </span>
                      <span
                        class="text-[10px] text-primary font-bold px-1.5 py-0.5 bg-primary/5 rounded border border-primary/10 w-fit">
                        {{ getCurrencyCode() }}
                      </span>
                    </div>
                    <span class="text-xl font-black text-primary tracking-tighter">
                      {{ formatCurrency(totalAmount) }}
                    </span>
                  </div>
                </div>
              </div>
            </UCard>
          </div>
        </div>
      </div>

      <!-- Product Selector -->
      <LazyCommerceOrdersItemSelector v-if="showProductSelector" v-model:open="showProductSelector"
        v-model:warehouse-id="form.warehouseId" @confirm="handleSelectProducts" />

      <LazyBaseResponsiveModal v-model="showConfirmModal" :title="$t('common.confirm')"
        :description="$t('inventory.create_confirm')" color="primary" icon="i-lucide-shopping-cart"
        :cancel-label="$t('common.cancel')" :confirm-label="$t('common.confirm')" :loading="loading.action"
        @confirm="handleCreateOrder">
        <template #body>
          <LazyCommerceOrdersCreateConfirmation ref="completeModalRef" :total-amount="totalAmount"
            :description="$t('orders.confirm_create_description')" :initial-payment="{
              type: form.paymentType,
              amount: form.paidAmount,
              method: form.paymentMethod,
              note: form.note
            }" show-note @confirm="onConfirmComplete" />
        </template>

        <template #footer>
          <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showConfirmModal = false" />
          <UButton color="primary" variant="soft" :label="$t('common.confirm')" :loading="loading.action"
            @click="handleCreateOrder" />
        </template>
      </LazyBaseResponsiveModal>

      <LazyBaseConfirmModal v-model="showRemoveModal" :title="$t('confirm.delete_title')"
        :description="$t('confirm.delete_desc_name', [itemToRemove?.itemName])" color="error"
        :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.trash_title')" @confirm="confirmRemoveItem" />

      <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

      <LazyCommerceOrdersCloneOrderModal v-model:open="showCloneModal" @select="applyClonedOrder" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton type="submit" color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
        :label="$t('common.create')" class="flex-1 justify-center" @click="onSave" />
    </div>
  </div>
</template>
