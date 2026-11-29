<script setup lang="ts">
interface Props {
  order: Models.Order
}

defineProps<Props>()
defineEmits(['confirm', 'ship', 'cancel'])
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()

const getStatusColor = (status: string): 'warning' | 'info' | 'secondary' | 'success' | 'error' | 'neutral' => {
  const colors: Record<string, 'warning' | 'info' | 'secondary' | 'success' | 'error' | 'neutral'> = {
    pending: 'warning',
    processing: 'info',
    shipped: 'secondary',
    completed: 'success',
    cancelled: 'error'
  }
  return colors[status] || 'neutral'
}

const getPaymentStatusColor = (status: string): 'warning' | 'success' | 'error' | 'neutral' => {
  const colors: Record<string, 'warning' | 'success' | 'error' | 'neutral'> = {
    unpaid: 'warning',
    paid: 'success',
    refunded: 'error'
  }
  return colors[status] || 'neutral'
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-center justify-between">
        <h3 class="text-xl font-bold">{{ $t('orders.order_details') }}</h3>
        <div class="flex gap-2">
          <UBadge :color="getStatusColor(order.orderStatus)" size="lg">
            {{ order.orderStatus }}
          </UBadge>
          <UBadge :color="getPaymentStatusColor(order.paymentStatus)" size="lg">
            {{ order.paymentStatus }}
          </UBadge>
        </div>
      </div>
    </template>

    <div class="space-y-6">
      <!-- Order Information -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('orders.order_id') }}</p>
          <p class="font-semibold">{{ order._id }}</p>
        </div>
        <div>
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('orders.created_at') }}</p>
          <p class="font-semibold">{{ formatDate(order.createdAt) }}</p>
        </div>
        <div>
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('orders.customer') }}</p>
          <p class="font-semibold">
            {{ (order.customerId as any)?.fullName || (order.customerId as any)?.name || 'N/A' }}
          </p>
        </div>
        <div>
          <p class="text-sm text-gray-600 dark:text-gray-400">
            {{ $t('orders.total_amount') || 'Total Amount' }}
          </p>
          <p class="font-semibold text-lg">{{ formatCurrency(order.totalAmount) }}</p>
        </div>
      </div>

      <USeparator />

      <!-- Shipping Address -->
      <div v-if="order.shippingAddress">
        <h4 class="font-semibold mb-3">{{ $t('orders.shipping_address') }}</h4>
        <div class="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
          <p class="font-medium">{{ order.shippingAddress.fullName }}</p>
          <p class="text-sm">{{ order.shippingAddress.phone }}</p>
          <p class="text-sm">{{ order.shippingAddress.street }}</p>
          <p class="text-sm">{{ order.shippingAddress.city }}, {{ order.shippingAddress.country }}</p>
        </div>
      </div>

      <USeparator />

      <!-- Order Items (Snapshot Data) -->
      <div>
        <h4 class="font-semibold mb-3">{{ $t('orders.items') }} ({{ order.items?.length || 0 }})</h4>
        <div class="space-y-3">
          <div v-for="(item, index) in order.items" :key="index"
            class="flex items-center gap-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <img v-if="item?.thumbnail" :src="getImage(item?.thumbnail)" :alt="item.itemName"
              class="w-16 h-16 object-cover rounded" />
            <div v-else class="w-16 h-16 bg-gray-200 dark:bg-gray-700 rounded flex items-center justify-center">
              <UIcon name="i-heroicons-photo" class="text-2xl text-gray-400" />
            </div>

            <div class="flex-1">
              <p class="font-semibold">{{ item.itemName }}</p>
              <p class="text-sm text-gray-600 dark:text-gray-400">SKU: {{ item.sku }}</p>
              <div v-if="item.attributes && Object.keys(item.attributes).length > 0" class="flex gap-2 mt-1">
                <UBadge v-for="(value, key) in item.attributes" :key="key" variant="subtle" size="xs">
                  {{ key }}: {{ value }}
                </UBadge>
              </div>
            </div>

            <div class="text-right">
              <p class="text-sm text-gray-600 dark:text-gray-400">
                {{ formatCurrency(item.price) }} × {{ item.quantity }}
              </p>
              <p class="font-semibold">{{ formatCurrency(item.price * item.quantity) }}</p>
            </div>
          </div>
        </div>
      </div>

      <USeparator />

      <!-- Order Summary -->
      <div class="space-y-2">
        <div class="flex justify-between">
          <span class="text-gray-600 dark:text-gray-400">
            {{ $t('orders.items_price') }}
          </span>
          <span class="font-semibold">{{ formatCurrency(order.itemsPrice) }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-gray-600 dark:text-gray-400">
            {{ $t('orders.shipping_fee') }}
          </span>
          <span class="font-semibold">{{ formatCurrency(order.shippingFee || 0) }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-gray-600 dark:text-gray-400">{{ $t('orders.discount') }}</span>
          <span class="font-semibold text-red-500">-{{ formatCurrency(order.discountAmount || 0) }}</span>
        </div>
        <USeparator />
        <div class="flex justify-between text-lg">
          <span class="font-bold">{{ $t('orders.total') || 'Total' }}</span>
          <span class="font-bold">{{ formatCurrency(order.totalAmount) }}</span>
        </div>
      </div>

      <!-- Note -->
      <div v-if="order.note">
        <USeparator />
        <div>
          <p class="text-sm text-gray-600 dark:text-gray-400 mb-2">{{ $t('orders.note') }}</p>
          <p class="text-sm">{{ order.note }}</p>
        </div>
      </div>

      <!-- Status Timeline -->
      <div v-if="order.history && order.history.length > 0">
        <USeparator />
        <div>
          <h4 class="font-semibold mb-3">{{ $t('orders.history') }}</h4>
          <div class="space-y-2">
            <div v-for="(historyItem, index) in order.history" :key="index" class="flex items-start gap-3 text-sm">
              <div class="w-2 h-2 bg-primary rounded-full mt-1.5"></div>
              <div class="flex-1">
                <p class="font-medium">{{ historyItem.action }}</p>
                <p class="text-xs text-gray-500">
                  {{ formatDate(historyItem.at) }} - {{ historyItem.by || 'System' }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton v-if="order.orderStatus === 'pending'" color="success" @click="$emit('confirm', order._id)">
          {{ $t('orders.confirm_order') }}
        </UButton>
        <UButton v-if="order.orderStatus === 'processing'" color="primary" @click="$emit('ship', order._id)">
          {{ $t('orders.ship_order') }}
        </UButton>
        <UButton v-if="['pending', 'processing'].includes(order.orderStatus)" color="error" variant="outline"
          @click="$emit('cancel', order._id)">
          {{ $t('orders.cancel_order') }}
        </UButton>
      </div>
    </template>
  </UCard>
</template>
