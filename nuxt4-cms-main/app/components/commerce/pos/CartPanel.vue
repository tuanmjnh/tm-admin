<script setup lang="ts">
const toast = useToast()
const { t } = useI18n()
const { formatCurrency } = useCurrency()
const {
  cart,
  currentCustomer,
  discountAmount,
  note,
  loading: posLoading,
  cartTotal,
  removeFromCart,
  clearCart
} = usePosSession()

const { warehouses, fetchList: fetchWarehouses } = useAdminWarehouse()

const getWarehouseTitle = (id?: any) => {
  const wId = typeof id === 'object' ? id?._id : id
  if (!wId) return ''
  return warehouses.value.find(w => w._id === wId)?.title || wId
}

const emit = defineEmits<{
  (e: 'checkout-request'): void
}>()

const updateQuantity = (item: any, delta: number) => {
  if (item.quantity + delta <= 0) return
  item.quantity += delta
}

const handleCheckout = () => {
  emit('checkout-request')
}

// Note modal
const showRemoveModal = ref(false)
const showClearModal = ref(false)
const indexToRemove = ref<number | null>(null)

const previewModal = ref({
  visible: false,
  image: null
})

const openPreviewModal = (image: any) => {
  if (!image) return
  previewModal.value.image = image
  previewModal.value.visible = true
}

const requestRemoveItem = (index: number) => {
  indexToRemove.value = index
  showRemoveModal.value = true
}

const confirmRemoveItem = () => {
  if (indexToRemove.value !== null) {
    removeFromCart(indexToRemove.value)
    showRemoveModal.value = false
    showClearModal.value = false
    indexToRemove.value = null
  }
}
const confirmClearCart = () => {
  clearCart()
  showClearModal.value = false
}

onMounted(async () => {
  if (warehouses.value.length === 0) fetchWarehouses()
})
</script>

<template>
  <div class="flex-1 flex flex-col h-full overflow-hidden">
    <!-- Customer Section -->
    <div class="border-b border-gray-200 dark:border-gray-800 shrink-0">
      <div class="flex items-center justify-between gap-2 mb-2">
        <div class="flex items-center gap-2">
          <h2 class="font-bold text-lg">{{ $t('orders.current_order') }}</h2>
          <UBadge variant="subtle" color="info">{{ cart.length }} {{ $t('products.items') }}</UBadge>
        </div>
        <UTooltip :text="$t('common.clear')">
          <UButton v-if="cart.length > 0" icon="i-lucide-trash-2" color="error" variant="ghost" size="xs"
            @click="showClearModal = true">
          </UButton>
        </UTooltip>
      </div>

      <LazyCommerceCustomersInput :model-value="currentCustomer"
        @update:model-value="(val: any) => currentCustomer = val?.value?.customerId || val?.customerId || val"
        class="mb-2" />
    </div>

    <!-- Cart Body -->
    <div class="flex-1 overflow-y-auto pt-3 space-y-4 bg-gray-50/50 dark:bg-gray-900/50">
      <div v-if="cart.length === 0"
        class="h-full flex flex-col items-center justify-center text-gray-400 space-y-3 opacity-60">
        <UIcon name="i-lucide-shopping-cart" class="w-16 h-16" />
        <p>{{ $t('cart.empty') }}</p>
        <p class="text-xs text-center max-w-[200px]">{{ $t('common.scan_code') }}</p>
      </div>

      <div v-else class="space-y-3">
        <div v-for="(item, index) in cart" :key="item._id"
          class="bg-white dark:bg-gray-800 rounded-lg p-3 border border-gray-100 dark:border-gray-800 flex gap-3 relative group">
          <UAvatar :src="getImage(item?.thumbnail)" size="md" :alt="item.itemName"
            class="shrink-0 bg-gray-100 dark:bg-gray-700 mt-0.5" @click.stop="openPreviewModal(item.thumbnail)" />
          <div class="flex-1 min-w-0 flex flex-col">
            <div class="flex justify-between items-start gap-2">
              <div class="flex-1 min-w-0">
                <h4 class="font-medium text-sm line-clamp-1 text-gray-900 dark:text-white" :title="item.itemName">
                  {{ item.itemName }}
                </h4>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                  <span class="text-[10px] text-gray-400 font-mono">{{ item.sku }}</span>
                  <span v-if="item.attributes?.length"
                    class="text-[10px] text-primary-500 bg-primary-50 dark:bg-primary-900/30 px-1 rounded">
                    {{item.attributes.map((a: any) => a.v).join(' / ')}}
                  </span>
                </div>
                <div v-if="item.warehouseId"
                  class="flex items-center gap-1 text-[10px] text-gray-400 font-medium mt-0.5">
                  <UIcon name="i-lucide-warehouse" class="w-3 h-3" />
                  <span>{{ getWarehouseTitle(item.warehouseId) }}</span>
                </div>
              </div>

              <UTooltip :text="$t('common.remove')">
                <button @click="requestRemoveItem(index)"
                  class="text-gray-400 hover:text-red-500 transition-colors p-1 -mr-1 -mt-1">
                  <UIcon name="i-lucide-x" class="w-4 h-4" />
                </button>
              </UTooltip>
            </div>

            <div class="flex items-center justify-between mt-3">
              <p class="text-sm font-bold text-primary-600 dark:text-primary-400">
                {{ formatCurrency(item.price * item.quantity) }}
              </p>

              <div class="flex items-center gap-2 bg-gray-100 dark:bg-gray-700 rounded-md p-0.5">
                <button @click="updateQuantity(item, -1)"
                  class="w-6 h-6 flex items-center justify-center rounded hover:bg-white dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300"
                  :disabled="item.quantity <= 1">
                  <UIcon name="i-lucide-minus" class="w-3 h-3" />
                </button>
                <span class="text-xs font-bold w-4 text-center">{{ item.quantity }}</span>
                <button @click="updateQuantity(item, 1)"
                  class="w-6 h-6 flex items-center justify-center rounded hover:bg-white dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300">
                  <UIcon name="i-lucide-plus" class="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer: Totals -->
    <div class="bg-gray-100/50 dark:bg-gray-800/50 p-4 border-t border-gray-200 dark:border-gray-800 shrink-0">
      <div class="space-y-2 mb-4 text-sm">
        <div class="flex justify-between text-gray-500">
          <span>{{ $t('cart.subtotal') }}</span>
          <span>{{ formatCurrency(cartTotal) }}</span>
        </div>
        <div class="flex items-center justify-between gap-4 text-gray-500">
          <span class="text-xs">{{ $t('checkout.discount') }}</span>
          <UInputNumber v-model="discountAmount" size="xs" :trailing-icon="'i-lucide-banknote'" variant="none"
            class="w-32 bg-gray-100 dark:bg-gray-800 rounded" />
        </div>
        <div v-if="discountAmount > 0" class="flex justify-between text-red-500 italic">
          <span>{{ $t('checkout.discount') }}</span>
          <span>-{{ formatCurrency(discountAmount) }}</span>
        </div>
        <div class="flex justify-between text-gray-500">
          <span>{{ $t('cart.tax') }} (0%)</span>
          <span>-</span>
        </div>
        <div
          class="flex justify-between text-xl font-bold text-gray-900 dark:text-white pt-2 border-t border-dashed border-gray-200 dark:border-gray-700">
          <span>{{ $t('cart.total') }}</span>
          <span class="text-primary-600 dark:text-primary-400">
            {{ formatCurrency(cartTotal - (discountAmount || 0)) }}
          </span>
        </div>
      </div>

      <UButton block size="xl" :loading="posLoading" :disabled="cart.length === 0" color="primary"
        @click="handleCheckout" class="font-bold py-4" variant="soft">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-credit-card" />
          <span>{{ t('pos.pay') }} {{ formatCurrency(cartTotal - (discountAmount || 0)) }}</span>
        </div>
      </UButton>
    </div>

    <!-- Modals -->
    <LazyBaseConfirmModal v-model="showRemoveModal" :title="t('confirm.remove')"
      :description="t('pos.remove_item_desc') || ''" :confirm-label="t('confirm.title')"
      :cancel-label="t('common.cancel')" color="error" icon="i-lucide-trash-2" @confirm="confirmRemoveItem" />

    <LazyBaseConfirmModal v-model="showClearModal" :title="t('pos.confirm_clear_cart')"
      :description="t('pos.confirm_clear_cart_desc')" :confirm-label="t('common.clear')"
      :cancel-label="t('common.cancel')" color="error" icon="i-lucide-trash-2" @confirm="confirmClearCart" />

    <LazyMediaImagePreview v-if="previewModal.visible" v-model:open="previewModal.visible" :file="previewModal.image" />
  </div>
</template>
