<script setup lang="ts">
definePageMeta({ layout: 'customer' })
const { t } = useI18n()
const {
  cart,
  removeFromCart,
  updateCartQuantity,
  getItemPrice,
  loading
} = useCustomerOrder()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()

// State
const cartItems = ref<any[]>([])
const shippingFee = ref(0)
const discountAmount = ref(0)

// Modal State
const isRemoveModalOpen = ref(false)
const pendingItem = ref<{ itemId: string, variantId?: string } | null>(null)

// Computed
const subtotal = computed(() => {
  return cartItems.value.reduce((sum, item) => {
    const price = getItemPrice(item.item)
    return sum + (price * item.quantity)
  }, 0)
})

const total = computed(() => {
  return subtotal.value + shippingFee.value - discountAmount.value
})

// Methods
const { fetchProduct } = useCustomerCatalog()

const loadCartItems = async () => {
  const itemPromises = cart.value.map(async (item) => {
    try {
      const product = await fetchProduct(item.itemId)
      return {
        ...item,
        item: product,
        error: false
      }
    } catch (error: any) {
      console.warn('Item not found or error:', item.itemId, error)
      return {
        ...item,
        item: null,
        error: true,
        status: error?.statusCode || 500
      }
    }
  })

  cartItems.value = await Promise.all(itemPromises)
}

const confirmRemove = (itemId: string, variantId?: string) => {
  pendingItem.value = { itemId, variantId }
  isRemoveModalOpen.value = true
}

const onConfirmRemove = () => {
  if (pendingItem.value) {
    removeFromCart(pendingItem.value.itemId, pendingItem.value.variantId)
    pendingItem.value = null
  }
  isRemoveModalOpen.value = false
}

const clearUnavailableItems = () => {
  // We can also use confirmation for clearing all, or just let it be.
  // For now just individual items as requested.
  const unavailable = cartItems.value.filter(i => i.error)
  unavailable.forEach(item => {
    removeFromCart(item.itemId, item.variantId)
  })
}

const handleCheckout = () => {
  if (cartItems.value.some(i => i.error)) {
    const toast = useToast()
    toast.add({
      title: t('common.error') || 'Error',
      description: t('cart.remove_unavailable_first') || 'Vui lòng xóa sản phẩm không khả dụng trước khi thanh toán',
      color: 'error'
    })
    return
  }
  navigateTo('/customer/checkout')
}

// Watchers
watch(cart, () => {
  loadCartItems()
}, { deep: true })

// Lifecycle
onMounted(() => {
  loadCartItems()
})
</script>

<template>
  <div class="h-full min-h-0 overflow-hidden flex flex-col relative">
    <!-- Header -->
    <header
      class="shrink-0 z-30 px-4 sm:px-6 py-4 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
      <div class="flex flex-col min-w-0">
        <h1 class="text-xl font-black truncate tracking-tighter uppercase italic text-primary-600">
          {{ $t('cart.title') }}
        </h1>
        <p class="text-xs text-gray-500 font-medium lowercase">
          {{ cart.length }} {{ $t('cart.items_in_cart') }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UButton v-if="cartItems.some(i => i.error)" icon="i-lucide-trash-2" color="error" variant="soft" size="sm"
          class="rounded-full" :label="$t('cart.clear_unavailable')" @click="clearUnavailableItems" />
      </div>
    </header>

    <!-- Content Area -->
    <main class="flex-1 min-h-0 overflow-hidden relative">
      <div class="h-full max-w-7xl mx-auto w-full flex flex-col lg:flex-row gap-8 p-4 sm:p-6 overflow-hidden">
        <!-- Item List (ONLY THIS SCROLLS) -->
        <div class="flex-1 overflow-y-auto pr-1 space-y-4 p-3 scroll-smooth custom-scrollbar">
          <div v-if="cart.length === 0" class="flex flex-col items-center justify-center py-20 text-center">
            <div class="w-24 h-24 rounded-full flex items-center justify-center text-gray-400 mb-8 shadow-inner">
              <UIcon name="i-lucide-shopping-cart" class="text-5xl" />
            </div>
            <h2 class="text-2xl font-black text-gray-900 dark:text-white mb-3 tracking-tight">
              {{ $t('cart.empty') }}
            </h2>
            <p class="text-gray-500 mb-8 max-w-xs mx-auto">
              {{ $t('cart.empty_desc') || 'Your cart is looking a bit lonely. Time to add some items!' }}
            </p>
            <UButton size="xl" color="primary" variant="soft" icon="i-lucide-shopping-bag"
              class="rounded-2xl px-12 font-black" @click="navigateTo('/customer/items')">
              {{ $t('cart.continue_shopping') }}
            </UButton>
          </div>

          <template v-else>
            <UCard v-for="(item, index) in cartItems" :key="index"
              class="overflow-hidden border-none shadow-sm hover:shadow-md transition-all duration-300 rounded-3xl group"
              :class="[item.error ? 'bg-red-50/50 dark:bg-red-900/1 ring-1 ring-red-200 dark:ring-red-900/30' : '']">
              <div class="flex gap-4 sm:gap-6">
                <!-- Thumbnail Container -->
                <div
                  class="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden shrink-0 bg-gray-100 dark:bg-gray-900 ring-1 ring-gray-100 dark:ring-gray-800 shadow-inner relative group-hover:ring-primary-500/30 transition-all">
                  <NuxtImg v-if="item.item?.thumbnail" :src="getImage(item.item.thumbnail)"
                    :alt="getLocalizedValue(item.item.title)" class="w-full h-full object-cover" width="128"
                    height="128" loading="lazy" />
                  <div v-else class="w-full h-full flex items-center justify-center">
                    <UIcon name="i-lucide-image" class="text-4xl text-gray-300" />
                  </div>
                  <div v-if="item.error"
                    class="absolute inset-0 bg-red-500/10 flex items-center justify-center backdrop-blur-[1px]">
                    <UIcon name="i-lucide-alert-triangle" class="text-red-500 text-3xl drop-shadow-sm" />
                  </div>
                </div>

                <!-- Info -->
                <div class="flex-1 min-w-0 flex flex-col justify-between py-1">
                  <div>
                    <div class="flex justify-between items-start gap-4 mb-2">
                      <h3 class="font-black text-lg sm:text-xl truncate tracking-tight text-gray-900 dark:text-white">
                        <template v-if="!item.error">
                          {{ getLocalizedValue(item.item?.title) }}
                        </template>
                        <template v-else>
                          {{ $t('cart.product_unavailable') }}
                        </template>
                      </h3>
                      <UTooltip :text="$t('common.remove')">
                        <UButton icon="i-lucide-trash-2" color="error" variant="ghost" size="sm"
                          class="rounded-full md:opacity-0 group-hover:opacity-100 transition-opacity"
                          @click="confirmRemove(item.itemId, item.variantId)" />
                      </UTooltip>
                    </div>

                    <div class="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-widest px-1">
                      <span class="text-gray-400 bg-gray-50 dark:bg-gray-900 px-2 py-0.5 rounded">SKU:
                        {{ item.item?.sku || '---' }}
                      </span>
                      <span v-if="item.variantId"
                        class="text-primary-600 bg-primary-50 dark:bg-primary-900/20 px-2 py-0.5 rounded">
                        Variant Active
                      </span>
                    </div>
                  </div>

                  <div class="flex items-center justify-between mt-4">
                    <!-- Quantity Selector -->
                    <div v-if="!item.error"
                      class="flex items-center gap-1 bg-gray-100 dark:bg-gray-900 p-1 rounded-2xl ring-1 ring-gray-200/50 dark:ring-gray-700/50">
                      <UButton icon="i-lucide-minus" color="neutral" variant="ghost" class="rounded-xl"
                        :disabled="item.quantity <= 1"
                        @click="updateCartQuantity(item.itemId, item.variantId, item.quantity - 1)" />
                      <span class="w-8 md:w-10 text-center font-black text-sm md:text-base tabular-nums">
                        {{ item.quantity }}
                      </span>
                      <UButton icon="i-lucide-plus" color="neutral" variant="ghost" class="rounded-xl"
                        :disabled="item.quantity >= (item.item?.available_stock || 0)"
                        @click="updateCartQuantity(item.itemId, item.variantId, item.quantity + 1)" />
                    </div>
                    <div v-else class="text-xs font-bold text-red-500 uppercase tracking-tighter">
                      {{ item.status === 404 ? $t('cart.product_unavailable_desc') : $t('error.not_found') }}
                    </div>

                    <!-- Price -->
                    <div class="text-right">
                      <p v-if="item.item?.basePrice > item.item?.salePrice"
                        class="text-[10px] sm:text-xs text-gray-400 line-through font-bold mb-0.5 italic px-1">
                        {{ formatCurrency(item.item.basePrice * item.quantity) }}
                      </p>
                      <p
                        class="text-lg sm:text-2xl font-black text-primary-600 dark:text-primary-400 drop-shadow-sm leading-none">
                        {{ formatCurrency((item.item?.salePrice || item.item?.basePrice || 0) * item.quantity) }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </UCard>
          </template>
          <div class="pb-39 md:pb-0"></div>
        </div>

        <!-- Order Summary (Desktop Only: Static on Right) -->
        <aside v-if="cart.length > 0" class="hidden lg:block w-96 shrink-0 h-fit">
          <UCard class="border-none shadow-xl rounded-3xl ring-1 ring-gray-100 dark:ring-gray-800">
            <template #header>
              <div class="flex items-center gap-2">
                <UIcon name="i-lucide-receipt-text" class="text-primary-600 text-xl" />
                <h3 class="font-black text-lg uppercase tracking-tight">{{ $t('cart.order_summary') }}</h3>
              </div>
            </template>

            <div class="space-y-4">
              <div class="flex justify-between items-center text-sm font-bold text-gray-500">
                <span>{{ $t('cart.subtotal') }}</span>
                <span class="text-gray-900 dark:text-white tabular-nums">
                  {{ formatCurrency(subtotal) }}
                </span>
              </div>

              <div v-if="shippingFee > 0" class="flex justify-between items-center text-sm font-bold text-gray-500">
                <span>{{ $t('cart.shipping_fee') }}</span>
                <span class="text-gray-900 dark:text-white tabular-nums">
                  +{{ formatCurrency(shippingFee) }}
                </span>
              </div>

              <USeparator class="my-4" />

              <div class="flex justify-between items-center py-2">
                <span class="text-base font-black uppercase tracking-tighter text-gray-900 dark:text-white">
                  {{ $t('cart.total') }}
                </span>
                <span class="text-3xl font-black text-primary-600 dark:text-primary-400 tabular-nums">
                  {{ formatCurrency(total) }}
                </span>
              </div>

              <div class="pt-6 space-y-3">
                <UButton block size="xl" color="primary" variant="soft" icon="i-lucide-arrow-right-circle"
                  class="h-14 rounded-2xl font-black text-lg active:scale-95 transition-all"
                  :disabled="cart.length === 0 || cartItems.some(i => i.error)" @click="handleCheckout">
                  {{ $t('cart.proceed_to_checkout') }}
                </UButton>

                <UButton block variant="soft" color="neutral" class="h-12 rounded-2xl font-bold" icon="i-lucide-handbag"
                  @click="navigateTo('/customer/items')">
                  {{ $t('cart.continue_shopping') }}
                </UButton>
              </div>

              <div v-if="cartItems.some(i => i.error)"
                class="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/10 rounded-xl mt-4">
                <UIcon name="i-lucide-alert-circle" class="text-red-500 shrink-0 mt-0.5" />
                <p
                  class="text-[10px] text-red-600 dark:text-red-400 font-bold leading-tight uppercase tracking-tighter">
                  {{ $t('cart.clear_unavailable_desc') }}
                </p>
              </div>
            </div>
          </UCard>
        </aside>
      </div>
    </main>
  </div>

  <!-- Mobile Absolute Footer (Comprehensive breakdown) -->
  <div v-if="cart.length > 0"
    class="md:hidden absolute w-full bottom-0 left-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-t border-gray-200 dark:border-gray-800 p-4 pb-6 shadow-[0_-15px_40px_-10px_rgba(0,0,0,0.15)] rounded-t-4xl">
    <div class="space-y-4">
      <!-- Breakdown -->
      <div class="flex flex-col gap-2 px-2">
        <div class="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-gray-400">
          <span>{{ $t('cart.subtotal') }}: {{ formatCurrency(subtotal) }}</span>
          <span v-if="shippingFee > 0">
            + {{ $t('cart.shipping_fee') }}: {{ formatCurrency(shippingFee) }}
          </span>
        </div>
        <div class="flex justify-between items-center">
          <span class="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tighter">
            {{
              $t('cart.total') }}
          </span>
          <span class="text-3xl font-black text-primary-600 dark:text-primary-400 drop-shadow-sm tabular-nums">
            {{ formatCurrency(total) }}
          </span>
        </div>
      </div>

      <!-- Action -->
      <div class="flex gap-3">
        <UButton block variant="soft" color="neutral" class="h-12 rounded-2xl font-bold text-xs"
          :label="$t('cart.continue_shopping')" @click="navigateTo('/customer/items')" />
        <UButton block size="xl" color="primary" icon="i-lucide-arrow-right-circle" variant="soft"
          class="h-12 rounded-2xl font-bold active:scale-[0.98] transition-all text-xs"
          :disabled="cart.length === 0 || cartItems.some(i => i.error)" :label="$t('cart.proceed_to_checkout')"
          @click="handleCheckout" />
      </div>
    </div>
  </div>

  <!-- Modals -->
  <LazyBaseConfirmModal v-model="isRemoveModalOpen" :title="$t('common.confirm_delete')"
    :description="$t('pos.remove_item_desc')" color="error" :confirm-label="$t('common.delete')"
    :cancel-label="$t('common.cancel')" @confirm="onConfirmRemove" />
</template>
