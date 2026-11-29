<script setup lang="ts">
definePageMeta({ layout: 'customer' })
const { t } = useI18n()
const {
  getOrderHistory,
  cancelOrder,
  loading
} = useCustomerOrder()
const { getLocalizedValue } = useContentLocale()
const { formatDateTime } = useDateTime()
const { formatCurrency } = useCurrency()
const localePath = useLocalePath()
const toast = useToast()
const { user } = useAuth()

const { getStatusOptions } = useAppStatus()

// State
const orders = ref<any[]>([])
const filter = reactive({
  status: null,
  paymentStatus: null
})
const showCancelModal = ref(false)
const showDetailSlideover = ref(false)
const orderToView = ref<any>(null)
const selectedOrder = ref<any>(null)
const cancelReason = ref('')

// GridList Columns
const columns = computed(() => [
  { key: 'code', label: t('common.code'), class: 'w-38 font-mono' },
  { key: 'items', label: t('products.items'), class: 'flex-[2]' },
  { key: 'status', label: t('common.status'), class: 'w-32' },
  { key: 'paymentStatus', label: t('common.payment'), class: 'w-32' },
  { key: 'total', label: t('common.total'), class: 'w-32 text-right' }
])

const statusOptions = computed(() => [
  { label: t('portal.all_statuses'), value: null },
  ...getStatusOptions('order_status')
])

const paymentStatusOptions = computed(() => [
  { label: t('common.all_payment'), value: null },
  ...getStatusOptions('payment_status')
])

const limit = ref(10)
const nextCursor = ref<string | null>(null)
const canLoadMore = computed(() => !!nextCursor.value)

const fetchOrders = async (isLoadMore = false) => {
  if (!user.value?.customer?._id && !user.value?.isRoot) return

  try {
    const params: any = {
      status: (filter.status && typeof filter.status === 'object' ? filter.status.value : filter.status) || undefined,
      paymentStatus: (filter.paymentStatus && typeof filter.paymentStatus === 'object' ? filter.paymentStatus.value : filter.paymentStatus) || undefined,
      limit: limit.value
    }

    if (isLoadMore && nextCursor.value) {
      params.cursor = nextCursor.value
    } else if (!isLoadMore) {
      // Reset if not loading more
      nextCursor.value = null
    }

    const response = await getOrderHistory(params)
    const newOrders = response.items || []

    if (isLoadMore) {
      orders.value = [...orders.value, ...newOrders]
    } else {
      orders.value = newOrders
    }

    nextCursor.value = response.nextCursor
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.message,
      color: 'error'
    })
  }
}

const onLoadMore = () => {
  if (canLoadMore.value && !loading.value) {
    fetchOrders(true)
  }
}

const viewOrder = (order: any) => {
  orderToView.value = order
  showDetailSlideover.value = true
}

const getOrderActions = (order: any) => {
  const actions = []

  actions.push({
    label: t('common.view_details'),
    icon: 'i-heroicons-eye',
    ui: { itemLeadingIcon: 'text-info' },
    onClick: () => navigateTo(localePath(`/customer/orders/${order._id}`))
  })

  if (order.orderStatus === 'pending') {
    actions.push({
      label: t('portal.cancel_order'),
      icon: 'i-heroicons-x-circle',
      ui: { itemLeadingIcon: 'text-error' },
      onClick: () => handleCancelOrder(order)
    })
  }

  return [actions]
}

const handleCancelOrder = (order: any) => {
  selectedOrder.value = order
  showCancelModal.value = true
}

const confirmCancelOrder = async () => {
  if (!selectedOrder.value) return

  try {
    await cancelOrder(selectedOrder.value._id, cancelReason.value)

    toast.add({
      title: t('common.success'),
      description: t('portal.order_cancelled'),
      color: 'success'
    })

    showCancelModal.value = false
    cancelReason.value = ''
    selectedOrder.value = null

    // Refresh orders
    await fetchOrders()
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.message,
      color: 'error'
    })
  }
}

// Lifecycle
onMounted(() => {
  if (user.value) {
    fetchOrders()
  }
})

watch([() => filter.status, () => filter.paymentStatus], () => {
  fetchOrders(false)
})

// Watch for user to load
watch(user, (val) => {
  if (val && orders.value.length === 0) {
    fetchOrders()
  }
})
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('portal.my_orders') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('portal.orders_description') }}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UPopover :ui="{ content: 'p-4 min-w-[250px]' }">
          <UButton icon="i-lucide-filter" color="primary" variant="soft" />
          <template #content>
            <div class="space-y-4">
              <UFormField :label="t('common.status')">
                <USelectMenu v-model="filter.status" :items="statusOptions" value-key="value" class="w-full"
                  :placeholder="t('common.status')"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>
              <UFormField :label="t('common.payment')">
                <USelectMenu v-model="filter.paymentStatus" :items="paymentStatusOptions" value-key="value"
                  class="w-full" :placeholder="t('common.payment')"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>
            </div>
          </template>
        </UPopover>

        <UButton icon="i-lucide-refresh-cw" variant="soft" color="secondary" @click="fetchOrders(false)"
          :loading="loading" />

        <UButton to="/customer/items" color="primary" variant="soft" icon="i-heroicons-shopping-bag"
          class="hidden md:flex">
          {{ $t('portal.start_shopping') }}
        </UButton>
      </div>
    </div>

    <div class="flex-1 flex flex-col min-h-0 relative">
      <UScrollArea class="flex-1" :ui="{ viewport: 'p-4 sm:p-6 pb-20' }">
        <!-- Quick Actions -->
        <div class="grid grid-cols-3 gap-2 sm:gap-6 mb-6">
          <UCard
            class="bg-primary-50 dark:bg-primary-950/20 border-primary-100 dark:border-primary-900 group cursor-pointer hover:shadow-md transition-all h-full"
            @click="navigateTo('/customer/items')">
            <div class="flex flex-col items-center gap-2 text-center p-2">
              <div class="flex p-2 bg-primary-500 rounded-lg text-white group-hover:scale-110 transition-transform">
                <UIcon name="i-heroicons-shopping-bag" class="text-xl" />
              </div>
              <h3 class="font-bold text-[10px] sm:text-sm text-primary-900 dark:text-primary-100 truncate w-full">
                {{ $t('portal.browse_items') }}
              </h3>
            </div>
          </UCard>

          <UCard
            class="bg-orange-50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900 group cursor-pointer hover:shadow-md transition-all h-full"
            @click="navigateTo('/customer/cart')">
            <div class="flex flex-col items-center gap-2 text-center p-2">
              <div class="flex p-2 bg-orange-500 rounded-lg text-white group-hover:scale-110 transition-transform">
                <UIcon name="i-heroicons-shopping-cart" class="text-xl" />
              </div>
              <h3 class="font-bold text-[10px] sm:text-sm text-orange-900 dark:text-orange-100 truncate w-full">
                {{ $t('portal.checkout_cart') }}
              </h3>
            </div>
          </UCard>

          <UCard
            class="bg-sky-50 dark:bg-sky-950/20 border-sky-100 dark:border-sky-900 group cursor-pointer hover:shadow-md transition-all h-full">
            <div class="flex flex-col items-center gap-2 text-center p-2">
              <div class="flex p-2 bg-sky-500 rounded-lg text-white group-hover:scale-110 transition-transform">
                <UIcon name="i-heroicons-chat-bubble-left-right" class="text-xl" />
              </div>
              <h3 class="font-bold text-[10px] sm:text-sm text-sky-900 dark:text-sky-100 truncate w-full">
                {{ $t('portal.support') }}
              </h3>
            </div>
          </UCard>
        </div>

        <!-- Orders Table -->
        <LazyGridList :items="orders" :columns="columns" :loading="loading" view-mode="list" storage-key="portal-orders"
          :action-options="getOrderActions" :can-load-more="canLoadMore" @load-more="onLoadMore" @click="viewOrder"
          gridCols="grid-cols-1">
          <!-- Mobile Card Content -->
          <template #mobile-content="{ item }">
            <div class="space-y-4">
              <div class="flex items-start justify-between">
                <div>
                  <p class="font-bold text-lg">
                    #{{ item.code || item._id.slice(-8).toUpperCase() }}
                  </p>
                  <p class="text-xs text-gray-400">{{ formatDateTime(item.createdAt) }}</p>
                </div>
                <LazySharedStatus type="order_status" :value="item.orderStatus" variant="subtle" size="sm" />
              </div>

              <div class="space-y-2">
                <div v-for="orderItem in item.items.slice(0, 2)" :key="orderItem.itemId" class="flex gap-3">
                  <div
                    class="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 shrink-0 overflow-hidden border border-gray-100 dark:border-gray-700">
                    <NuxtImg v-if="getImage(orderItem.thumbnail)" :src="getImage(orderItem.thumbnail)"
                      class="w-full h-full object-cover" width="40" height="40" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium truncate">{{ getLocalizedValue(orderItem.itemName) }}</p>
                    <p class="text-[10px] text-gray-500">
                      {{ orderItem.quantity }} x {{ formatCurrency(orderItem.price) }}
                    </p>
                  </div>
                </div>
                <p v-if="item.items.length > 2" class="text-[10px] text-gray-400 font-medium italic">
                  +{{ item.items.length - 2 }} {{ $t('portal.more_items') }}
                </p>
              </div>

              <div class="flex justify-between items-center pt-3 border-t border-gray-100 dark:border-gray-800">
                <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="soft" size="xs" />
                <div class="text-right">
                  <p class="text-[10px] text-gray-400 uppercase tracking-widest leading-none mb-1">
                    {{ $t('portal.total') }}
                  </p>
                  <p class="text-lg font-black text-primary-500 tabular-nums leading-none">
                    {{ formatCurrency(item.totalAmount) }}
                  </p>
                </div>
              </div>
            </div>
          </template>

          <template #code="{ item }">
            <div class="flex flex-col truncate">
              <span class="font-bold text-gray-900 dark:text-gray-100">#{{ item.code || item._id.slice(-8).toUpperCase()
              }}</span>
              <span class="text-[10px] text-gray-400">{{ formatDateTime(item.createdAt) }}</span>
            </div>
          </template>

          <template #items="{ item }">
            <div class="flex items-center gap-3">
              <div class="flex -space-x-2">
                <div v-for="orderItem in item.items.slice(0, 3)" :key="orderItem.itemId"
                  class="h-7 w-7 rounded-full ring-2 ring-white dark:ring-gray-900 bg-gray-100 dark:bg-gray-800 overflow-hidden">
                  <NuxtImg v-if="getImage(orderItem.thumbnail)" :src="getImage(orderItem.thumbnail)"
                    class="h-full w-full object-cover" />
                </div>
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-xs font-medium truncate">{{ getLocalizedValue(item.items[0]?.itemName) }}</p>
                <p v-if="item.items.length > 1" class="text-[10px] text-gray-400">
                  +{{ item.items.length - 1 }} {{ $t('portal.more_items') }}
                </p>
              </div>
            </div>
          </template>

          <template #status="{ item }">
            <LazySharedStatus type="order_status" :value="item.orderStatus" variant="subtle" size="sm" />
          </template>
          <template #paymentStatus="{ item }">
            <LazySharedStatus type="payment_status" :value="item.paymentStatus" variant="soft" size="sm" />
          </template>

          <template #total="{ item }">
            <span class="font-black text-primary-500">{{ formatCurrency(item.totalAmount) }}</span>
          </template>
        </LazyGridList>
      </UScrollArea>
    </div>

    <!-- Absolute Footer (Glassmorphism) -->
    <div
      class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
      <div class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
        <span>{{ orders.length }} {{ $t('common.records') }}</span>
        <div v-if="loading" class="flex items-center gap-1.5 text-primary-500">
          <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
          <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
        </div>
        <!-- <UButton icon="i-lucide-refresh-cw" variant="ghost" color="primary" @click="fetchOrders(false)"
          :loading="loading" class="md:hidden ml-1" /> -->
      </div>
      <div class="flex items-center pr-1">
        <UButton to="/customer/items" color="primary" variant="soft" icon="i-heroicons-shopping-bag"
          class="flex md:hidden" :label="$t('portal.start_shopping')" />
      </div>
    </div>
  </div>

  <!-- Cancel Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showCancelModal" :title="$t('portal.cancel_order')"
    :description="$t('portal.cancel_confirm')" color="error" :confirm-label="$t('portal.confirm_cancel')"
    :cancel-label="$t('common.cancel')" :loading="loading" @confirm="confirmCancelOrder">
    <template #body>
      <div class="p-4">
        <UFormField :label="$t('portal.cancel_reason')">
          <UTextarea v-model="cancelReason" :placeholder="$t('portal.cancel_reason_placeholder')" block />
        </UFormField>
      </div>
    </template>
  </LazyBaseConfirmModal>

  <!-- Order Detail Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetailSlideover" :title="$t('orders.order_details')">
    <template #body>
      <LazyCustomerOrdersDetails v-if="orderToView" :id="orderToView._id" />
    </template>
  </LazyBaseResponsiveSlideover>
</template>
