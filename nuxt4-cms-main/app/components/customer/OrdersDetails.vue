<script setup lang="ts">
const props = defineProps<{
  id: string
}>()

const { getOrderDetail, cancelOrder, loading } = useCustomerOrder()
const { getLocalizedValue } = useContentLocale()
const { formatDate, formatDateTime } = useDateTime()
const { formatCurrency, getCurrencyCode } = useCurrency()

const order = ref<any>(null)
const showCancelModal = ref(false)
const showInvoiceModal = ref(false)
const cancelReason = ref('')
const orderStatuses = ['pending', 'processing', 'shipped', 'completed']

const fetchDetail = async () => {
  try {
    order.value = await getOrderDetail(props.id)
  } catch (error: any) {
    console.error('Failed to fetch order detail:', error)
  }
}

onMounted(() => {
  fetchDetail()
})

watch(() => props.id, () => {
  fetchDetail()
})

const handleCancel = async () => {
  if (!order.value) return
  try {
    await cancelOrder(order.value._id, cancelReason.value)
    showCancelModal.value = false
    await fetchDetail()
  } catch (error: any) {
    // Error handled by composable toast
  }
}

const previewModal = ref({
  visible: false,
  image: null
})

const openPreview = (image: any) => {
  if (!image) return
  previewModal.value.image = image
  previewModal.value.visible = true
}
</script>

<template>
  <div
    class="flex flex-col h-full bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden relative">
    <!-- Loading State -->
    <div v-if="loading && !order" class="p-8 space-y-6">
      <div class="flex justify-between">
        <USkeleton class="h-8 w-48" />
        <USkeleton class="h-8 w-24" />
      </div>
      <USkeleton class="h-32 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Content -->
    <div v-else-if="order" class="flex flex-col h-full">
      <!-- Header -->
      <div
        class="p-6 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4 bg-gray-50/50 dark:bg-gray-800/20">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <h2 class="text-xl font-bold font-mono tracking-tight uppercase">
              #{{ order.code || order._id.slice(-8).toUpperCase() }}
            </h2>
            <LazySharedStatus type="order_status" :value="order.orderStatus" variant="soft" size="sm" />
          </div>
          <p class="text-sm text-gray-500">
            {{ formatDate(order.createdAt) }} • {{ formatDateTime(order.createdAt).split(' ')[1] }}
          </p>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8 pb-32">
        <!-- Status Bar -->
        <div class="relative py-4 hidden md:block">
          <div class="absolute top-9 left-11 right-9 h-1 -translate-y-1/2">
            <!-- Background Track -->
            <div class="w-full h-full bg-gray-100 dark:bg-gray-800 rounded-full"></div>

            <!-- Progress Track -->
            <div class="absolute top-0 left-0 h-full bg-primary-500 transition-all duration-500 rounded-full"
              :style="{ width: `${(Math.max(0, orderStatuses.indexOf(order.orderStatus)) / (orderStatuses.length - 1)) * 100}%` }">
            </div>
          </div>

          <div class="relative z-10 flex justify-between items-center px-4">
            <div v-for="(s, index) in orderStatuses" :key="s" class="flex flex-col items-center gap-2">
              <div :class="[
                'w-10 h-10 rounded-full flex items-center justify-center border-4 shadow-sm transition-all duration-300',
                order.orderStatus === s ? 'bg-primary-500 border-primary-200 text-white scale-110 z-20' :
                  (order.orderStatus === 'completed' || orderStatuses.indexOf(order.orderStatus) > index || order.history?.some((h: any) => h.action === s || (s === 'pending' && h.action === 'create')))
                    ? 'bg-primary-500 border-primary-100 text-white'
                    : 'bg-gray-200 dark:bg-gray-700 border-white dark:border-gray-900 text-gray-400'
              ]">
                <UIcon
                  :name="s === 'pending' ? 'i-lucide-clock' : s === 'processing' ? 'i-lucide-settings' : s === 'shipped' ? 'i-lucide-truck' : 'i-lucide-check-circle'"
                  class="w-5 h-5" />
              </div>
              <span class="text-[10px] font-bold uppercase tracking-widest transition-colors"
                :class="(order.orderStatus === s || orderStatuses.indexOf(order.orderStatus) >= index) ? 'text-primary-600' : 'text-gray-400'">
                {{ $t('portal.status_' + s) }}
              </span>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <!-- Delivery Info -->
          <div class="space-y-4">
            <h3 class="text-sm font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <UIcon name="i-heroicons-truck" class="w-4 h-4" />
              {{ $t('checkout.shipping_address') }}
            </h3>
            <div
              class="bg-gray-50 dark:bg-gray-800/40 p-4 rounded-xl border border-gray-100 dark:border-gray-800 space-y-2">
              <p class="font-bold text-gray-900 dark:text-gray-100">{{ order.shippingAddress?.fullName }}</p>
              <p class="text-sm text-primary-500 font-mono">{{ order.shippingAddress?.phone }}</p>
              <p class="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                {{ order.shippingAddress?.street }}<br />
                {{ order.shippingAddress?.ward ? order.shippingAddress?.ward + ', ' : '' }}{{
                  order.shippingAddress?.district ? order.shippingAddress?.district + ', ' : '' }}<br />
                {{ order.shippingAddress?.city }}, {{ order.shippingAddress?.country }}
              </p>
            </div>
          </div>

          <!-- Payment Info -->
          <div class="space-y-4">
            <h3 class="text-sm font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <UIcon name="i-heroicons-credit-card" class="w-4 h-4" />
              {{ $t('common.payment') }}
            </h3>
            <div
              class="bg-gray-50 dark:bg-gray-800/40 p-4 rounded-xl border border-gray-100 dark:border-gray-800 space-y-3">
              <div class="flex justify-between items-center">
                <span class="text-sm text-gray-500">{{ $t('checkout.payment_method') }}</span>
                <UBadge :label="$t('payments.' + order.paymentMethod)" color="primary" variant="soft" />
              </div>
              <div class="flex justify-between items-center">
                <span class="text-sm text-gray-500">{{ $t('common.status') }}</span>
                <LazySharedStatus type="payment_status" :value="order.paymentStatus" variant="subtle" size="xs" />
              </div>

              <!-- Admin Banking Details if any -->
              <div v-if="order.bankingDetails && order.paymentMethod === 'banking'"
                class="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 space-y-3">
                <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  {{ $t('checkout.select_bank') || 'Transfer details' }}
                </p>
                <div class="flex gap-4 items-start">
                  <div v-if="order.bankingDetails?.qrCode" class="shrink-0">
                    <NuxtImg :src="getImage(order?.bankingDetails?.qrCode)"
                      class="w-24 h-24 rounded-lg bg-white p-1 shadow-sm cursor-pointer border dark:border-gray-700"
                      @click="openPreview(order.bankingDetails.qrCode)" />
                  </div>
                  <div class="flex-1 space-y-1">
                    <p class="text-xs font-bold text-gray-900 dark:text-white uppercase">
                      {{ order.bankingDetails.bankName }}
                    </p>
                    <p class="text-sm font-mono text-primary-600 font-bold select-all">
                      {{ order.bankingDetails.number }}
                    </p>
                    <p class="text-[10px] text-gray-500 uppercase tracking-wide">
                      {{ order.bankingDetails.owner }}
                    </p>
                  </div>
                </div>
                <div
                  class="bg-primary-50 dark:bg-primary-900/20 border border-primary-100 dark:border-primary-800 p-2 rounded-lg flex items-center gap-2">
                  <UIcon name="i-heroicons-information-circle" class="w-4 h-4 text-primary-500" />
                  <p class="text-[10px] text-primary-700 dark:text-primary-300">
                    {{ $t('portal.banking_hint') || 'Please include order code in your transfer description' }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Items -->
        <div class="space-y-4">
          <h3 class="text-sm font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
            <UIcon name="i-heroicons-shopping-bag" class="w-4 h-4" />
            {{ $t('products.items') }} ({{ order.items?.length }})
          </h3>
          <div
            class="overflow-hidden border border-gray-100 dark:border-gray-800 rounded-xl divide-y divide-gray-100 dark:divide-gray-800 shadow-sm">
            <div v-for="item in order.items" :key="item.itemId"
              class="p-4 flex gap-4 bg-white dark:bg-gray-900/50 hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors">
              <NuxtImg v-if="item?.thumbnail" :src="getImage(item?.thumbnail)"
                class="w-16 h-16 rounded-xl object-cover shadow-sm border border-gray-100 dark:border-gray-800 shrink-0"
                @click="openPreview(typeof item.thumbnail === 'string' ? { url: item.thumbnail } : item.thumbnail)" />
              <div class="flex-1 min-w-0">
                <div class="flex justify-between items-start">
                  <p class="font-bold text-gray-900 dark:text-white truncate pr-4">
                    {{ getLocalizedValue(item.itemName) || item.itemName }}
                  </p>
                  <p class="font-bold text-primary-600 whitespace-nowrap">
                    {{ formatCurrency(item.price * item.quantity) }}
                  </p>
                </div>
                <div class="mt-1 flex items-center justify-between">
                  <p class="text-[10px] font-mono text-gray-400 uppercase">
                    {{ item.sku }}
                  </p>
                  <div class="text-xs text-gray-500 flex items-center gap-2">
                    <span class="bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded font-bold text-[10px]">
                      x{{ item.quantity }}
                    </span>
                    <span>@ {{ formatCurrency(item.price) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Summary & Note -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div v-if="order.note"
            class="bg-amber-50 dark:bg-amber-900/10 p-4 rounded-xl border border-amber-100 dark:border-amber-900/20">
            <p class="text-[10px] font-bold text-amber-700 dark:text-amber-500 uppercase tracking-widest mb-2">
              {{ $t('common.note') }}
            </p>
            <p class="text-sm text-amber-900 dark:text-amber-100 italic">
              "{{ order.note }}"
            </p>
          </div>
          <div v-else class="hidden lg:block"></div>

          <div
            class="space-y-3 bg-gray-50/50 dark:bg-gray-800/20 p-4 rounded-xl border border-gray-100 dark:border-gray-800">
            <div class="flex justify-between text-sm">
              <span class="text-gray-500">
                {{ $t('checkout.subtotal') }} ({{ getCurrencyCode() }})
              </span>
              <span class="font-medium font-mono text-gray-900 dark:text-gray-100">
                {{ formatCurrency(order.itemsPrice) }}
              </span>
            </div>
            <div class="flex justify-between text-sm">
              <span class="text-gray-500">
                {{ $t('checkout.shipping') }} ({{ getCurrencyCode() }})
              </span>
              <span class="font-medium font-mono text-gray-900 dark:text-gray-100">
                {{ formatCurrency(order.shippingFee) }}
              </span>
            </div>
            <div v-if="order.discountAmount" class="flex justify-between text-sm text-error-600">
              <span class="font-medium">
                {{ $t('checkout.discount') }} ({{ getCurrencyCode() }})
              </span>
              <span class="font-bold font-mono">
                -{{ formatCurrency(order.discountAmount) }}
              </span>
            </div>
          </div>
        </div>
      </div>
      <!-- Absolute Action Footer (Glassmorphism) -->
      <div
        class="absolute w-full bottom-0 left-0 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md p-4 flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 z-10">
        <div class="flex flex-col">
          <p class="text-[10px] text-gray-400 font-bold uppercase tracking-widest leading-none mb-1">
            {{ $t('common.total') }}
          </p>
          <p class="text-xl font-black text-primary-600 leading-none">
            {{ formatCurrency(order.totalAmount) }}
          </p>
        </div>
        <div class="flex gap-2">
          <UButton v-if="order.orderStatus === 'pending'" color="error" variant="soft" icon="i-heroicons-x-circle"
            :label="$t('portal.cancel_order')" :ui="{ label: 'hidden md:flex' }" @click="showCancelModal = true" />
          <UButton icon="i-heroicons-printer" color="info" variant="soft" :label="$t('orders.invoice')"
            @click="showInvoiceModal = true" />
        </div>
      </div>
    </div>

    <!-- Modals -->
    <LazyBaseConfirmModal v-model="showCancelModal" :title="$t('portal.cancel_order')"
      :description="$t('portal.cancel_confirm')" color="error" :confirm-label="$t('portal.confirm_cancel')"
      @confirm="handleCancel">
      <template #body>
        <UTextarea v-model="cancelReason" :placeholder="$t('portal.cancel_reason_placeholder')" class="w-full" />
      </template>
    </LazyBaseConfirmModal>

    <LazyMediaImagePreview v-if="previewModal.visible" v-model:open="previewModal.visible" :file="previewModal.image" />

    <!-- Invoice Modal -->
    <LazyBaseResponsiveModal v-model="showInvoiceModal" :title="$t('orders.invoice')"
      :ui="{ content: 'max-w-4xl', body: 'p-0 overflow-y-auto' }">
      <template #header-right>
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" class="inline-flex sm:hidden"
          @click="showInvoiceModal = false" />
      </template>
      <template #body>
        <CommerceOrdersInvoice v-if="order" :order="order" show-print />
      </template>
    </LazyBaseResponsiveModal>
  </div>
</template>

<style scoped>
@media print {
  .rounded-2xl {
    border-radius: 0 !important;
    border: none !important;
    box-shadow: none !important;
  }

  .bg-gray-50\/50 {
    background: transparent !important;
  }

  .flex-1 {
    overflow: visible !important;
  }

  .overflow-y-auto {
    overflow: visible !important;
  }

  .border-b {
    border-color: #000 !important;
  }

  button {
    display: none !important;
  }

  .sticky {
    position: static !important;
  }
}
</style>
