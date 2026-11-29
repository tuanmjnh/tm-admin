<script setup lang="ts">
const props = defineProps<{
  id: string
  hideBack?: boolean
}>()

const emit = defineEmits(['close', 'updated'])

const toast = useToast()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency, getCurrencyCode } = useCurrency()
const { formatDate } = useDateTime()
const { t } = useI18n()
const {
  order,
  loading,
  fetchOrderDetail,
  placeOrder,
  startReceiving,
  submitReconcile,
  finalizeOrder,
  cancelOrder
} = useAdminInventory()
const { getUomLabel, getTotalStock } = useAdminItem()
const { getStatusOptions } = useAppStatus()
const { getPaymentMethodLabel, createTransaction, loading: transactionLoading } = useTransaction()

const { getOrderStatus, orderStatusOptions } = useAppStatus()

const reconcileNote = ref('')
const cancelReason = ref('')
const showCancelModal = ref(false)
const showCompleteModal = ref(false)
const showPlaceOrderModal = ref(false)
const showStartReceiveModal = ref(false)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const showScanner = ref(false)

// For reconciliation
const reconcileItems = ref<any[]>([])
const barcodeInput = ref('')
const completeModalRef = ref()
const showTransactionsModal = ref(false)
const showTransactionModal = ref(false)
const transactionData = ref<any>(null)
const transactionFormRef = ref()
const showNoteModal = ref(false)

const statusList = computed<any[]>(() => {
  const options = getStatusOptions('purchase_order_status') || []
  return options.filter((s: any) => s.value !== 'cancelled')
})

const currentStepIndex = computed(() => {
  if (!order.value) return 0
  if (order.value.status === 'cancelled') return -1
  return statusList.value.findIndex(s => s.value === order.value?.status)
})

const isReceiving = computed(() => order.value?.status === 'receiving' || order.value?.status === 'pending')

const supplier = computed(() => order.value?.supplierId as Models.Supplier | undefined)
const warehouse = computed(() => order.value?.warehouseId as Models.Warehouse | undefined)
const createdBy = computed(() => order.value?.createdBy as Models.User | undefined)

const initReconcileData = () => {
  if (!order.value) return
  reconcileItems.value = order.value.items.map(item => ({
    ...item,
    receivedQuantity: item.receivedQuantity ?? 0,
    rejectedQuantity: item.rejectedQuantity ?? 0,
    processedQuantity: (item as any).processedQuantity ?? 0,
    note: item.note ?? ''
  }))
  // Load the overall reconcile note if it exists
  reconcileNote.value = order.value.reconcileNote || ''
}

const loadData = async () => {
  await fetchOrderDetail(props.id)
  if (order.value) {
    initReconcileData()
  }
}

onMounted(() => {
  loadData()
})

watch(() => props.id, () => {
  loadData()
})

// Actions
const handlePlaceOrder = async () => {
  const res = await placeOrder(props.id)
  if (res) {
    showPlaceOrderModal.value = false
    emit('updated')
  }
}

const handleStartReceive = async () => {
  const res = await startReceiving(props.id)
  if (res) {
    initReconcileData()
    showStartReceiveModal.value = false
    emit('updated')
  }
}

const handleSaveReconcile = async () => {
  const cleanItems = reconcileItems.value.map(item => ({
    itemId: typeof item.itemId === 'object' ? (item.itemId as any)?._id : item.itemId,
    variantId: item.variantId || null,
    sku: item.sku,
    receivedQuantity: item.receivedQuantity || 0,
    rejectedQuantity: item.rejectedQuantity || 0,
    note: item.note || ''
  }))

  await submitReconcile(props.id, cleanItems, reconcileNote.value)
  await fetchOrderDetail(props.id)
  initReconcileData()
  emit('updated')
}

const hasUnfilledItems = computed(() => {
  if (!isReceiving.value) return false
  return reconcileItems.value.some(item => {
    const ordered = item.orderedQuantity || item.quantity || 0
    const received = item.receivedQuantity || 0
    return received < ordered
  })
})

const handleComplete = async (payload?: any) => {
  await handleSaveReconcile()
  const payment = payload?.payment
  const forceComplete = payload?.forceComplete
  const res = await finalizeOrder(props.id, reconcileNote.value, payment, forceComplete)
  if (res) {
    showCompleteModal.value = false
    await fetchOrderDetail(props.id)
    initReconcileData()
    emit('updated')
  }
}

const handleCancel = async () => {
  if (!cancelReason.value.trim()) {
    toast.add({
      title: t('error.validation'),
      description: t('inventory.reason_required'),
      color: 'error'
    })
    return
  }
  const res = await cancelOrder(props.id, cancelReason.value)
  if (res) {
    showCancelModal.value = false
    emit('updated')
  }
}

const handleReceiveAll = () => {
  reconcileItems.value.forEach((item) => {
    item.receivedQuantity = item.orderedQuantity || item.quantity || 0
    item.rejectedQuantity = 0
  })
  showCompleteModal.value = true
}

// Reconcile logic
const getDiff = (item: any) => {
  const ordered = item.orderedQuantity || item.quantity || 0
  const received = item.receivedQuantity || 0
  return received - ordered
}

const processBarcode = (code: string) => {
  if (!code) return false
  const item = reconcileItems.value.find(i => i.sku === code || i.product?.sku === code)

  if (item) {
    item.receivedQuantity = (item.receivedQuantity || 0) + 1
    toast.add({ title: t('products.scanned', [item.sku]), description: t('products.quantity_incremented') })
    return true
  } else {
    toast.add({ title: t('products.not_found_order'), color: 'warning' })
    return false
  }
}

const handleScanDetect = (data: { rawValue: string }) => {
  if (processBarcode(data.rawValue.trim())) {
    showScanner.value = false
  }
}

const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}

const handleSettlement = () => {
  if (!order.value) return
  const currentSupplier = order.value.supplierId as Models.Supplier
  const supplierId = typeof currentSupplier === 'object' ? currentSupplier?._id : currentSupplier
  const supplierName = typeof currentSupplier === 'object' ? currentSupplier?.title : 'Supplier'

  transactionData.value = {
    amount: Math.max(0, (actualTotal.value || orderedTotal.value || 0) - (order.value.paidAmount || 0)),
    type: 'out',
    category: 'purchase',
    referenceId: order.value._id,
    referenceCode: order.value.code,
    referenceModel: 'PurchaseOrder',
    partnerId: supplierId,
    partnerType: 'Supplier',
    partnerName: supplierName || 'Supplier',
    note: `${t('inventory.purchase_orders')}: ${order.value.code || order.value._id}`
  }
  showTransactionModal.value = true
}

const handleTransactionSubmit = async (formData: any) => {
  const res = await createTransaction(formData)
  if (res) {
    showTransactionModal.value = false
    emit('updated')
    await fetchOrderDetail(props.id)
  }
}

const columns = computed(() => {
  if (isReceiving.value) {
    return [
      { key: 'product', label: t('common.product'), slot: 'product', class: 'flex-[2]' },
      { key: 'ordered', label: t('common.ordered'), slot: 'ordered', class: 'justify-center', rowClass: 'text-center' },
      { key: 'received', label: t('common.received'), slot: 'received', class: 'justify-center', rowClass: 'text-center flex-[1.2]' },
      { key: 'rejected', label: t('common.rejected'), slot: 'rejected', class: 'justify-center', rowClass: 'text-center flex-[1.2]' },
      { key: 'diff', label: t('common.diff'), slot: 'diff', class: 'justify-center font-bold' },
      { key: 'note', label: t('common.note'), slot: 'note', class: 'flex-[1]' }
    ]
  }

  const cols = [
    { key: 'product', label: t('common.name'), slot: 'product', class: 'flex-[2]' },
    { key: 'price', label: t('products.unit_price'), slot: 'price', class: 'justify-end w-39', rowClass: 'text-right' },
    { key: 'quantity', label: t('common.quantity'), slot: 'quantity', class: 'justify-end w-39', rowClass: 'text-right' }
  ]

  if (order.value?.status === 'completed') {
    cols.push({ key: 'received', label: t('common.received'), slot: 'received', class: 'justify-end', rowClass: 'text-right' })
    cols.push({ key: 'rejected', label: t('common.rejected'), slot: 'rejected', class: 'justify-end', rowClass: 'text-right' })
  }

  cols.push({ key: 'total', label: t('common.total'), slot: 'total', class: 'justify-end', rowClass: 'text-right font-medium' })

  return cols
})

const orderedTotal = computed(() => {
  if (order.value?.orderedTotalAmount) return order.value.orderedTotalAmount
  return order.value?.items.reduce((sum, item) => sum + ((item.orderedQuantity || item.quantity || 0) * (item.price || 0)), 0) || 0
})

const actualTotal = computed(() => {
  if (order.value?.status === 'draft' || order.value?.status === 'ordered') return 0
  if (order.value?.totalAmount && order.value?.status === 'completed') return order.value.totalAmount
  if (isReceiving.value)
    return reconcileItems.value.reduce((sum, item) => sum + ((item.receivedQuantity || 0) * (item.price || 0)), 0)
  return 0
})

const footerDropdownActions = computed(() => {
  const items: any[] = []

  if (order.value?.status === 'draft') {
    items.push({
      label: t('common.cancel'),
      icon: 'i-lucide-x-circle',
      color: 'error' as const,
      onSelect: () => (showCancelModal.value = true)
    })
  }

  if (isReceiving.value) {
    items.push({
      label: t('common.note'),
      icon: 'i-lucide-sticky-note',
      color: 'warning' as const,
      onSelect: () => (showNoteModal.value = true)
    })
    items.push({
      label: t('inventory.save_receiving'),
      icon: 'i-lucide-save',
      color: 'info' as const,
      onSelect: handleSaveReconcile
    })
    items.push({
      label: t('inventory.fill_received_quantity'),
      icon: 'i-lucide-list-checks',
      color: 'secondary' as const,
      onSelect: handleReceiveAll
    })
    items.push({
      label: t('common.complete'),
      icon: 'i-lucide-clipboard-check',
      color: 'primary' as const,
      onSelect: () => (showCompleteModal.value = true)
    })
  }

  if (order.value?.transactions?.length) {
    items.push({
      label: t('finance.payment_history'),
      icon: 'i-lucide-history',
      color: 'secondary' as const,
      onSelect: () => (showTransactionsModal.value = true)
    })
  }

  if (!isReceiving.value && order.value?.reconcileNote) {
    items.push({
      label: t('common.note'),
      icon: 'i-lucide-sticky-note',
      color: 'neutral' as const,
      onSelect: () => (showNoteModal.value = true)
    })
  }

  return items
})
</script>

<template>
  <div v-if="loading.order && !order" class="flex justify-center p-8">
    <UIcon name="i-lucide-loader-2" class="animate-spin text-primary w-8 h-8" />
  </div>

  <div v-else-if="order" class="flex flex-col h-full min-h-0 overflow-hidden relative">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-30 py-3 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 px-4 sm:px-6">
      <div class="flex items-center gap-3">
        <UButton v-if="!hideBack" variant="ghost" color="neutral" icon="i-lucide-arrow-left" class="md:-ml-2"
          @click="emit('close')" />
        <div class="flex flex-col">
          <div class="flex items-center gap-2">
            <h4 class="text-sm md:text-lg font-mono font-bold tracking-tight">
              {{ order.code || 'PO-####' }}
            </h4>
            <LazySharedStatus type="purchase_order_status" :value="order.status" variant="soft" size="xs" />
          </div>
          <span class="text-[10px] md:text-xs text-gray-500 font-normal">{{ $t('orders.order_details') }}</span>
        </div>
      </div>

      <!-- <div class="hidden md:flex gap-2">
        <UButton v-if="order.status !== 'cancelled' && order.status !== 'draft'" variant="ghost" color="secondary"
          icon="i-lucide-history" @click="showTransactionsModal = true" />
      </div> -->
    </div>

    <!-- Scrollable Content Wrapper -->
    <div
      class="flex-1 flex flex-col min-h-0 space-y-6 md:space-y-8 overflow-y-auto overflow-x-hidden scroll-smooth p-3 md:p-6 pb-1 md:pb-1 relative">
      <!-- Timeline (Compact) -->
      <div
        class="w-full bg-gray-50/50 dark:bg-gray-800/10 p-3 md:p-4 rounded-xl md:rounded-2xl border border-gray-100 dark:border-gray-800"
        v-if="order.status !== 'cancelled' && order.status !== 'completed'">
        <div class="flex items-center justify-between w-full px-1 relative">
          <!-- Background Progress Line -->
          <div
            class="absolute top-[6px] md:top-3 left-[14px] md:left-[16px] right-[14px] md:right-[16px] h-0.5 bg-gray-100 dark:bg-gray-800 pointer-events-none">
            <div
              class="h-full bg-primary transition-all duration-700 shadow-[0_0_8px_rgba(var(--color-primary-500),0.3)]"
              :style="{ width: `${Math.max(0, currentStepIndex) / (statusList.length - 1) * 100}%` }"></div>
          </div>

          <!-- Steps -->
          <div v-for="(step, index) in statusList" :key="step.value"
            class="flex flex-col items-center gap-1.5 md:gap-2 relative z-10">
            <div
              class="w-1.5 h-1.5 md:w-6 md:h-6 rounded-full flex items-center justify-center text-[9px] md:text-[10px] font-black transition-all duration-500 shadow-sm"
              :class="index <= currentStepIndex ? 'bg-primary text-white md:ring-2 md:ring-primary md:ring-offset-1 dark:md:ring-offset-gray-900 scale-110 md:scale-110' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 ring-2 ring-transparent transition-colors'">
              <div class="hidden md:flex items-center justify-center">
                <UIcon v-if="index < currentStepIndex" name="i-lucide-check" class="size-2.5 md:size-3" />
                <span v-else>{{ index + 1 }}</span>
              </div>
            </div>
            <span
              class="text-[7px] md:text-[9px] font-black uppercase tracking-tighter sm:tracking-widest whitespace-nowrap opacity-80"
              :class="index <= currentStepIndex ? 'text-primary' : 'text-gray-400'">
              {{ step.label }}
            </span>
          </div>
        </div>
      </div>

      <!-- Summary Section -->
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
        <!-- Supplier Card -->
        <UPopover class="col-span-1">
          <div
            class="bg-gray-50/20 dark:bg-gray-800/20 rounded-xl md:rounded-2xl p-2 md:p-3 border border-gray-100 dark:border-gray-800 flex flex-col gap-2 transition-all cursor-pointer hover:border-primary/50 min-w-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <UAvatar :src="getImage(supplier?.avatar)" :alt="supplier?.title" size="sm" class="rounded-lg shrink-0" />
              <div class="flex flex-col min-w-0">
                <span class="text-[11px] md:text-xs font-bold truncate text-gray-900 dark:text-gray-100 leading-tight">
                  {{ supplier?.title || 'N/A' }}
                </span>
                <span class="text-[9px] text-gray-400 font-mono uppercase tracking-wider leading-none">
                  {{ supplier?.code || 'N/A' }}
                </span>
              </div>
            </div>
          </div>

          <template #content>
            <div
              class="p-4 bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 rounded-xl w-72 space-y-4">
              <div class="flex items-center gap-3">
                <UAvatar :src="getImage(supplier?.avatar)" :alt="supplier?.title" size="md"
                  class="rounded-xl shrink-0" />
                <div class="flex flex-col min-w-0">
                  <span class="text-sm font-bold text-gray-900 dark:text-gray-100">{{ supplier?.title }}</span>
                  <span class="text-xs text-gray-400 font-mono uppercase tracking-wider">{{ supplier?.code }}</span>
                </div>
              </div>

              <div class="space-y-2.5 pt-3 border-t border-gray-100 dark:border-gray-800">
                <div v-if="supplier?.phone" class="flex items-center gap-2.5 text-xs text-gray-500">
                  <UIcon name="i-lucide-phone" class="size-4 opacity-70" />
                  {{ supplier.phone }}
                </div>
                <div v-if="supplier?.email" class="flex items-center gap-2.5 text-xs text-gray-500">
                  <UIcon name="i-lucide-mail" class="size-4 opacity-70" />
                  {{ supplier.email }}
                </div>
              </div>
            </div>
          </template>
        </UPopover>

        <!-- Warehouse Card -->
        <UPopover class="col-span-1">
          <div
            class="bg-gray-50/20 dark:bg-gray-800/20 rounded-xl md:rounded-2xl p-2 md:p-3 border border-gray-100 dark:border-gray-800 flex flex-col gap-2 transition-all cursor-pointer hover:border-primary/50 min-w-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="p-1.5 bg-primary/10 rounded-lg border border-primary/20 shrink-0">
                <UIcon name="i-lucide-warehouse" class="flex size-3.5 text-primary" />
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-[11px] md:text-xs font-bold text-gray-900 dark:text-gray-100 truncate leading-tight">
                  {{ warehouse?.title }}
                </span>
                <span class="text-[9px] text-gray-400 font-mono uppercase tracking-wider leading-none">
                  {{ warehouse?.code }}
                </span>
              </div>
            </div>
          </div>

          <template #content>
            <div
              class="p-4 bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 rounded-xl w-72 space-y-4">
              <div class="flex items-start gap-3">
                <div class="p-2 bg-primary/10 rounded-xl border border-primary/20 shrink-0">
                  <UIcon name="i-lucide-warehouse" class="flex size-5 text-primary" />
                </div>
                <div class="flex flex-col min-w-0 mt-0.5">
                  <span class="text-sm font-bold text-gray-900 dark:text-gray-100">{{ warehouse?.title }}</span>
                  <span class="text-xs text-gray-400 font-mono uppercase tracking-wider">{{ warehouse?.code }}</span>
                </div>
              </div>

              <div class="space-y-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                <div v-if="warehouse?.address" class="flex items-start gap-2.5 text-xs text-gray-500">
                  <UIcon name="i-lucide-map-pin" class="size-4 opacity-70 mt-0.5" />
                  <span class="leading-relaxed">{{ warehouse.address }}</span>
                </div>

                <div v-if="order.expectedDeliveryDate" class="flex items-center gap-2.5 text-xs">
                  <UIcon name="i-lucide-calendar-days" class="size-4 text-primary opacity-70" />
                  <span class="text-gray-400 font-medium">{{ $t('common.delivery_date') }}:</span>
                  <span class="font-bold text-primary">{{ formatDate(order.expectedDeliveryDate, 'dd/MM/yyyy') }}</span>
                </div>
              </div>
            </div>
          </template>
        </UPopover>

        <!-- Payment Info Card -->
        <UPopover v-if="order.status !== 'draft'" :popper="{ placement: 'bottom-start' }"
          class="col-span-2 md:col-span-2 lg:col-span-1">
          <div
            class="bg-gray-50/20 dark:bg-gray-800/20 rounded-xl md:rounded-2xl p-2 md:p-3 border border-gray-100 dark:border-gray-800 flex flex-col gap-2 transition-all cursor-pointer hover:border-primary/50 min-w-0 justify-center h-full">
            <!-- Line 1: Icon, Amount on left | Status on right -->
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2 min-w-0">
                <!-- <div class="p-1 md:p-1.5 bg-success/10 rounded-lg border border-success/20 shrink-0"> -->
                <UIcon name="i-lucide-credit-card" class="flex size-3.5 text-success" />
                <!-- </div> -->
                <div class="flex flex-col min-w-0">
                  <span class="text-[11px] md:text-sm font-black text-sky-500 tabular-nums leading-none">
                    {{ formatCurrency(order.paidAmount || 0) }}
                  </span>
                  <!-- <span class="text-[9px] text-gray-400 font-bold uppercase tracking-widest leading-none mt-0.5">
                    {{ $t('finance.paid_amount') }}
                  </span> -->
                </div>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <LazySharedStatus type="payment_status" :value="order.paymentStatus" variant="subtle" size="xs"
                  class="scale-90 origin-right" />
                <div class="w-px h-2.5 bg-gray-200 dark:bg-gray-700/50" />
                <LazySharedStatus type="payment_method" :value="order.paymentMethod || 'cash'" variant="soft" size="xs"
                  class="scale-90 origin-right" />
              </div>
            </div>

            <!-- Line 2: Delivery Date (if exists) -->
            <div v-if="order.expectedDeliveryDate"
              class="flex items-center gap-2 pt-2 border-t border-gray-100/50 dark:border-gray-800/50">
              <UIcon name="i-lucide-calendar-days" class="size-3.5 text-primary opacity-70" />
              <span class="text-[10px] text-gray-400 font-medium">{{ $t('common.delivery_date') }}:</span>
              <span class="text-[10px] font-bold text-primary">
                {{ formatDate(order.expectedDeliveryDate, 'dd/MM/yyyy') }}
              </span>
            </div>
          </div>

          <template #content>
            <div
              class="p-4 bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 rounded-xl w-72 space-y-4">
              <div class="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2">
                <h4 class="text-xs font-black uppercase tracking-widest text-gray-400">
                  {{ $t('finance.payment_info') }}
                </h4>
                <UButton v-if="order.transactions?.length" icon="i-lucide-history" variant="ghost" color="secondary"
                  size="xs" @click="showTransactionsModal = true" />
              </div>

              <div class="space-y-3">
                <div class="flex justify-between items-center text-sm">
                  <span class="text-gray-500">{{ $t('finance.paid_amount') }}</span>
                  <span class="font-bold text-success-600">{{ formatCurrency(order.paidAmount || 0) }}</span>
                </div>
                <div class="flex justify-between items-center text-sm">
                  <span class="text-gray-500">{{ $t('common.total') }}</span>
                  <span class="font-bold text-gray-900 dark:text-white">{{ formatCurrency(actualTotal || orderedTotal)
                    }}</span>
                </div>
                <div
                  class="flex justify-between items-center text-sm pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span class="text-gray-500 font-medium">{{ $t('finance.debt') || 'Remaining' }}</span>
                  <span class="font-black text-rose-500">{{ formatCurrency(Math.max(0, (actualTotal || orderedTotal) -
                    (order.paidAmount || 0))) }}</span>
                </div>
              </div>
            </div>
          </template>
        </UPopover>
      </div>

      <div class="flex-1 flex flex-col min-h-0 min-w-0">
        <div class="flex items-center justify-between px-1 mb-3 shrink-0">
          <h3
            class="text-xs font-bold flex items-center gap-2 text-gray-800 dark:text-gray-200 uppercase tracking-widest">
            {{ $t('products.items') }}
            <UBadge size="xs" variant="soft" color="primary" class="rounded-full px-2">
              {{ order.items?.length || 0 }}
            </UBadge>
          </h3>
          <UButton v-if="isReceiving" color="neutral" variant="ghost" size="xs" icon="i-lucide-scan-qr-code"
            :label="$t('common.scan_code')" @click="showScanner = true" />
        </div>

        <div class="flex-1 flex flex-col min-h-0 overflow-y-auto">
          <LazyGridList :items="isReceiving ? reconcileItems : order.items" :columns="columns" item-key="sku"
            class="flex-1">
            <template #product="{ item }">
              <div class="flex items-center gap-2.5">
                <UAvatar :src="getImage((item.itemId as Models.Item)?.thumbnail)"
                  :alt="getLocalizedValue((item.itemId as Models.Item)?.title)" size="sm" class="rounded-lg shadow-sm"
                  @click.stop="openPreviewModal((item.itemId as Models.Item)?.thumbnail)" />
                <div class="flex flex-col min-w-0">
                  <span class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">
                    {{ typeof item.title === 'string' ? item.title : getLocalizedValue(item.title ||
                      (item.itemId as Models.Item)?.title)
                    }}
                  </span>
                  <span class="text-[10px] font-mono text-gray-400 tracking-wider">
                    {{ item.sku }}
                  </span>
                </div>
              </div>
            </template>

            <template #price="{ item }">
              <span class="text-[11px] text-gray-500 font-medium">{{ formatCurrency(item.price || 0) }}</span>
            </template>

            <template #quantity="{ item }">
              <span class="text-xs font-bold font-mono">x{{ $n(item.orderedQuantity || item.quantity) }}</span>
            </template>

            <template #total="{ item }">
              <span class="text-xs font-black text-primary">
                {{ formatCurrency((item.price || 0) * (item.orderedQuantity || item.quantity || 0)) }}
              </span>
            </template>

            <template #ordered="{ item }">
              <span class="text-xs font-bold font-mono">{{ $n(item.orderedQuantity || item.quantity) }}</span>
            </template>

            <template #received="{ item }">
              <div v-if="isReceiving" class="flex gap-1 items-center justify-center">
                <UInputNumber v-model="item.receivedQuantity" :min="0" class="text-center w-32" size="xs"
                  variant="soft" />
                <UButton variant="ghost" color="primary" size="xs" icon="i-lucide-check-circle"
                  @click="item.receivedQuantity = item.orderedQuantity || item.quantity" />
              </div>
              <span v-else class="text-xs font-bold text-sky-600 font-mono">
                {{ $n(item.receivedQuantity || 0) }}
              </span>
            </template>

            <template #rejected="{ item }">
              <UInputNumber v-if="isReceiving" v-model="item.rejectedQuantity" :min="0" class="text-center w-32"
                size="xs" variant="soft" />
              <span v-else class="text-xs font-bold text-error-500">{{ $n(item.rejectedQuantity || 0) }}</span>
            </template>

            <template #diff="{ item }">
              <UBadge :color="getDiff(item) < 0 ? 'error' : (getDiff(item) > 0 ? 'info' : 'success')" variant="soft"
                size="xs" class="font-mono px-1.5">
                {{ getDiff(item) > 0 ? '+' : '' }}{{ $n(getDiff(item)) }}
              </UBadge>
            </template>

            <template #note="{ item }">
              <UInput v-if="isReceiving" v-model="item.note" :placeholder="$t('common.reason')" class="w-full"
                size="xs" />
              <span v-else class="text-[10px] text-gray-400 italic truncate block max-w-[150px]">
                {{ item.note || '-' }}
              </span>
            </template>

            <!-- Mobile Card View -->
            <template #mobile-content="{ item }">
              <div class="space-y-3 p-1">
                <div class="flex items-center gap-3">
                  <UAvatar :src="getImage((item.itemId as Models.Item)?.thumbnail)"
                    :alt="getLocalizedValue((item.itemId as Models.Item)?.title)" size="sm" class="rounded-lg" />
                  <div class="flex flex-col min-w-0 flex-1">
                    <span class="text-xs font-black text-gray-900 dark:text-gray-100 truncate">
                      {{ typeof item.title === 'string' ? item.title : getLocalizedValue(item.title ||
                        (item.itemId as Models.Item)?.title)
                      }}
                    </span>
                    <span class="text-[9px] text-gray-400 font-mono tracking-wider">{{ item.sku }}</span>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="text-xs font-black text-primary block">
                      {{ formatCurrency((item.price || 0) * (item.orderedQuantity || item.quantity || 0)) }}
                    </span>
                  </div>
                </div>

                <div v-if="isReceiving" class="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-2.5 space-y-3">
                  <div class="grid grid-cols-2 gap-4">
                    <div class="flex flex-col gap-1">
                      <span class="text-[8px] font-black text-gray-400 uppercase tracking-widest">
                        {{ $t('common.received') }}
                      </span>
                      <div class="flex gap-1 items-center">
                        <UInputNumber v-model="item.receivedQuantity" :min="0" class="flex-1" size="xs"
                          variant="soft" />
                        <UButton variant="ghost" color="primary" size="xs" icon="i-lucide-check-circle"
                          @click="item.receivedQuantity = item.orderedQuantity || item.quantity" />
                      </div>
                    </div>
                    <div class="flex flex-col gap-1">
                      <span class="text-[8px] font-black text-gray-400 uppercase tracking-widest">
                        {{ $t('common.rejected') }}
                      </span>
                      <UInputNumber v-model="item.rejectedQuantity" :min="0" class="w-full" size="xs" variant="soft" />
                    </div>
                  </div>
                  <div class="flex items-center justify-between text-[10px]">
                    <div class="flex gap-3">
                      <span>
                        {{ $t('common.ordered') }}:
                        <b class="font-mono">
                          {{ item.orderedQuantity || item.quantity }}
                        </b>
                      </span>
                      <span>{{ $t('common.diff') }}:
                        <b class="font-mono" :class="getDiff(item) < 0 ? 'text-error-500' : 'text-success'">
                          {{ getDiff(item) > 0 ? '+' : '' }}{{ getDiff(item) }}
                        </b>
                      </span>
                    </div>
                  </div>
                  <UInput v-model="item.note" :placeholder="$t('common.reason')" size="xs" variant="none"
                    class="bg-white/50 dark:bg-gray-900/50 rounded px-1 flex" />
                </div>
                <div v-else class="flex justify-between items-center text-[10px] text-gray-500">
                  <div class="flex gap-3">
                    <span>
                      {{ $t('common.quantity') }}:
                      <b class="text-gray-900 dark:text-white font-mono">
                        x{{ item.orderedQuantity || item.quantity }}
                      </b>
                    </span>
                    <span>
                      {{ $t('products.unit_price') }}:
                      <b class="text-gray-900 dark:text-white">
                        {{ formatCurrency(item.price || 0) }}
                      </b>
                    </span>
                  </div>
                  <div v-if="item.receivedQuantity" class="text-sky-600 font-bold">
                    {{ $t('common.received') }}: {{ item.receivedQuantity }}
                  </div>
                </div>
              </div>
            </template>
          </LazyGridList>
        </div>
      </div>

      <!-- Total Summary -->
      <div class="flex flex-col lg:flex-row gap-3 pt-3 shrink-0">
        <!-- Notes -->
        <!-- <div v-if="isReceiving" class="flex-1 space-y-2.5 hidden md:block">
          <div
            class="bg-amber-100/30 dark:bg-amber-900/10 border border-amber-200/20 dark:border-amber-900/20 rounded-xl p-3 min-h-[80px]">
            <div
              class="text-[9px] font-black text-amber-600/60 dark:text-amber-400/50 uppercase tracking-[0.2em] mb-2 flex items-center gap-1.5 pl-1">
              <UIcon name="i-lucide-sticky-note" class="w-3 h-3" />
              {{ $t('common.note') }}
            </div>
            <UTextarea v-model="reconcileNote" :placeholder="$t('inventory.overall_notes')" variant="none"
              class="text-[11px] bg-transparent" autoresize />
          </div>
        </div> -->

        <!-- Price Summary -->
        <div
          class="flex-1 bg-gray-100/50 dark:bg-gray-800/20 rounded-xl p-4 sm:p-5 flex flex-col gap-2 sm:gap-2.5 border border-gray-200 dark:border-gray-800/50 relative overflow-hidden h-fit">
          <div class="absolute top-0 right-0 p-3 opacity-[0.02] pointer-events-none">
            <UIcon name="i-lucide-receipt" class="w-10 h-10 sm:w-14 sm:h-14 text-primary-500" />
          </div>

          <div class="flex justify-between items-center text-[8px] sm:text-[9px] relative z-10">
            <div class="text-gray-400 font-black uppercase tracking-widest opacity-80">
              <span class="font-black uppercase">{{ $t('checkout.subtotal') }}</span>
              <span class="text-[7px] uppercase font-black text-gray-300 dark:text-gray-600">
                ({{ getCurrencyCode() }})
              </span>
            </div>
            <span class="text-xs font-bold text-sky-600/80 font-mono">{{ formatCurrency(orderedTotal) }}</span>
          </div>

          <div v-if="order.status !== 'draft' && order.status !== 'ordered'"
            class="flex justify-between items-center text-[8px] sm:text-[9px] relative z-10">
            <div class="text-gray-400 font-black uppercase tracking-widest opacity-80">
              <span class="font-black uppercase">{{ $t('inventory.actual_total_amount') }}</span>
              <span class="text-[7px] uppercase font-black text-gray-300 dark:text-gray-600">
                ({{ getCurrencyCode() }})</span>
            </div>
            <span class="text-xs font-bold text-sky-600/80 font-mono">{{ formatCurrency(actualTotal) }}</span>
          </div>

          <div v-if="order.paidAmount" class="flex justify-between items-center text-[8px] sm:text-[9px] relative z-10">
            <div class="text-gray-400 font-black uppercase tracking-widest opacity-80">
              <span class="font-black uppercase text-success-500/70">{{ $t('finance.paid') }}</span>
              <span class="text-[7px] uppercase font-black text-gray-300 dark:text-gray-600">
                ({{ getCurrencyCode() }})
              </span>
            </div>
            <span class="text-xs font-bold text-success-500/80 font-mono">{{ formatCurrency(order.paidAmount) }}</span>
          </div>

          <!-- <USeparator class="my-0.5 opacity-30" /> -->

          <!-- <div class="flex justify-between items-center pt-0.5 relative z-10">
            <div
              class="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 dark:text-gray-300">
              {{ $t('common.total') }}
              <span class="text-[7px] text-gray-400 font-black">
                ({{ getCurrencyCode() }})
              </span>
            </div>
            <div class="flex flex-col items-end">
              <span class="text-lg sm:text-xl font-black text-sky-600 leading-none tabular-nums tracking-tighter">
                {{ formatCurrency(actualTotal || orderedTotal) }}
              </span>
            </div>
          </div> -->
        </div>
      </div>
    </div>

    <!-- Sticky Footer Actions (Glassmorphism) -->
    <div v-if="order && ['draft', 'ordered', 'pending', 'receiving', 'completed'].includes(order.status)"
      class="sticky bottom-0 z-30 py-4 px-4 sm:px-6
                bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl
                border-t border-gray-100 dark:border-gray-800
                flex items-center justify-between gap-4 shrink-0 shadow-[0_-8px_30px_rgb(0,0,0,0.04)] dark:shadow-none">
      <!-- Total Info (Left) -->
      <div class="flex items-center gap-4">
        <div class="flex flex-col">
          <span class="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1.5 opacity-80">
            {{ $t('common.total') }}
            (<span class="text-[8px] text-gray-400 uppercase font-bold"> {{ getCurrencyCode() }}</span>)
          </span>
          <div class="flex items-baseline gap-1">
            <span class="text-md md:text-xl font-black text-primary leading-none tabular-nums tracking-tighter">
              {{ formatCurrency(actualTotal || orderedTotal) }}
            </span>
          </div>
        </div>

        <div v-if="isReceiving"
          class="hidden sm:flex items-center gap-2 text-warning-600 dark:text-warning-400 px-3 py-1 bg-warning-500/10 rounded-full border border-warning-500/20 active:scale-95 transition-transform">
          <UIcon name="i-lucide-alert-circle" class="size-3.5 animate-pulse" />
          <span class="text-[10px] font-black uppercase tracking-wider">{{ $t('inventory.receiving_mode') }}</span>
        </div>
      </div>

      <!-- Actions (Right) -->
      <div class="flex items-center gap-2 md:gap-3">
        <!-- Secondary Actions Dropdown -->
        <UDropdownMenu v-if="footerDropdownActions.length > 1" :items="[footerDropdownActions]"
          :ui="{ content: 'w-48' }">
          <UButton variant="soft" color="primary" :label="isReceiving ? $t('common.actions') : undefined"
            :icon="!isReceiving ? 'i-lucide-more-horizontal' : undefined"
            :trailing-icon="isReceiving ? 'i-lucide-arrow-up-right' : undefined" class="rounded-xl" />
        </UDropdownMenu>
        <template v-else-if="footerDropdownActions.length === 1">
          <UButton variant="ghost" :color="footerDropdownActions[0].color || 'neutral'"
            :icon="footerDropdownActions[0].icon" :label="footerDropdownActions[0].label" class="hidden md:flex"
            @click="footerDropdownActions[0].onSelect()" />
        </template>

        <!-- Primary Actions -->
        <UButton v-if="order.status === 'draft'" color="primary" variant="soft" :label="$t('common.confirm')"
          @click="showPlaceOrderModal = true" />

        <UButton v-if="order.status === 'ordered'" variant="soft" color="primary" icon="i-lucide-truck"
          :label="$t('common.start_receiving')" @click="showStartReceiveModal = true" />

        <UButton v-if="order.status === 'completed' && order.paymentStatus !== 'paid'" color="primary" variant="soft"
          icon="i-lucide-credit-card" :label="$t('finance.settlement')" @click="handleSettlement" />
      </div>
    </div>

    <!-- Modals -->
    <LazyBaseConfirmModal v-if="showPlaceOrderModal" v-model="showPlaceOrderModal" :title="$t('common.place_order')"
      :description="$t('common.place_order_confirm')" :cancel-label="$t('common.cancel')"
      :confirm-label="$t('common.confirm')" color="primary" :loading="loading.action" :dismissible="!loading.action" @confirm="handlePlaceOrder" />

    <LazyBaseConfirmModal v-if="showCancelModal" v-model="showCancelModal" :title="$t('common.cancel_order')"
      color="error" :cancel-label="$t('common.cancel')" :confirm-label="$t('inventory.confirm_cancel_order')"
      :loading="loading.action" :dismissible="!loading.action" @confirm="handleCancel">
      <template #body>
        <UTextarea v-model="cancelReason" :placeholder="$t('inventory.reason_for_cancellation')" class="w-full"
          v-format-text:first />
      </template>
    </LazyBaseConfirmModal>

    <LazyBaseConfirmModal v-if="showStartReceiveModal" v-model="showStartReceiveModal"
      :title="$t('common.start_receiving')" :description="$t('common.start_receiving_confirm')"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('common.confirm')" color="primary"
      :loading="loading.action" :dismissible="!loading.action" @confirm="handleStartReceive" />

    <LazyBaseResponsiveModal v-if="showCompleteModal" v-model="showCompleteModal" :title="$t('common.complete_order')"
      :description="$t('common.complete_order_confirm')" :loading="loading.action">
      <template #body>
        <InventoryPurchaseOrdersCompleteConfirmation ref="completeModalRef" :total-amount="actualTotal"
          :loading="loading.action" :has-unfilled-items="hasUnfilledItems" @confirm="handleComplete" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :disabled="loading.action" @click="showCompleteModal = false">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton color="primary" variant="soft" :loading="loading.action" @click="completeModalRef?.handleConfirm()">
          {{ $t('common.complete') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Quick Settlement Modal -->
    <LazyBaseResponsiveModal v-model="showTransactionModal" :title="$t('finance.settlement') || 'Settlement'"
      icon="i-lucide-circle-dollar-sign" :ui="{ content: 'max-w-xl' }" :loading="transactionLoading.create">
      <template #body>
        <div class="px-1 overflow-y-auto max-h-[80vh]">
          <LazyFinanceTransactionForm ref="transactionFormRef" mode="quick" :initial-data="transactionData"
            @submit="handleTransactionSubmit" />
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" :disabled="transactionLoading.create" @click="showTransactionModal = false" />
        <UButton color="primary" variant="soft" :label="$t('common.confirm')" :loading="transactionLoading.create"
          @click="() => transactionFormRef?.submit()" />
      </template>
    </LazyBaseResponsiveModal>

    <LazyBaseResponsiveModal v-if="showNoteModal" v-model="showNoteModal" :title="$t('common.note')"
      icon="i-lucide-sticky-note">
      <template #body>
        <div class="p-1">
          <UTextarea v-model="reconcileNote" :placeholder="$t('inventory.overall_notes')" :rows="3" class="w-full"
            v-format-text:first :readonly="!isReceiving" :variant="isReceiving ? 'soft' : 'none'" />
        </div>
      </template>
      <template #footer>
        <UButton block color="primary" variant="soft" @click="showNoteModal = false">
          {{ $t('common.confirm') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>

    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

    <!-- Scanner Slideover -->
    <LazyBaseResponsiveSlideover v-model="showScanner" :title="t('common.scan_code')">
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
          {{ t('common.close') }}
        </UButton>
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Payment History Modal -->
    <LazyBaseResponsiveModal v-model="showTransactionsModal" :title="$t('finance.payment_history')"
      icon="i-lucide-history" :ui="{ body: 'p-4' }">
      <template #body>
        <div class="space-y-3">
          <div v-for="tx in order.transactions" :key="tx._id"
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
                <div class="text-lg font-black text-sky-600 tabular-nums">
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
                <div v-if="tx?.bankingDetails?.qrCode" class="shrink-0">
                  <NuxtImg :src="getImage(tx?.bankingDetails?.qrCode)" width="128" height="128"
                    class="w-14 h-14 object-cover rounded-md border border-gray-100 dark:border-gray-800" />
                </div>
                <div class="flex flex-col flex-1 min-w-0">
                  <div class="flex items-center gap-1">
                    <UIcon name="i-lucide-building-2" class="w-3.5 h-3.5 shrink-0" />
                    <div class="text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate">
                      {{ tx.bankingDetails.bankName }}
                    </div>
                  </div>
                  <div class="flex items-center gap-1">
                    <UIcon name="i-lucide-credit-card" class="w-3.5 h-3.5 shrink-0" />
                    <div class="text-[11px] font-mono font-bold text-gray-700 dark:text-gray-200 tracking-wider">
                      {{ tx.bankingDetails.number }}
                    </div>
                  </div>
                  <div class="flex items-center gap-1">
                    <UIcon name="i-lucide-user" class="w-3.5 h-3.5 shrink-0" />
                    <div class="text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate">
                      {{ tx.bankingDetails.owner }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div v-if="tx.note"
              class="text-[11px] text-gray-500 border-t border-gray-100 dark:border-gray-800 pt-2 italic">
              {{ tx.note }}
            </div>
          </div>
          <div v-if="!order.transactions?.length" class="py-12 text-center text-gray-500">
            <UIcon name="i-lucide-info" class="size-8 mx-auto mb-2 opacity-20" />
            <p>{{ $t('common.no_data') }}</p>
          </div>
        </div>
      </template>
    </LazyBaseResponsiveModal>
  </div>

  <!-- Final v-else Case -->
  <div v-else class="text-center p-8 text-gray-500">
    {{ $t('common.no_data') }}
  </div>
</template>
