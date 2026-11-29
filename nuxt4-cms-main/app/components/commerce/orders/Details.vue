<script setup lang="ts">
const props = defineProps<{
  id?: string
  order?: any
  isSlideover?: boolean
}>()

const emit = defineEmits(['close', 'updated'])

const { order: adminOrder, fetchOrderDetail: fetchAdminDetail, confirmOrder, shipOrder, cancelOrder, completeOrder, loading: adminLoading } = useAdminOrder()
const { getOrderDetail: fetchCustomerDetail, cancelOrder: cancelCustomerOrder, loading: customerLoading } = useCustomerOrder()
const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()
const { getStatus } = useAppStatus()
const { createTransaction, loading: transactionLoading, getPaymentMethodLabel } = useTransaction()
const { formatDate } = useDateTime()
const { formatCurrency, getCurrencyCode } = useCurrency()
const { t } = useI18n()
const route = useRoute()
const { currentRights } = usePermission('/commerce/orders')

const isCustomerPortal = computed(() => route.path.includes('/customer/'))
const localePath = useLocalePath()
const { setDuplicateData } = useDuplicateData()

const handleCloneOrder = () => {
  if (!data.value) return
  setDuplicateData(data.value)
  navigateTo(localePath('/commerce/orders/create'))
}
const loading = computed(() => {
  if (isCustomerPortal.value) {
    return {
      item: customerLoading.value,
      action: customerLoading.value // Or create a separate action loading if needed
    }
  }
  return adminLoading.value
})
const orderDetail = ref<any>(null)

const data = computed(() => props.order || orderDetail.value)

// Confirmation Modal State
const actionType = ref<'confirm' | 'cancel' | 'ship' | 'complete'>('confirm')
const showConfirmModal = ref(false)
const showShipModal = ref(false)
const completeModalRef = ref()
const showTransactionsModal = ref(false)

const showTransactionModal = ref(false)
const transactionData = ref<any>(null)
const transactionFormRef = ref()

const previewModal = ref({
  visible: false,
  image: null
})

const openPreviewModal = (image: any) => {
  if (!image) return
  previewModal.value.image = image
  previewModal.value.visible = true
}

const confirmConfig = computed(() => {
  const type = actionType.value
  const item = data.value

  const configMap: Record<string, { color: string, icon: string }> = {
    confirm: { color: 'primary', icon: 'i-lucide-check-circle' },
    ship: { color: 'primary', icon: 'i-lucide-truck' },
    complete: { color: 'success', icon: 'i-lucide-check-circle' },
    cancel: { color: 'error', icon: 'i-lucide-x-circle' }
  }

  const { color, icon } = configMap[type] || { color: 'neutral', icon: 'i-lucide-info' }

  return {
    title: t(`confirm.${type}_title`),
    description: t(`confirm.${type}_desc_name`, [item?.code || '']),
    confirmLabel: t(`confirm.${type}_action`),
    color: color as any,
    icon
  }
})

const init = async () => {
  if (props.id) {
    if (isCustomerPortal.value) {
      orderDetail.value = await fetchCustomerDetail(props.id)
    } else {
      orderDetail.value = await fetchAdminDetail(props.id)
    }
  }
}
onMounted(() => {
  init()
  if (!isCustomerPortal.value) {
    fetchWarehouses({ limit: 100 })
  }
})

watch(() => props.id, (newId) => {
  if (newId) init()
})

const showInvoiceModal = ref(false)
const showNoteModal = ref(false)

const triggerAction = (type: typeof actionType.value) => {
  if (type === 'ship') {
    showShipModal.value = true
    return
  }
  actionType.value = type
  showConfirmModal.value = true
}

const onShipSuccess = async () => {
  showShipModal.value = false
  emit('updated')
  await init()
}

const executeAction = async () => {
  if (!data.value) return

  let success = false
  if (isCustomerPortal.value) {
    if (actionType.value === 'cancel') {
      await cancelCustomerOrder(data.value._id)
      success = true
    }
  } else {
    if (actionType.value === 'confirm') {
      await confirmOrder(data.value._id)
      success = true
    } else if (actionType.value === 'cancel') {
      await cancelOrder(data.value._id)
      success = true
    } else if (actionType.value === 'ship') {
      await shipOrder(data.value._id)
      success = true
    } else if (actionType.value === 'complete') {
      const payload = completeModalRef.value?.handleConfirm ? undefined : {}
      if (completeModalRef.value?.handleConfirm) {
        completeModalRef.value.handleConfirm()
        return // completeModal will call back
      }
      await completeOrder(data.value._id, payload)
      success = true
    }
  }

  if (success) {
    showConfirmModal.value = false
    emit('updated')
    await init()
  }
}

const onConfirmComplete = async (payload: any) => {
  if (!data.value) return
  // Normal flow via completeOrder which updates order status
  await completeOrder(data.value._id, payload)
  showConfirmModal.value = false
  emit('updated')
  await init()
}

const getUser = (userOrId: string | Models.User | undefined | null) => {
  return (typeof userOrId === 'object') ? userOrId : undefined
}

const handleSettlement = () => {
  if (!data.value) return
  const customer = data.value.customerId
  const customerId = typeof customer === 'object' ? customer?._id : customer
  const customerName = (typeof customer === 'object' && typeof customer.userId === 'object')
    ? customer.userId?.profile?.fullName
    : data.value.shippingAddress?.fullName || 'Customer'

  transactionData.value = {
    amount: Math.max(0, (data.value.totalAmount || 0) - (data.value.paidAmount || 0)),
    type: 'in',
    category: 'sale',
    referenceId: data.value._id,
    referenceCode: data.value.code,
    referenceModel: 'Order',
    partnerId: customerId,
    partnerType: 'Customer',
    partnerName: customerName || 'Customer',
    note: `${t('orders.title')}: ${data.value.code || data.value._id}`
  }
  showTransactionModal.value = true
}

const handleTransactionSubmit = async (formData: any) => {
  const res = await createTransaction(formData)
  if (res) {
    showTransactionModal.value = false
    emit('updated')
    await init()
  }
}

const handleConfirm = () => triggerAction('confirm')
const handleCancel = () => triggerAction('cancel')
const handleShip = () => triggerAction('ship')
const handleComplete = () => triggerAction('complete')
</script>

<template>
  <div :class="['h-full', $attrs.class]">
    <div v-if="loading.item && !data" class="p-6 space-y-4">
      <USkeleton class="h-8 w-1/3" />
      <USkeleton class="h-32 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <div v-else-if="data" class="flex flex-col h-full">
      <!-- Header Info (If not in slideover, we might want a different header) -->
      <div class="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 p-3 mb-1">
        <div class="flex items-center gap-3">
          <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" @click="emit('close')" />
          <div class="flex flex-col">
            <div class="flex items-center gap-2">
              <h3 class="text-lg font-bold font-mono tracking-tight">
                {{ data.code || data._id.slice(-8).toUpperCase() }}
              </h3>
              <LazySharedStatus type="order_status" :value="data.orderStatus" variant="soft" size="sm" />
            </div>
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ $t('orders.order_details') }}</span>
          </div>
        </div>
      </div>

      <div
        class="flex-1 flex flex-col min-h-0 space-y-4 sm:space-y-6 overflow-y-auto overflow-x-hidden scroll-smooth px-3 mb-1">
        <!-- Summary Section (Compact) -->
        <div class="grid grid-cols-12 gap-3">
          <!-- Customer & Payment (Combined or side by side) -->
          <div class="col-span-5 space-y-3">
            <!-- Customer Card -->
            <div class="bg-gray-50/50 dark:bg-gray-800/30 rounded-xl p-3 border border-gray-100 dark:border-gray-800">
              <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <UIcon name="i-lucide-user" class="w-3 h-3" /> {{ $t('common.customer') }}
              </div>
              <div class="flex items-center gap-2">
                <UAvatar :src="getImage(getUser(data.customerId?.userId)?.profile?.avatar)"
                  :alt="getUser(data.customerId?.userId)?.profile?.fullName || data.shippingAddress?.fullName || 'Guest'"
                  size="sm" />
                <div class="flex flex-col min-w-0">
                  <span class="text-xs font-bold truncate">
                    {{ getUser(data.customerId?.userId)?.profile?.fullName || data.shippingAddress?.fullName || 'Guest'
                    }}
                  </span>
                  <span class="text-[10px] text-gray-500 truncate">
                    {{ data.customerId?.userId?.email || data.shippingAddress?.email || data.shippingAddress?.phone ||
                      '-' }}
                  </span>
                </div>
              </div>
              <div class="mt-2 flex flex-wrap gap-2">
                <LazySharedStatus type="payment_method" :value="data.paymentMethod || 'cod'" variant="soft" size="xs" />
                <LazySharedStatus type="payment_status" :value="data.paymentStatus" variant="subtle" size="xs" />
              </div>

              <!-- Operator info if different -->
              <div v-if="data.userId && data.userId._id !== data.customerId?.userId?._id"
                class="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2">
                <span class="text-[9px] text-gray-400 tracking-tighter">
                  {{ $t('common.created_by') }}:
                </span>
                <span class="text-[10px] font-medium text-primary flex items-center gap-1">
                  <UAvatar :src="getImage(getUser(data.userId)?.profile?.avatar)"
                    :alt="getUser(data.userId)?.profile?.fullName || `${getUser(data.userId)?.username || data.userId}`"
                    size="3xs" />
                  {{ getUser(data.userId)?.profile?.fullName || `@${getUser(data.userId)?.username || data.userId ||
                    'admin'}` }}
                </span>
              </div>
            </div>
          </div>

          <!-- Address Card (Wider) -->
          <div
            class="col-span-7 bg-gray-50/50 dark:bg-gray-800/30 rounded-xl p-3 border border-gray-100 dark:border-gray-800">
            <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <UIcon name="i-lucide-map-pin" class="w-3 h-3" /> {{ $t('checkout.shipping_address') }}
            </div>
            <div class="space-y-1">
              <div class="text-xs font-bold">
                {{ data.shippingAddress?.fullName }}
              </div>
              <div class="text-[11px] font-mono text-primary-500 mt-1 flex items-center gap-1">
                <UIcon name="i-lucide-phone" class="w-3 h-3" />
                <span>{{ data.shippingAddress?.phone || data.customerId?.userId?.profile?.phone }}</span>
              </div>
              <div class="text-[11px] text-gray-500 leading-relaxed">
                <span v-if="data.channel === 'pos'">{{ $t('checkout.at_counter') }}</span>
                <span v-else>
                  {{ data.shippingAddress?.street }}, {{ data.shippingAddress?.ward }},
                  {{ data.shippingAddress?.district }}, {{ data.shippingAddress?.city }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Shipment Tracking Timeline -->
        <div
          v-if="data?.shippingInfo && (data.orderStatus === 'shipped' || data.orderStatus === 'completed' || data.shippingInfo?.trackingNumber)"
          class="mb-4">
          <CommerceOrdersShipmentTrackingTimeline :shipping-info="data.shippingInfo" :shipment="data.shipment"
            :allow-refresh="!isCustomerPortal" />
        </div>

        <!-- Items List (Scrollable Center) -->
        <div class="flex-1 flex flex-col min-h-0 min-w-0">
          <div class="flex items-center justify-between mb-3 px-1 shrink-0">
            <h3
              class="text-xs font-bold flex items-center gap-2 text-gray-800 dark:text-gray-200 uppercase tracking-widest">
              {{ $t('products.items') }}
              <UBadge size="xs" variant="soft" color="primary" class="rounded-full px-2">
                {{ data.items?.length || 0 }}
              </UBadge>
            </h3>
          </div>

          <div class="flex-1 flex flex-col min-h-0 shadow-sm overflow-hidden">
            <LazyGridList :items="data.items || []" :columns="[
              { key: 'itemName', label: $t('products.items'), class: 'min-w-[200px]' },
              { key: 'quantity', label: $t('common.quantity'), class: 'w-32 text-center' },
              { key: 'price', label: $t('products.price'), class: 'w-32 text-right' },
              { key: 'total', label: $t('common.total'), class: 'w-32 text-right' }
            ]" :loading="loading.item" hide-header-mobile view-mode="grid" grid-cols="1" class="h-auto">
              <!-- Item Column -->
              <template #itemName="{ item }">
                <div class="flex items-center gap-2">
                  <NuxtImg v-if="item?.thumbnail" placeholder :src="getImage(item?.thumbnail)" loading="lazy"
                    class="h-10 w-10 rounded-lg shadow-sm object-cover border border-gray-100 dark:border-gray-800"
                    @click.stop="openPreviewModal(typeof item.thumbnail === 'string' ? { url: item.thumbnail } : item.thumbnail)" />
                  <div class="flex flex-col min-w-0">
                    <span class="font-bold text-gray-900 dark:text-gray-100 truncate text-xs">
                      {{ item.itemName }}
                    </span>
                    <span class="text-[9px] text-gray-400 font-mono mt-0.5 tracking-wider uppercase">
                      {{ item.sku }}
                    </span>
                  </div>
                </div>
              </template>

              <!-- Quantity Column -->
              <template #quantity="{ item }">
                <span class="font-mono text-gray-700 dark:text-gray-300 font-bold text-xs">
                  x{{ item.quantity }}
                </span>
              </template>

              <!-- Price Column -->
              <template #price="{ item }">
                <span class="text-[11px] text-gray-500">
                  {{ formatCurrency(item.price) }}
                </span>
              </template>

              <!-- Total Column -->
              <template #total="{ item }">
                <span class="font-bold text-sm text-gray-900 dark:text-white">
                  {{ formatCurrency((item.price || 0) * (item.quantity || 0)) }}
                </span>
              </template>

              <!-- Mobile View -->
              <template #mobile-content="{ item }">
                <div class="flex items-center gap-4">
                  <NuxtImg v-if="item?.thumbnail" placeholder :src="getImage(item?.thumbnail)" loading="lazy"
                    class="h-14 w-14 rounded-xl object-cover shadow-sm border border-gray-100 dark:border-gray-800"
                    @click.stop="openPreviewModal(typeof item.thumbnail === 'string' ? { url: item.thumbnail } : item.thumbnail)" />
                  <div class="flex-1 min-w-0">
                    <div class="flex justify-between items-start gap-2">
                      <span class="font-bold text-sm text-gray-900 dark:text-white max-w-[60%] truncate">
                        {{ item.itemName }}
                      </span>
                      <span class="text-sm font-bold text-primary-600">
                        {{ formatCurrency(item.price * item.quantity) }}
                      </span>
                    </div>
                    <div class="flex justify-between items-center mt-1.5">
                      <span class="text-[10px] text-gray-400 font-mono tracking-tight">
                        {{ item.sku }}
                      </span>
                      <div class="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                        <span class="bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                          {{ item.quantity }}
                        </span>
                        <span>x</span>
                        <span>{{ formatCurrency(item.price) }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </LazyGridList>
          </div>
        </div>

        <!-- Total Summary -->
        <div class="flex flex-col lg:flex-row gap-4 pt-4 shrink-0">
          <!-- Notes -->
          <!-- <div v-if="data.note" class="hidden sm:flex flex-1 flex-col gap-2 min-w-0">
            <div
              class="bg-amber-100/40 dark:bg-amber-900/10 border border-amber-200/30 dark:border-amber-900/20 rounded-xl p-3 text-[10px] sm:text-xs text-amber-800 dark:text-amber-200 italic max-h-[120px] md:max-h-[190px] overflow-y-auto scrollbar-hide">
              {{ data.note }}
            </div>
          </div> -->
          <!-- Price Summary -->
          <div
            class="flex-1 bg-gray-100/50 dark:bg-gray-800/30 rounded-2xl p-4 sm:p-6 flex flex-col gap-2 sm:gap-3 border border-gray-300 dark:border-gray-800/50 relative overflow-hidden">
            <div class="absolute top-0 right-0 p-4 opacity-[0.03]">
              <UIcon name="i-lucide-receipt" class="w-12 h-12 sm:w-16 sm:h-16 text-primary-500" />
            </div>

            <div class="flex justify-between items-center text-[9px] sm:text-[10px] relative z-10">
              <div class="text-gray-400 font-bold uppercase tracking-widest">
                <span class="font-bold uppercase">
                  {{ $t('checkout.subtotal') }}
                </span>
                (<span class="text-[8px] sm:text-[9px] text-gray-400 mt-1 uppercase font-bold">
                  {{ data.currency || getCurrencyCode() }}
                </span>)
              </div>
              <span class="text-sm font-bold text-sky-600">
                {{ formatCurrency(data.itemsPrice) }}
              </span>
            </div>
            <div class="flex justify-between items-center text-[9px] sm:text-[10px] relative z-10">
              <div class="text-gray-400 font-bold uppercase tracking-widest">
                <span class="font-bold uppercase">
                  {{ $t('checkout.shipping') }}
                </span>
                (<span class="text-[8px] sm:text-[9px] text-gray-400 mt-1 uppercase font-bold">
                  {{ data.currency || getCurrencyCode() }}
                </span>)
              </div>
              <span class="text-sm font-bold text-sky-600">
                {{ formatCurrency(data.shippingFee) }}
              </span>
            </div>
            <div v-if="data.discountAmount !== undefined"
              class="flex justify-between items-center text-[9px] sm:text-[10px] relative z-10">
              <div class="text-gray-400 font-bold uppercase tracking-widest">
                <span class="font-bold uppercase" :class="data.discountAmount > 0 ? 'text-error-500' : 'text-gray-400'">
                  {{ $t('checkout.discount') }}
                </span>
                (<span class="text-[8px] sm:text-[9px] text-gray-400 mt-1 uppercase font-bold">
                  {{ data.currency || getCurrencyCode() }}
                </span>)
              </div>
              <span class="font-bold" :class="data.discountAmount > 0 ? 'text-error-600' : 'text-sky-600'">
                {{ data.discountAmount > 0 ? '-' : '' }}{{ formatCurrency(data.discountAmount) }}
              </span>
            </div>
            <USeparator class="my-1 opacity-50" />
            <div v-if="data.discountAmount !== undefined"
              class="flex justify-between items-center text-[9px] sm:text-[10px] relative z-10">
              <div class="text-gray-400 font-bold uppercase tracking-widest">
                <span class="font-bold uppercase" :class="data.discountAmount > 0 ? 'text-error-500' : 'text-gray-400'">
                  {{ $t('finance.paid') }}
                </span>
                (<span class="text-[8px] sm:text-[9px] text-gray-400 mt-1 uppercase font-bold">
                  {{ data.currency || getCurrencyCode() }}
                </span>)
              </div>
              <span class="font-bold" :class="data.discountAmount > 0 ? 'text-error-600' : 'text-sky-600'">
                {{ formatCurrency(data.paidAmount) }}
              </span>
            </div>
            <div class="flex justify-between items-center pt-1 relative z-10">
              <div
                class="text-[10px] sm:text-xs font-black uppercase tracking-widest sm:tracking-[0.2em] text-gray-600 dark:text-white">
                {{ $t('common.total') }}
                (<span class="text-[8px] sm:text-[9px] text-gray-400 mt-1 uppercase font-bold">
                  {{ data.currency || getCurrencyCode() }}
                </span>)
              </div>
              <div class="flex flex-col items-end">
                <span class="text-xl sm:text-2xl font-black text-sky-600 leading-none">
                  {{ formatCurrency(data.totalAmount) }}
                </span>
              </div>
            </div>

            <!-- Detailed Transactions -->
            <div v-if="data.transactions?.length"
              class="hidden mt-4 pt-4 border-t border-gray-200 dark:border-gray-700/50 space-y-3 relative z-10">
              <div
                class="text-[10px] font-bold text-gray-400 dark:text-gray-400 uppercase tracking-[0.2em] mb-1.5 flex items-center justify-between">
                <div class="flex items-center gap-1.5">
                  <UIcon name="i-lucide-history" class="w-2.5 h-2.5" />
                  {{ $t('finance.payment_history') || 'Payment History' }}
                </div>
                <span class="font-mono text-[9px] px-1.5 py-0.5 bg-gray-200 dark:bg-gray-800 rounded">
                  {{ data.transactions.length }}
                </span>
              </div>

              <!-- Desktop View (Visible on sm and up) -->
              <div class="hidden space-y-2.5 max-h-45 overflow-y-auto pr-1 scrollbar-hide">
                <div v-for="tx in data.transactions" :key="tx._id"
                  class="flex items-start justify-between bg-white/40 dark:bg-gray-900/40 p-2.5 rounded-xl border border-gray-100 dark:border-gray-800/50 hover:border-sky-500/30 transition-all duration-300 group">
                  <div class="flex flex-col gap-1 min-w-0 pr-2">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-gray-800 dark:text-gray-200 text-[11px] font-mono leading-none">
                        {{ tx.code }}
                      </span>
                      <LazySharedStatus type="payment_method" :value="tx.method" size="xs" variant="soft" />
                    </div>
                    <div class="flex items-center gap-2 text-[9px] text-gray-500">
                      <span class="flex items-center gap-1">
                        <UIcon name="i-lucide-calendar" class="size-2.5" />
                        {{ formatDate(tx.createdAt) }}
                      </span>
                      <span v-if="tx.bankingDetails" class="flex items-center gap-1 text-primary-500">
                        <UIcon name="i-lucide-landmark" class="size-2.5" />
                        {{ tx.bankingDetails.bankName }}
                      </span>
                    </div>
                  </div>
                  <div class="flex flex-col items-end shrink-0">
                    <span
                      class="font-black text-sm text-sky-600 group-hover:scale-105 transition-transform origin-right">
                      {{ formatCurrency(tx.amount) }}
                    </span>
                    <span v-if="tx.bankingDetails?.number" class="text-[8px] font-mono text-gray-400">
                      {{ tx.bankingDetails.number }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Transaction History Responsive Modal -->
        <LazyBaseResponsiveModal v-model="showTransactionsModal" :title="$t('finance.payment_history')"
          :ui="{ body: 'p-4' }">
          <template #body>
            <div class="space-y-3">
              <div v-for="tx in data.transactions" :key="tx._id"
                class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-2xl flex flex-col gap-3 border border-gray-100 dark:border-gray-800">
                <div class="flex justify-between items-start">
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-sm text-gray-800 dark:text-white font-mono uppercase">
                        {{ tx.code }}
                      </span>
                      <LazySharedStatus type="payment_method" :value="tx.method" size="xs" variant="soft" />
                    </div>
                    <span class="text-xs text-gray-500">
                      {{ formatDate(tx.createdAt, 'dd/MM/yyyy HH:mm') }}
                    </span>
                  </div>
                  <div class="text-right">
                    <div class="text-[10px] text-gray-400 uppercase font-bold mb-1">
                      {{ $t('common.amount') }}
                    </div>
                    <div class="text-lg font-black text-sky-600">
                      {{ formatCurrency(tx.amount) }}
                    </div>
                  </div>
                </div>

                <div v-if="tx.bankingDetails"
                  class="p-3 bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800">
                  <div class="flex items-center gap-2 text-primary-500 mb-2">
                    <UIcon name="i-lucide-landmark" class="size-4" />
                    <span class="text-xs font-bold uppercase tracking-wider">
                      {{ $t('finance.banking_info') }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <div v-if="tx?.bankingDetails?.qrCode" class="shrink-0 cursor-pointer">
                      <NuxtImg :src="getImage(tx?.bankingDetails?.qrCode)" width="128" height="128"
                        class="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-md border border-gray-100 dark:border-gray-800" />
                    </div>
                    <div v-else
                      class="shrink-0 w-14 h-14 sm:w-16 sm:h-16 bg-gray-50 dark:bg-gray-800/50 rounded-md flex items-center justify-center text-gray-400 border border-dashed border-gray-200 dark:border-gray-700">
                      <UIcon name="i-lucide-qr-code" class="w-6 h-6 sm:w-8 sm:h-8" />
                    </div>
                    <div class="flex flex-col flex-1 min-w-0">
                      <div class="flex items-center gap-1">
                        <!-- <div class="text-[9px] text-gray-400 uppercase font-bold mb-0.5">
                          {{ $t('checkout.bank_name') }}
                        </div> -->
                        <UIcon name="i-lucide-building-2" class="w-3.5 h-3.5 shrink-0" />
                        <div class="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                          {{ tx.bankingDetails.bankName }}
                        </div>
                      </div>
                      <div class="flex items-center gap-1">
                        <!-- <div class="text-[9px] text-gray-400 uppercase font-bold mb-0.5">
                          {{ $t('checkout.account_number') }}
                        </div> -->
                        <UIcon name="i-lucide-credit-card" class="w-3.5 h-3.5 shrink-0" />
                        <div class="text-[11px] font-mono font-bold text-gray-700 dark:text-gray-200 tracking-wider">
                          {{ tx.bankingDetails.number }}
                        </div>
                      </div>
                      <div class="flex items-center gap-1">
                        <!-- <div class="text-[9px] text-gray-400 uppercase font-bold mb-0.5">
                          {{ $t('checkout.account_name') }}
                        </div> -->
                        <UIcon name="i-lucide-user" class="w-3.5 h-3.5 shrink-0" />
                        <div class="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                          {{ tx.bankingDetails.owner }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </LazyBaseResponsiveModal>
      </div>

      <!-- Sticky Footer Actions -->
      <div v-if="data && ['pending', 'processing', 'shipped', 'completed'].includes(data.orderStatus)" class="sticky bottom-0 py-3 px-3 z-20
               bg-white/80 dark:bg-gray-900/80 backdrop-blur-md
               border-t border-gray-100 dark:border-gray-800
               md:static md:bg-transparent md:border-t md:border-gray-100 md:dark:border-gray-800 md:backdrop-blur-none md:shadow-none
               flex items-center justify-end gap-2 shrink-0 shadow-[0_-4px_12px_-5px_rgba(0,0,0,0.1)]">
        <!-- Mobile Note Button -->
        <UButton v-if="data.note" icon="i-lucide-sticky-note" color="warning" variant="soft"
          @click="showNoteModal = true" />
        <UButton v-if="data.transactions?.length" icon="i-lucide-history" color="secondary" variant="soft"
          :label="data.orderStatus === 'completed' ? $t('finance.payment_history') : `${data.transactions.length}`"
          @click="showTransactionsModal = true" />

        <UButton v-if="currentRights.create" icon="i-lucide-copy-plus" color="neutral" variant="soft"
          :label="$t('common.duplicate')" @click="handleCloneOrder" />

        <div class="flex-1 md:flex-initial flex items-center justify-end gap-2">
          <UButton v-if="currentRights.delete && ['pending', 'processing'].includes(data.orderStatus)" color="error"
            variant="soft" icon="i-lucide-x-circle" class="md:flex-initial justify-center" :label="$t('orders.cancel')"
            @click="handleCancel" />

          <UButton v-if="currentRights.edit && data.orderStatus === 'pending'" color="primary" variant="soft"
            icon="i-lucide-check-circle" @click="handleConfirm" class="flex-1 md:flex-initial justify-center font-bold">
            {{ $t('orders.confirm') }}
          </UButton>

          <UButton v-if="currentRights.edit && data.orderStatus === 'processing'" color="primary" variant="soft"
            icon="i-lucide-truck" @click="handleShip" class="flex-1 md:flex-initial justify-center font-bold">
            {{ $t('orders.ship') }}
          </UButton>

          <UButton v-if="currentRights.edit && data.orderStatus === 'shipped'" color="success" variant="soft"
            icon="i-lucide-check-circle" @click="handleComplete"
            class="flex-1 md:flex-initial justify-center font-bold">
            {{ $t('orders.complete') }}
          </UButton>

          <UButton v-if="!['pending', 'cancelled', 'completed'].includes(data.orderStatus)" color="info" variant="soft"
            icon="i-lucide-receipt-text" @click="showInvoiceModal = true" />
          <UButton v-if="['completed'].includes(data.orderStatus)" color="info" variant="soft"
            icon="i-lucide-receipt-text" :label="$t('orders.invoice')" @click="showInvoiceModal = true" />
        </div>

        <UButton v-if="data.orderStatus === 'completed' && data.paymentStatus !== 'paid'" color="primary" variant="soft"
          icon="i-lucide-credit-card" :label="$t('finance.settlement')" @click="handleSettlement" />
        <!-- Mobile Invoice Button -->
        <!-- <UButton v-if="!['pending', 'cancelled'].includes(data.orderStatus)" color="info" variant="soft"
          icon="i-lucide-receipt-text" @click="showInvoiceModal = true" class="md:hidden" /> -->
      </div>
    </div>

    <div v-else class="h-full flex items-center justify-center p-12 text-center flex-col gap-4">
      <UIcon name="i-lucide-info" class="w-12 h-12 text-gray-300" />
      <span class="text-gray-500">{{ $t('common.no_data') }}</span>
    </div>

    <!-- Complete Confirmation Modal -->
    <LazyBaseResponsiveModal v-if="actionType === 'complete'" v-model="showConfirmModal" :title="confirmConfig.title"
      :description="confirmConfig.description" color="primary" :icon="confirmConfig.icon">
      <template #body>
        <LazyCommerceOrdersCompleteConfirmation ref="completeModalRef" :total-amount="data.totalAmount"
          :paid-amount="data.paidAmount" :initial-payment="data.payment" @confirm="onConfirmComplete" />
      </template>

      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showConfirmModal = false" />
        <UButton :color="(confirmConfig.color as any)" variant="soft" :label="confirmConfig.confirmLabel"
          :loading="loading.action" @click="executeAction" />
      </template>
    </LazyBaseResponsiveModal>

    <!-- Standard Actions Confirm Modal -->
    <LazyBaseConfirmModal v-else v-model="showConfirmModal" :title="confirmConfig.title"
      :description="confirmConfig.description" :confirm-label="confirmConfig.confirmLabel"
      :cancel-label="$t('common.cancel')" :color="confirmConfig.color" :icon="confirmConfig.icon"
      :loading="loading.action" @confirm="executeAction" />

    <!-- Invoice Modal -->
    <LazyBaseResponsiveModal v-model="showInvoiceModal" :title="t('orders.invoice')"
      :ui="{ content: 'max-w-4xl', body: 'p-0 overflow-y-auto' }">
      <template #body>
        <CommerceOrdersInvoice v-if="data" :order="data" show-print />
      </template>
    </LazyBaseResponsiveModal>

    <!-- Note Modal -->
    <LazyBaseResponsiveModal v-model="showNoteModal" :title="t('common.note')" :ui="{ content: 'max-w-md' }">
      <template #body>
        <div
          class="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800 rounded-2xl p-4 text-sm text-amber-900 dark:text-amber-100 italic leading-relaxed whitespace-pre-wrap">
          {{ data.note }}
        </div>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Image Preview Modal -->
    <LazyMediaImagePreview v-if="previewModal.visible" v-model:open="previewModal.visible" :file="previewModal.image" />

    <!-- Quick Settlement Modal -->
    <LazyBaseResponsiveModal v-model="showTransactionModal" :title="$t('finance.settlement') || 'Settlement'"
      icon="i-lucide-circle-dollar-sign" :ui="{ content: 'max-w-xl' }">
      <template #body>
        <div class="px-1 overflow-y-auto max-h-[80vh]">
          <LazyFinanceTransactionForm ref="transactionFormRef" mode="quick" :initial-data="transactionData"
            @submit="handleTransactionSubmit" />
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showTransactionModal = false" />
        <UButton color="primary" variant="soft" :label="$t('common.confirm')" :loading="transactionLoading.create"
          @click="() => transactionFormRef?.submit()" />
      </template>
    </LazyBaseResponsiveModal>

    <!-- Ship Modal -->
    <CommerceOrdersShipModal v-if="data" v-model:open="showShipModal" :order="data" :warehouses="warehouses"
      @success="onShipSuccess" />
  </div>
</template>
