<script setup lang="ts">
import { useDebounceFn, useClipboard } from '@vueuse/core'
const { currentRights } = usePermission()
const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const localePath = useLocalePath()
const { getStatusOptions } = useAppStatus()
const { copy } = useClipboard()
const toast = useToast()

const { setDuplicateData } = useDuplicateData()

const onCopy = (text: string) => {
  copy(text)
  toast.add({ title: $t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
}

const {
  orders,
  loading,
  canLoadMore,
  fetchOrders,
  confirmOrder,
  shipOrder,
  cancelOrder,
  completeOrder,
  updateOrder
} = useAdminOrder()

const { createTransaction, loading: transactionLoading } = useTransaction()

// State
const filter = reactive({
  q: '',
  status: null, // 'processing', // null, // All
  paymentStatus: null
})
const sorting = ref([{ id: 'createdAt', desc: true }])
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])
const showConfirmModal = ref(false)
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const actionType = ref<'trash' | 'restore' | 'delete' | 'confirm' | 'cancel' | 'ship' | 'complete'>('delete')
const showOrderDetail = ref(false)
const selectedOrder = ref<Models.Order>(undefined)
const completeModalRef = ref()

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
  const count = itemsSelected.value?.length || 0
  const firstItem = itemsSelected.value?.[0]

  const configMap: Record<string, { color: string, icon: string }> = {
    confirm: { color: 'primary', icon: 'i-lucide-check-circle' },
    ship: { color: 'primary', icon: 'i-lucide-truck' },
    complete: { color: 'success', icon: 'i-lucide-check-circle' },
    cancel: { color: 'error', icon: 'i-lucide-x-circle' },
    restore: { color: 'warning', icon: 'i-lucide-rotate-ccw' },
    trash: { color: 'error', icon: 'i-lucide-trash' },
    delete: { color: 'error', icon: 'i-lucide-trash-2' }
  }

  const { color, icon } = configMap[type] || { color: 'neutral', icon: 'i-lucide-info' }

  return {
    title: $t(`confirm.${type}_title`),
    description: count > 1
      ? $t(`confirm.${type}_desc_count`, [count])
      : $t(`confirm.${type}_desc_name`, [firstItem?.code || '']),
    confirmLabel: $t(`confirm.${type}_action`),
    color: color as any,
    icon
  }
})

// Options
const orderStatusOptions = computed(() => [
  { label: $t('common.all_status'), value: null },
  ...getStatusOptions('order_status')
])
const paymentStatusOptions = computed(() => [
  { label: $t('common.all_payment'), value: null },
  ...getStatusOptions('payment_status')
])

// Debounce Search
const handleSearch = useDebounceFn((search: string) => {
  filter.q = search
}, 500)

// Data Fetching
const fetchParams = computed(() => ({
  q: filter.q,
  status: filter.status || undefined,
  paymentStatus: filter.paymentStatus || undefined,
  sort: sorting.value?.[0] ? { [sorting.value[0].id]: sorting.value[0].desc ? -1 : 1 } : undefined
}))

const initData = () => {
  fetchOrders(fetchParams.value, true)
  itemsSelected.value = []
}

// Load More
const onLoadMore = () => {
  if (canLoadMore.value && !loading.value.list) {
    fetchOrders(fetchParams.value)
  }
}

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = sorting.value.find(s => s.id === col.key)
  if (currentSort) {
    sorting.value = [{ id: col.key, desc: !currentSort.desc }]
  } else {
    sorting.value = [{ id: col.key, desc: true }]
  }
}

watch([filter, sorting], () => {
  initData()
}, { deep: true })

onMounted(() => {
  initData()
})

// Actions
const confirmAction = (type: typeof actionType.value, items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const handleBulkAction = (type: typeof actionType.value) => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return

  // Single item complete uses detailed modal
  if (actionType.value === 'complete' && itemsSelected.value.length === 1) {
    if (completeModalRef.value?.handleConfirm) {
      completeModalRef.value.handleConfirm()
      return
    }
  }

  const ids = itemsSelected.value.map(i => i._id)
  let success = false

  if (actionType.value === 'confirm') {
    for (const id of ids) await confirmOrder(id)
    success = true
  } else if (actionType.value === 'cancel' || actionType.value === 'delete') {
    for (const id of ids) await cancelOrder(id)
    success = true
  } else if (actionType.value === 'ship') {
    for (const id of ids) await shipOrder(id)
    success = true
  } else if (actionType.value === 'complete') {
    for (const id of ids) await completeOrder(id)
    success = true
  }

  if (success) {
    showConfirmModal.value = false
    itemsSelected.value = []
    initData()
  }
}

const onConfirmComplete = async (payload: any) => {
  if (!itemsSelected.value.length) return
  const id = itemsSelected.value[0]._id
  const res = await completeOrder(id, payload)
  if (res) {
    showConfirmModal.value = false
    itemsSelected.value = []
    initData()
  }
}

const handleStatusAction = async (action: 'confirm' | 'cancel' | 'ship' | 'complete', item: any) => {
  if (action === 'confirm' || action === 'cancel' || action === 'ship' || action === 'complete') {
    confirmAction(action, item)
  }
}

const openHistory = (row: any) => {
  historyId.value = row._id
  showHistory.value = true
}

const getUser = (userOrId: string | Models.User | undefined | null) => {
  return (typeof userOrId === 'object') ? userOrId : undefined
}

const openDetails = (item: any) => {
  selectedOrder.value = item
  showOrderDetail.value = true
}

const handleSettlement = (item: Models.Order) => {
  const customer = item.customerId
  const customerId = typeof customer === 'object' ? customer?._id : customer
  const customerName = (typeof customer === 'object' && typeof customer.userId === 'object')
    ? customer.userId?.profile?.fullName
    : item.shippingAddress?.fullName || 'Customer'

  transactionData.value = {
    amount: Math.max(0, (item.totalAmount || 0) - (item.paidAmount || 0)),
    type: 'in',
    category: 'sale', // Default for Order
    referenceId: item._id,
    referenceCode: item.code,
    referenceModel: 'Order',
    partnerId: customerId,
    partnerType: 'Customer',
    partnerName: customerName || 'Customer',
    note: `${$t('orders.title')}: ${item.code || item._id}`
  }
  showTransactionModal.value = true
}

const handleTransactionSubmit = async (data: any) => {
  const res = await createTransaction(data)
  if (res) {
    showTransactionModal.value = false
    initData()
  }
}

// Resource actions
const getDropdownItems = (item: any) => {
  const groups: any[][] = []

  // Group 1: General (View & History)
  const mainActions = [
    {
      label: $t('common.details'),
      icon: 'i-lucide-eye',
      ui: { itemLeadingIcon: 'text-info' },
      onClick: () => openDetails(item)
    }
  ]
  if (currentRights.value.history) {
    mainActions.push({
      label: $t('common.history'),
      icon: 'i-lucide-history',
      ui: { itemLeadingIcon: 'text-secondary' },
      onClick: () => openHistory(item)
    })
  }
  mainActions.push({
    label: $t('common.copy_code') || 'Copy Code',
    icon: 'i-lucide-copy',
    ui: { itemLeadingIcon: 'text-success' },
    onClick: () => onCopy(item.code || item._id)
  })
  if (currentRights.value.create) {
    mainActions.push({
      label: $t('common.duplicate'),
      icon: 'i-lucide-copy-plus',
      ui: { itemLeadingIcon: 'text-primary' },
      onClick: () => {
        setDuplicateData(item)
        navigateTo(localePath('/commerce/orders/create'))
      }
    })
  }
  groups.push(mainActions)

  const orderActions: any[] = []

  // Group 2: Status Updates (mapped to 'edit')
  if (currentRights.value.edit) {
    if (item.orderStatus === 'pending') {
      orderActions.push({
        label: $t('orders.confirm'),
        icon: 'i-lucide-check-circle',
        color: 'primary' as const,
        ui: { itemLeadingIcon: 'text-primary' },
        onClick: () => handleStatusAction('confirm', item)
      })
    }
    if (item.orderStatus === 'processing') {
      orderActions.push({
        label: $t('orders.ship'),
        icon: 'i-lucide-truck',
        color: 'primary' as const,
        ui: { itemLeadingIcon: 'text-primary' },
        onClick: () => handleStatusAction('ship', item)
      })
    }
    if (item.orderStatus === 'shipped') {
      orderActions.push({
        label: $t('orders.complete'),
        icon: 'i-lucide-check-circle',
        color: 'success' as const,
        ui: { itemLeadingIcon: 'text-success' },
        onClick: () => handleStatusAction('complete', item)
      })
    }
  }

  // Group 3: Cancel Order (mapped to 'delete')
  if (currentRights.value.delete) {
    if (['pending', 'processing'].includes(item.orderStatus)) {
      orderActions.push({
        label: $t('orders.cancel'),
        icon: 'i-lucide-x-circle',
        color: 'error' as const,
        ui: { itemLeadingIcon: 'text-error' },
        onClick: () => handleStatusAction('cancel', item)
      })
    }
  }

  if (orderActions.length > 0) {
    groups.push(orderActions)
  }

  // Group 4: Finance Actions
  if (item.paymentStatus !== 'paid' && item.orderStatus !== 'cancelled') {
    groups.push([{
      label: $t('finance.settlement') || 'Settlement',
      icon: 'i-lucide-circle-dollar-sign',
      ui: { itemLeadingIcon: 'text-primary' },
      onClick: () => handleSettlement(item)
    }])
  }

  return groups
}

const columns = computed(() => [
  {
    key: 'code',
    label: $t('common.code'),
    sortable: true,
    class: 'w-50 font-mono'
  },
  {
    key: 'customerId',
    label: $t('common.customer'),
    sortable: false,
    class: 'min-w-[180px]'
  },
  {
    key: 'totalAmount',
    label: $t('common.total'),
    sortable: true,
    class: 'w-32 text-right'
  },
  {
    key: 'orderStatus',
    label: $t('common.status'),
    sortable: true,
    class: 'w-32'
  },
  {
    key: 'paymentStatus',
    label: $t('common.payment'),
    sortable: true,
    class: 'w-32'
  },
  {
    key: 'userId',
    label: $t('common.created_by'),
    sortable: false,
    class: 'w-40'
  },
  {
    key: 'createdAt',
    label: $t('common.created_at'),
    sortable: true,
    class: 'w-22 hidden lg:block'
  }
])
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2">
      <!-- <h1 class="text-2xl font-bold">{{ $t('orders.title') }}</h1> -->
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('orders.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('orders.description') }}
          </div>
        </div>
      </div>
      <UPopover mode="hover">
        <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" />
        <template #content>
          <div class="p-4 w-80 space-y-3">
            <h4 class="font-medium text-sm border-b pb-2 mb-2">{{ $t('inventory.status_definitions') }}</h4>
            <div v-for="status in getStatusOptions('order_status')" :key="status.value" class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <UBadge :color="(status.color as any)" size="sm" variant="subtle">{{ status.label }}</UBadge>
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ status.value }}</span>
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ status.description }}</p>
            </div>
          </div>
        </template>
      </UPopover>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x-circle" :label="$t('orders.cancel')"
            @click="handleBulkAction('cancel')">
          </UButton>
        </UChip>
        <UChip v-if="currentRights.edit" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="primary" variant="soft" icon="i-lucide-check-circle" :label="$t('common.confirm')"
            @click="handleBulkAction('confirm')">
          </UButton>
        </UChip>
      </template>
      <UButton v-if="currentRights.create" :to="localePath('/commerce/orders/create')" icon="i-lucide-plus"
        variant="soft" :disabled="loading.list" :label="`${$t('common.create')}`">
      </UButton>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput :model-value="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:model-value="handleSearch">
      <template v-if="filter.q?.length" #trailing>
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
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.status" :items="orderStatusOptions" class="w-full" />
          </UFormField>
          <UFormField :label="$t('orders.payment_status')">
            <USelect v-model="filter.paymentStatus" :items="paymentStatusOptions" class="w-full" />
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
      v-model:view-mode="viewMode" storage-key="admin-orders-list-view-mode" selectable
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @click="openDetails">
      <!-- Custom Slots -->
      <template #code="{ item }">
        <div class="flex items-center justify-between gap-1">
          <span class="text-sm font-bold text-primary hover:underline cursor-pointer font-mono"
            @click="openDetails(item)">
            {{ item.code || item._id.slice(-8).toUpperCase() }}
          </span>
          <span class="flex items-center gap-1">
            [
            <UIcon name="i-lucide-package" class="size-3 text-secondary" />
            <span class="text-gray-600 dark:text-gray-300">{{ item.items.length }}]</span>
          </span>
        </div>
      </template>

      <template #customerId="{ item }">
        <div class="flex items-center gap-2.5">
          <UAvatar :src="getImage(getUser(item.customerId?.userId)?.profile?.avatar)"
            :alt="getUser(item.customerId?.userId)?.profile?.fullName || item.shippingAddress?.fullName || 'Guest'"
            size="sm" class="ring-1 ring-gray-100 dark:ring-gray-800"
            @click.stop="openPreviewModal(getUser(item.customerId?.userId)?.profile?.avatar)" />
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-semibold truncate">
              {{ getUser(item.customerId?.userId)?.profile?.fullName || item.shippingAddress?.fullName || 'Guest' }}
            </span>
            <span v-if="item.customerId?.code" class="text-[9px] text-gray-400 font-mono">
              {{ item.customerId.code }}
            </span>
          </div>
        </div>
      </template>

      <template #userId="{ item }">
        <div class="flex items-center gap-2">
          <UAvatar :src="getImage(getUser(item.userId)?.profile?.avatar)"
            :alt="getUser(item.userId)?.profile?.fullName || 'System'" size="sm"
            class="ring-1 ring-primary-50 dark:ring-primary-900/30" />
          <div class="flex flex-col min-w-0">
            <span class="text-xs truncate font-medium">
              {{ getUser(item.userId)?.profile?.fullName || getUser(item.userId)?.username || item.userId || 'System' }}
            </span>
            <span class="text-[9px] text-gray-400 font-mono">
              {{ item.channel || 'admin' }}
            </span>
          </div>
        </div>
      </template>

      <template #totalAmount="{ item }">
        <span class="text-xs font-bold text-sky-600">
          {{ formatCurrency(item.totalAmount) }}
        </span>
      </template>

      <template #orderStatus="{ item }">
        <LazySharedStatus type="order_status" :value="item.orderStatus" variant="subtle" size="sm" />
      </template>

      <template #paymentStatus="{ item }">
        <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="soft" size="sm" />
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Grid Item (Desktop Card) -->
      <template #item="{ item }">
        <div
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full">
          <div class="flex items-start justify-between mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <UAvatar :src="getImage(getUser(item.customerId?.userId)?.profile?.avatar)"
                :alt="getUser(item.customerId?.userId)?.profile?.fullName || item.shippingAddress?.fullName" size="lg"
                class="ring-2 ring-gray-50 dark:ring-gray-800 group-hover:ring-primary-100 dark:group-hover:ring-primary-900 transition-all"
                @click.stop="openPreviewModal(getUser(item.customerId?.userId)?.profile?.avatar)" />
              <div class="flex flex-col min-w-0">
                <h3 class="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {{ getUser(item.customerId?.userId)?.profile?.fullName || item.shippingAddress?.fullName || 'Guest' }}
                </h3>
                <span class="text-[10px] font-mono text-gray-500 truncate">
                  {{ item.code || item._id.slice(-8).toUpperCase() }}
                </span>
              </div>
            </div>
            <LazySharedStatus type="order_status" :value="item.orderStatus" hide-label variant="subtle" size="sm" />
          </div>

          <div class="flex-1 space-y-3">
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('common.total') }}</span>
              <span class="font-bold text-sky-600 text-base">{{ formatCurrency(item.totalAmount) }}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-[10px] text-gray-400 uppercase tracking-tighter">{{ $t('common.payment') }}</span>
              <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="soft" size="xs" />
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-gray-50 dark:border-gray-800 mt-4">
            <div class="flex items-center gap-1.5">
              <UAvatar :src="getImage(getUser(item.userId)?.profile?.avatar)" size="2xs" />
              <span class="text-[10px] text-gray-400 capitalize">
                {{ getUser(item.userId)?.username || item.userId || 'admin' }} • {{ formatDate(item.createdAt) }}
              </span>
            </div>
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <UButton icon="i-lucide-eye" variant="ghost" color="neutral" size="xs" @click="openDetails(item)" />
              <UButton v-if="item.orderStatus === 'pending'" icon="i-lucide-check-circle" variant="ghost"
                color="primary" size="xs" @click="handleStatusAction('confirm', item)" />
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile/Grid Context -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <div class="flex flex-col min-w-0">
                <span class="text-sm font-bold text-primary hover:underline cursor-pointer font-mono truncate"
                  @click="openDetails(item)">
                  {{ item.code || item._id.slice(-8).toUpperCase() }}
                </span>
                <div class="flex items-center gap-1 text-[9px]">
                  <span class="text-gray-500 truncate">
                    {{ $t('common.customer') }}:
                  </span>
                  <span class="text-gray-300 truncate">
                    {{ getUser(item.customerId?.userId)?.profile?.fullName || item.shippingAddress?.fullName || 'Guest'
                    }}
                  </span>
                </div>

                <div class="flex items-center gap-1 text-[9px]">
                  <span class="text-gray-500 truncate">
                    {{ $t('common.created_by') }}:
                  </span>
                  <span>{{ getUser(item.userId)?.profile?.fullName || getUser(item.userId)?.username || item.userId ||
                    'admin' }}</span>
                </div>
              </div>
            </div>
            <LazySharedStatus type="order_status" :value="item.orderStatus" variant="subtle" size="sm" />
          </div>

          <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('common.total') }}</span>
              <span class="text-sm font-bold text-sky-600">{{ formatCurrency(item.totalAmount) }}</span>
            </div>
            <div class="flex items-end flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('common.payment') }}</span>
              <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="soft" size="xs" />
            </div>
          </div>

          <div class="flex items-center justify-between">
            <div class="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
              <UIcon name="i-lucide-package" class="size-3 text-secondary" />
              <span v-if="item.items?.length">{{ item.items.length }} {{ $t('products.items') }}</span>
            </div>
            <span class="text-xs text-gray-400 flex items-center gap-1">
              {{ formatDate(item.createdAt) }}
              <UIcon name="i-lucide-calendar" class="w-3 h-3" />
            </span>
          </div>
        </div>
      </template>

      <template #swipe-actions="{ item, close }">
        <UButton color="primary" variant="soft" square icon="i-lucide-eye" class="h-full rounded-none"
          @click="() => { openDetails(item); close() }" />
        <UButton v-if="currentRights.edit && item.orderStatus === 'pending'" color="primary" variant="soft" square
          icon="i-lucide-check-circle" class="h-full rounded-none"
          @click="() => { handleStatusAction('confirm', item); close() }" />
        <UButton v-if="currentRights.edit && item.orderStatus === 'shipped'" color="success" variant="soft" square
          icon="i-lucide-check-circle" class="h-full rounded-none"
          @click="() => { handleStatusAction('complete', item); close() }" />
        <UButton v-if="currentRights.delete && ['pending', 'processing'].includes(item.orderStatus)" color="error"
          variant="soft" square icon="i-lucide-x-circle" class="h-full rounded-none"
          @click="() => { confirmAction('cancel', item); close() }" />
      </template>
      <template #last-item>
        <div class="pb-12 md:pb-8" />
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
      <div v-else-if="!canLoadMore && orders.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-3 md:hidden">
      <!-- <template v-if="itemsSelected.length">
        <UChip v-if="currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x-circle" size="sm" :label="$t('common.cancel')"
            @click="handleBulkAction('cancel')" />
        </UChip>
        <UChip v-if="currentRights.edit" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="primary" variant="soft" icon="i-lucide-check-circle" size="sm" :label="$t('common.confirm')"
            @click="handleBulkAction('confirm')" />
        </UChip>
      </template> -->
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        :to="localePath('/commerce/orders/create')" :disabled="loading.list" class="w-full sm:w-auto justify-center" />
    </div>
  </div>

  <!-- Modals -->
  <!-- Complete Confirmation Modal (Direct Action) -->
  <LazyBaseResponsiveModal v-if="actionType === 'complete' && itemsSelected.length === 1" v-model="showConfirmModal"
    :title="confirmConfig.title" :description="confirmConfig.description" :color="confirmConfig.color"
    :icon="confirmConfig.icon">
    <template #body>
      <LazyCommerceOrdersCompleteConfirmation ref="completeModalRef" :total-amount="itemsSelected[0].totalAmount"
        :paid-amount="itemsSelected[0].paidAmount" :initial-payment="itemsSelected[0].payment"
        @confirm="onConfirmComplete" />
    </template>

    <template #footer>
      <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showConfirmModal = false" />
      <UButton :color="(confirmConfig.color as any)" variant="soft" :label="confirmConfig.confirmLabel"
        :loading="loading.action" @click="onExecuteAction" />
    </template>
  </LazyBaseResponsiveModal>

  <LazyBaseConfirmModal v-else v-model="showConfirmModal" :title="confirmConfig.title"
    :description="confirmConfig.description" :cancel-label="$t('common.cancel')"
    :confirm-label="confirmConfig.confirmLabel" :color="confirmConfig.color" :icon="confirmConfig.icon"
    :loading="loading.action" @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/commerce/orders/${historyId}/history`" />

  <!-- :title="selectedOrderId ? `#${selectedOrderId.slice(-8).toUpperCase()}` : $t('orders.title')" -->
  <LazyBaseResponsiveSlideover v-model="showOrderDetail"
    :ui="{ content: 'w-screen sm:max-w-2xl', body: 'p-0 overflow-y-auto' }"
    :title="selectedOrder ? selectedOrder?.code : $t('orders.title')" :description="$t('orders.order_details')">
    <template #content>
      <CommerceOrdersDetails v-if="selectedOrder" :id="selectedOrder._id" is-slideover @close="showOrderDetail = false"
        @updated="initData" />
    </template>
  </LazyBaseResponsiveSlideover>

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
</template>
