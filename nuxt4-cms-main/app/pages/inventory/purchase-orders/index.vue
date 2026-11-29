<script setup lang="ts">
import { useDebounceFn, useClipboard } from '@vueuse/core'

const { t } = useI18n()
const localePath = useLocalePath()
const { currentRights } = usePermission()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { orderStatusOptions, paymentStatusOptions } = useAppStatus()
const {
  orders,
  loading,
  canLoadMoreOrders,
  fetchOrders,
  deleteOrder,
  poNextCursor
} = useAdminInventory()

const { createTransaction, loading: transactionLoading } = useTransaction()
const { copy } = useClipboard()
const toast = useToast()

const onCopy = (text: string) => {
  copy(text)
  toast.add({ title: t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
}

// State
const filter = reactive({
  search: '',
  status: null,
  paymentStatus: null,
  supplierId: '',
  warehouseId: '',
  dateFrom: null,
  dateTo: null,
  sort: { createdAt: -1 } as Record<string, 1 | -1>
})

const itemsSelected = ref<Models.PurchaseOrder[]>([])
const showConfirmModal = ref(false)
const confirmId = ref<string | null>(null)
const viewMode = ref<'list' | 'grid'>('list')
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const showDetails = ref(false)
const selectedOrderId = ref<string | null>(null)

const showTransactionModal = ref(false)
const transactionData = ref<any>(null)
const transactionFormRef = ref()

const openDetails = (item: Models.PurchaseOrder) => {
  selectedOrderId.value = item._id
  showDetails.value = true
}

const loadList = async (reset = false) => {
  await fetchOrders({
    search: filter.search,
    status: filter.status,
    paymentStatus: filter.paymentStatus,
    supplierId: filter.supplierId,
    warehouseId: filter.warehouseId,
    dateFrom: filter.dateFrom,
    dateTo: filter.dateTo
    // sort handled by API default for now or add param
  }, reset)
}

// Columns
const columns = computed(() => [
  {
    key: 'code',
    label: t('common.code'),
    sortable: true,
    class: 'w-32 font-mono'
  },
  {
    key: 'supplierId',
    label: t('suppliers.title'),
    class: 'flex-1 min-w-[200px] w-auto',
    slot: 'supplier'
  },
  {
    key: 'warehouseId',
    label: t('warehouses.title'),
    class: 'hidden lg:flex w-39 text-left',
    slot: 'warehouse'
  },
  {
    key: 'totalAmount',
    label: t('common.total'),
    class: 'w-36 text-right',
    slot: 'amount'
  },
  {
    key: 'status',
    label: t('common.status'),
    class: 'w-30',
    slot: 'status'
  },
  {
    key: 'paymentStatus',
    label: t('common.payment'),
    class: 'w-30',
    slot: 'paymentStatus'
  },
  {
    key: 'createdAt',
    label: t('common.created_at'),
    class: 'hidden lg:flex w-22',
    slot: 'createdAt'
  }
])

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  loadList(true)
}, 500)

watch(() => filter.status, () => loadList(true))
watch(() => filter.paymentStatus, () => loadList(true))

// Actions
const confirmDelete = (item: Models.PurchaseOrder) => {
  if (item.status !== 'draft' && item.status !== 'cancelled') return
  confirmId.value = item._id
  showConfirmModal.value = true
}

const onExecuteDelete = async () => {
  if (!confirmId.value) return
  const success = await deleteOrder(confirmId.value)
  if (success) {
    showConfirmModal.value = false
    confirmId.value = null
  }
}

const openHistory = (item: Models.PurchaseOrder) => {
  historyId.value = item._id
  showHistory.value = true
}

const navigateToDetail = (id: string) => {
  navigateTo(localePath(`/inventory/purchase-orders/${id}`))
}

const statusOptions = computed(() => [
  { label: t('common.all'), value: null },
  ...orderStatusOptions.value.map(s => ({ label: s.label, value: s.value }))
])

const paymentOptions = computed(() => [
  { label: t('common.all'), value: null },
  ...paymentStatusOptions.value.map(s => ({ label: s.label, value: s.value }))
])

const getDropdownItems = (item: Models.PurchaseOrder) => {
  const groups: any[][] = []

  // Group 1: General
  const mainActions = [
    {
      label: t('common.details'),
      icon: 'i-lucide-eye',
      ui: { itemLeadingIcon: 'text-info' },
      onClick: () => openDetails(item)
    },
    {
      label: t('common.history'),
      icon: 'i-lucide-history',
      ui: { itemLeadingIcon: 'text-secondary' },
      onClick: () => openHistory(item)
    },
    {
      label: t('common.copy_code') || 'Copy Code',
      icon: 'i-lucide-copy',
      ui: { itemLeadingIcon: 'text-success' },
      onClick: () => onCopy(item.code || item._id)
    }
  ]
  groups.push(mainActions)

  // Group 2: Actions
  const orderActions: any[] = []
  if (item.status === 'draft' || item.status === 'cancelled') {
    orderActions.push({
      label: t('common.delete'),
      icon: 'i-lucide-trash',
      ui: { itemLeadingIcon: 'text-error' },
      click: () => confirmDelete(item)
    })
  }
  if (orderActions.length > 0) {
    groups.push(orderActions)
  }

  // Group 3: Finance Actions
  if (item.paymentStatus !== 'paid' && item.status !== 'cancelled') {
    groups.push([{
      label: t('finance.settlement') || 'Settlement',
      icon: 'i-lucide-circle-dollar-sign',
      ui: { itemLeadingIcon: 'text-primary' },
      onClick: () => handleSettlement(item)
    }])
  }

  return groups
}

const handleSettlement = (item: Models.PurchaseOrder) => {
  const supplier = item.supplierId
  const supplierId = typeof supplier === 'object' ? supplier?._id : supplier
  const supplierName = typeof supplier === 'object' ? supplier?.title : 'Supplier'

  transactionData.value = {
    amount: Math.max(0, (item.totalAmount || 0) - (item.paidAmount || 0)),
    type: 'out',
    category: 'purchase', // Default for PO
    referenceId: item._id,
    referenceCode: item.code,
    referenceModel: 'PurchaseOrder',
    partnerId: supplierId,
    partnerType: 'Supplier',
    partnerName: supplierName || 'Supplier',
    note: `${t('inventory.purchase_orders')}: ${item.code}`
  }
  showTransactionModal.value = true
}

const handleTransactionSubmit = async (data: any) => {
  const res = await createTransaction(data)
  if (res) {
    showTransactionModal.value = false
    loadList(true)
  }
}

onMounted(() => {
  loadList(true)
})
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('inventory.purchase_orders') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('inventory.import_orders') }}
          </div>
        </div>
      </div>
      <UPopover mode="hover">
        <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" />
        <template #content>
          <div class="p-4 w-80 space-y-3">
            <h4 class="font-medium text-sm border-b pb-2 mb-2">{{ $t('inventory.status_definitions') }}</h4>
            <div v-for="status in orderStatusOptions" :key="status.value" class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <UBadge :color="(status.color as any)" size="sm" variant="subtle">{{ status.label }}</UBadge>
                [<span class="text-xs text-gray-500 dark:text-gray-400">{{ status.value }}</span>]
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ status.description }}</p>
            </div>
          </div>
        </template>
      </UPopover>
    </div>
    <div class="flex gap-3">
      <UButton icon="i-lucide-plus" variant="soft" :to="localePath('/inventory/purchase-orders/create')"
        :label="$t('common.create')" class="hidden md:flex" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1 min-w-0"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.search?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="handleSearch('')" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('checkout.payment_status')">
            <USelect v-model="filter.paymentStatus" :items="paymentOptions" label-key="label" value-key="value"
              class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.status" :items="statusOptions" label-key="label" value-key="value"
              class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="orders" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-po-view-mode" selectable
      gridCols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      :has-more="canLoadMoreOrders" @load-more="loadList" @refresh="loadList(true)" @click="openDetails">
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
      <!-- Custom Slots -->
      <template #code="{ item }">
        <div class="flex items-center gap-1 group">
          <span class="text-xs font-mono">{{ item.code || item._id }}</span>
          <UTooltip :text="t('common.copy')">
            <UButton icon="i-lucide-copy" color="neutral" variant="ghost" size="xs"
              class="opacity-0 group-hover:opacity-100 transition-opacity"
              @click.stop="onCopy(item.code || item._id)" />
          </UTooltip>
        </div>
      </template>

      <template #supplier="{ item }">
        <div class="flex items-center gap-1">
          <span class="text-xs font-medium truncate">{{ item.supplierId?.title || 'N/A' }}</span>
          <span class="text-xs font-mono text-gray-500">{{ item.supplierId?.code }}</span>
        </div>
      </template>

      <template #warehouse="{ item }">
        <span class="text-xs">{{ item.warehouseId?.title || 'N/A' }}</span>
      </template>

      <template #amount="{ item }">
        <span class="text-xs font-medium text-sky-600">{{ formatCurrency(item.totalAmount || 0) }}</span>
      </template>

      <template #status="{ item }">
        <LazySharedStatus type="purchase_order_status" :value="item.status" variant="subtle" size="sm" />
      </template>

      <template #paymentStatus="{ item }">
        <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="subtle" size="sm" />
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile Content (Simplified) -->
      <template #mobile-content="{ item }">
        <div class="grid grid-cols-2 gap-3" @click="openDetails(item)">
          <div class="min-w-0">
            <div class="text-sm text-gray-700 dark:text-gray-300">
              {{ item.supplierId?.title || 'N/A' }}
            </div>
            <span class="text-xs font-mono text-gray-500">{{ item.supplierId?.code }}</span>
          </div>
          <!-- <div class="flex flex-col items-end gap-1">
            <span class="text-sm font-mono font-medium">{{ item.code || item._id }}</span>
            <div class="flex gap-1 items-center">
              <LazySharedStatus type="purchase_order_status" :value="item.status" variant="subtle" size="sm" />
              <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="subtle" size="sm" />
            </div>
          </div> -->
        </div>
        <div class="flex flex-wrap justify-between gap-1 pb-1">
          <div class="text-sm font-medium flex gap-1">
            <span class="text-gray-500 dark:text-gray-400">{{ $t('common.total') }}:</span>
            <span class="text-sky-600">{{ formatCurrency(item.totalAmount || 0) }}</span>
          </div>
          <span class="text-xs text-gray-400 flex items-center gap-1">
            {{ formatDate(item.createdAt) }}
            <UIcon name="i-lucide-calendar" class="w-3 h-3" />
          </span>
        </div>
        <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
          <LazySharedStatus type="purchase_order_status" :value="item.status" variant="subtle" size="sm" />
          <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="subtle" size="sm" />
        </div>
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ orders.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMoreOrders && orders.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft"
        :to="localePath('/inventory/purchase-orders/create')" :label="$t('common.create')"
        class="w-full sm:w-auto justify-center px-6 md:hidden" />
    </div>
  </div>

  <!-- Confirm Modal -->
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t('common.delete')"
    :confirm-label="$t('common.delete')" :cancel-label="$t('common.cancel')" color="error" @confirm="onExecuteDelete"
    @cancel="itemsSelected = []" />

  <!-- History Modal -->
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :items="orders.find(o => o._id === historyId)?.history || []"
    :url="`/api/inventory/purchase-orders/${historyId}/history`" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('common.details')"
    :ui="{ content: 'sm:max-w-4xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
    <template #content>
      <InventoryPurchaseOrdersOrderDetails v-if="selectedOrderId" :id="selectedOrderId" @close="showDetails = false"
        @updated="loadList(true)" />
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Quick Settlement Modal -->
  <LazyBaseResponsiveModal v-model="showTransactionModal" :title="t('finance.settlement') || 'Settlement'"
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
</template>
