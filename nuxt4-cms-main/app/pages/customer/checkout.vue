<script setup lang="ts">
definePageMeta({ layout: 'customer' })
const { t } = useI18n()
const localePath = useLocalePath()
const {
  cart,
  checkout,
  loading,
  getItemPrice,
  calculateTotal
} = useCustomerOrder()
const { company, fetchCompany } = useCompany()
const { getLocalizedValue } = useContentLocale()
const { formatCurrency, getCurrencyCode } = useCurrency()
const { user } = useAuth()
const toast = useToast()

// State
const cartItems = ref<any[]>([])
const showPaymentModal = ref(false)
const paymentInfo = ref<any>(null)
const orderResult = ref<any>(null)
const showAddressList = ref(false)
const addresses = computed(() => (user.value?.customer?.addresses || []) as any[])
const selectedAddressIndex = ref(-1)

const addressOptions = computed(() => {
  return addresses.value.map((addr: any, index: number) => ({
    label: `${addr.recipientName || addr.fullName} - ${addr.phone}`,
    value: index,
    icon: addr.isDefault ? 'i-lucide-star' : 'i-lucide-map-pin',
    description: `${addr.street}, ${addr.ward ? addr.ward + ', ' : ''}${addr.district ? addr.district + ', ' : ''}${addr.city}`
  }))
})

const selectedAddressIcon = computed(() => {
  if (selectedAddressIndex.value === -1) return 'i-lucide-map-pin'
  return addressOptions.value[selectedAddressIndex.value]?.icon || 'i-lucide-map-pin'
})

const form = reactive({
  customerInfo: {
    fullName: '',
    phone: '',
    email: user.value?.email || ''
  },
  shippingAddress: {
    fullName: '',
    phone: '',
    street: '',
    ward: '',
    district: '',
    city: '',
    country: ''
  },
  paymentMethod: 'cod' as 'cod' | 'banking',
  bankAccount: '',
  shippingFee: 0,
  discountAmount: 0,
  note: ''
})

// Methods
const syncAddress = (addr: any) => {
  if (!addr) return
  form.customerInfo.fullName = addr.recipientName || addr.fullName
  form.customerInfo.phone = addr.phone
  form.shippingAddress.fullName = addr.recipientName || addr.fullName
  form.shippingAddress.phone = addr.phone
  form.shippingAddress.street = addr.street
  form.shippingAddress.ward = addr.ward
  form.shippingAddress.district = addr.district
  form.shippingAddress.city = addr.city
  form.shippingAddress.country = addr.country || 'Vietnam'
}

// Watchers
watch(selectedAddressIndex, (newIdx) => {
  if (newIdx !== -1 && addresses.value[newIdx]) {
    syncAddress(addresses.value[newIdx])
  }
})

// Computed
const totals = computed(() => {
  const items = cartItems.value.map(item => ({
    price: getItemPrice(item.item),
    quantity: item.quantity
  }))
  return calculateTotal(items, form.shippingFee, form.discountAmount)
})

const bankOptions = computed(() => {
  if (!company.value?.bankAccounts?.length) return []
  return company.value.bankAccounts
    .filter((bank: any) => bank.isActive !== false)
    .map((bank: any) => ({
      label: `${bank.bankName} - ${bank.number} (${bank.owner})`,
      value: `${bank.bankName} - ${bank.number} - ${bank.owner}`,
      qrCode: bank.qrCode?.url,
      isDefault: bank.isDefault
    }))
})

const selectedBankQr = computed(() => {
  if (form.paymentMethod !== 'banking' || !form.bankAccount) return null
  const selectedBank = bankOptions.value.find((b: any) => b.value === form.bankAccount)
  return selectedBank?.qrCode
})

const paymentMethods = [
  {
    label: t('checkout.cod'),
    value: 'cod',
    description: t('checkout.cod_desc'),
    icon: 'i-lucide-truck'
  },
  {
    label: t('checkout.banking'),
    value: 'banking',
    description: t('checkout.banking_desc'),
    icon: 'i-lucide-landmark'
  }
]

const isFormValid = computed(() => {
  const valid = (addresses.value.length > 0 && selectedAddressIndex.value !== -1) || (
    form.customerInfo.fullName &&
    form.customerInfo.phone &&
    form.shippingAddress.street &&
    form.shippingAddress.city
  )

  if (form.paymentMethod === 'banking') return valid && !!form.bankAccount
  return valid
})

// Methods
const { fetchProduct } = useCustomerCatalog()

const loadCartItems = async () => {
  const itemPromises = cart.value.map(async (item) => {
    try {
      const product = await fetchProduct(item.itemId)
      return {
        ...item,
        item: product
      }
    } catch (error) {
      console.error('Failed to load item:', item.itemId, error)
      return {
        ...item,
        item: null
      }
    }
  })

  cartItems.value = await Promise.all(itemPromises)
}

const handleAddressSelect = (val: any) => {
  selectedAddressIndex.value = Number(val)
  showAddressList.value = false
}
const handleSubmit = async () => {
  if (!isFormValid.value) {
    toast.add({
      title: t('common.error') || 'Error',
      description: t('checkout.fill_required') || 'Please fill all required fields',
      color: 'error'
    })
    return
  }

  try {
    const result = await checkout({
      items: cart.value,
      customerInfo: form.customerInfo,
      shippingAddress: form.shippingAddress,
      paymentMethod: form.paymentMethod,
      shippingFee: form.shippingFee,
      discountAmount: form.discountAmount,
      note: form.note,
      bankAccount: form.paymentMethod === 'banking' ? form.bankAccount : undefined
    })

    // Store order result for invoice
    orderResult.value = result.order

    // Show success toast
    toast.add({
      title: t('checkout.success') || 'Success',
      description: t('checkout.order_placed') || 'Your order has been placed successfully',
      color: 'success',
      icon: 'i-lucide-check-circle'
    })

    // If banking, show payment info modal first, then user can see invoice after closing or just show both
    if (form.paymentMethod === 'banking' && result.paymentInfo) {
      paymentInfo.value = result.paymentInfo
      showPaymentModal.value = true
    }

    // Scroll to top to show thank you message
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (error: any) {
    toast.add({
      title: t('common.error') || 'Error',
      description: error.message || t('checkout.failed') || 'Failed to place order',
      color: 'error'
    })
  }
}

// Watchers
watch(cart, () => {
  if (!orderResult.value) {
    loadCartItems()
  }
}, { deep: true })

watch(bankOptions, (options) => {
  if (options.length > 0 && !form.bankAccount) {
    const defaultBank = options.find((b: any) => b.isDefault)
    if (defaultBank) {
      form.bankAccount = defaultBank.value
    } else {
      form.bankAccount = options[0].value
    }
  }
}, { immediate: true })

// Lifecycle
onMounted(() => {
  loadCartItems()
  fetchCompany()

  // Set initial selected address if addresses exist
  if (addresses.value.length > 0) {
    const defaultIdx = addresses.value.findIndex((a: any) => a.isDefault)
    selectedAddressIndex.value = defaultIdx !== -1 ? defaultIdx : 0
  }
})
</script>

<template>
  <div class="h-full min-h-0 overflow-hidden flex flex-col relative">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ orderResult ? t('checkout.thank_you') : $t('checkout.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ orderResult ? t('checkout.thank_you_desc') : $t('commerce.checkout') }}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UButton v-if="orderResult" icon="i-lucide-shopping-bag" variant="soft" color="info"
          @click="navigateTo(localePath('/customer/orders'))">
          {{ t('checkout.view_orders') }}
        </UButton>
      </div>
    </div>

    <div class="flex-1 flex flex-col min-h-0 relative">
      <UScrollArea class="flex-1" :ui="{ viewport: 'p-4 sm:p-6 pb-56 md:pb-24' }">
        <!-- Success State: Invoice -->
        <Transition enter-active-class="transition duration-500 ease-out"
          enter-from-class="transform scale-95 opacity-0" enter-to-class="transform scale-100 opacity-100">
          <div v-if="orderResult" class="space-y-6 md:space-y-8">
            <div class="text-center mb-6 md:mb-10 no-print">
              <div
                class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 mb-4">
                <UIcon name="i-lucide-party-popper" class="text-2xl md:text-4xl" />
              </div>
              <h1 class="text-2xl md:text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tighter mb-2">
                {{ t('checkout.thank_you') }}!
              </h1>
              <p class="text-gray-500 dark:text-gray-400 font-medium">
                {{ t('checkout.thank_you_desc') }}
              </p>

              <div class="mt-6 flex justify-center gap-3 flex-wrap">
                <UButton icon="i-lucide-shopping-bag" size="lg" variant="soft" color="info"
                  @click="navigateTo(localePath('/customer/orders'))">
                  {{ t('checkout.view_orders') }}
                </UButton>
                <UButton icon="i-lucide-package" size="lg" variant="soft" color="primary"
                  @click="navigateTo(localePath('/customer/items'))">
                  {{ t('checkout.continue_shopping') }}
                </UButton>
              </div>
            </div>

            <div
              class="max-w-3xl mx-auto rounded-2xl md:rounded-3xl shadow-2xl overflow-hidden border border-white/20 dark:border-gray-800/50">
              <CommerceOrdersInvoice :order="orderResult" show-print />
            </div>
          </div>
        </Transition>

        <!-- Content State -->
        <div v-if="!orderResult">
          <!-- Empty Cart -->
          <div v-if="cart.length === 0" class="text-center p-20">
            <div
              class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gray-50 dark:bg-gray-800 text-gray-400 mb-6">
              <UIcon name="i-lucide-shopping-cart" class="text-4xl md:text-5xl" />
            </div>
            <h2 class="text-2xl md:text-3xl font-black text-gray-900 dark:text-white mb-2 uppercase tracking-tight">
              {{ $t('cart.empty') }}
            </h2>
            <p class="text-gray-500 mb-8 max-w-xs mx-auto text-sm md:text-base">{{ t('portal.no_orders_desc') }}</p>
            <UButton size="xl" color="primary" @click="navigateTo(localePath('/items'))"
              class="px-8 font-bold rounded-xl">
              {{ $t('cart.continue_shopping') }}
            </UButton>
          </div>

          <!-- Checkout Form -->
          <div v-else class="space-y-6">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <!-- Main Form -->
              <div class="lg:col-span-7 space-y-6">
                <!-- Customer & Shipping Section -->
                <div
                  class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 md:p-6 space-y-8">
                  <section>
                    <div class="flex items-center justify-between gap-3 mb-6">
                      <div class="flex items-center gap-3">
                        <UIcon name="i-lucide-map-pin" class="text-xl text-primary-500" />
                        <h2 class="font-black text-lg text-gray-900 dark:text-white uppercase tracking-tight">
                          {{ $t('checkout.shipping_address') }}
                        </h2>
                      </div>
                      <UButton v-if="addresses.length > 0" variant="soft" color="neutral" size="xs"
                        @click="showAddressList = !showAddressList">
                        {{ showAddressList ? t('common.close') : t('common.change') }}
                      </UButton>
                    </div>

                    <!-- Address Selection -->
                    <div v-if="showAddressList && addresses.length > 0" class="space-y-4 mb-6">
                      <div class="flex items-center gap-2">
                        <USelectMenu v-model="selectedAddressIndex" :items="addressOptions" value-key="value"
                          :search-input="{ placeholder: t('common.search'), icon: 'i-lucide-search' }" class="flex-1"
                          size="lg" :ui="{
                            itemLeadingIcon: 'flex items-center justify-center self-center',
                            itemTrailing: 'flex items-center justify-center self-center'
                          }">
                          <!-- <template #item-leading="{ item }">
                            <UIcon :name="item.icon" class="size-5 flex items-center justify-center self-center" />
                          </template> -->
                          <template #item-label>
                            <span v-if="selectedAddressIndex !== -1" class="truncate">
                              {{ addressOptions[selectedAddressIndex]?.label }}
                            </span>
                          </template>
                          <template #empty>{{ t('common.no_data') }}</template>
                        </USelectMenu>
                        <UButton icon="i-lucide-external-link" variant="soft" color="neutral" size="lg"
                          @click="navigateTo(localePath('/profile?tab=addresses'))" />
                      </div>
                    </div>

                    <!-- Selected/Current Address Info Display -->
                    <div v-if="!showAddressList && selectedAddressIndex !== -1 && addresses[selectedAddressIndex]"
                      class="bg-gray-50/50 dark:bg-gray-800/50 p-5 rounded-2xl border border-gray-200 dark:border-gray-700/50">
                      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div class="space-y-4">
                          <div>
                            <span class="text-[10px] uppercase tracking-widest font-black text-gray-400 block mb-1">
                              {{ t('checkout.customer_info') }}
                            </span>
                            <p class="font-black text-gray-900 dark:text-white">
                              {{ addresses[selectedAddressIndex].recipientName ||
                                addresses[selectedAddressIndex].fullName }}
                            </p>
                            <p class="text-xs text-gray-500 font-medium mt-1">
                              {{ addresses[selectedAddressIndex].phone }}
                            </p>
                          </div>
                          <div>
                            <span class="text-[10px] uppercase tracking-widest font-black text-gray-400 block mb-1">
                              {{ t('checkout.email') }}
                            </span>
                            <p class="text-sm font-bold text-gray-900 dark:text-white">
                              {{ form.customerInfo.email }}
                            </p>
                          </div>
                        </div>
                        <div>
                          <span class="text-[10px] uppercase tracking-widest font-black text-gray-400 block mb-1">
                            {{ t('checkout.shipping_address') }}
                          </span>
                          <p class="text-sm font-bold text-gray-900 dark:text-white leading-relaxed">
                            {{ addresses[selectedAddressIndex].street }}<br />
                            {{ addresses[selectedAddressIndex].ward ? addresses[selectedAddressIndex].ward + ', ' : ''
                            }}{{
                              addresses[selectedAddressIndex].district ? addresses[selectedAddressIndex].district + ', ' :
                                '' }}<br />
                            {{ addresses[selectedAddressIndex].city }}, {{ addresses[selectedAddressIndex].country }}
                          </p>
                        </div>
                      </div>
                    </div>

                    <!-- Fallback: No addresses -->
                    <div v-else-if="!showAddressList && addresses.length === 0" class="space-y-8">
                      <div
                        class="text-center p-8 border-2 border-dashed border-gray-100 dark:border-gray-800 rounded-[32px]">
                        <div
                          class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-900/20 text-orange-500 mb-4">
                          <UIcon name="i-lucide-map-pin-off" class="text-2xl" />
                        </div>
                        <p class="font-black text-gray-900 dark:text-white mb-2 tracking-tight">
                          {{ t('checkout.no_address') }}
                        </p>
                        <p class="text-xs text-gray-500 mb-6">
                          {{ t('checkout.no_address_desc') }}
                        </p>
                        <UButton color="primary" icon="i-lucide-user" @click="navigateTo(localePath('/profile'))">
                          {{ t('checkout.update_profile') }}
                        </UButton>
                      </div>
                    </div>
                  </section>

                  <USeparator class="opacity-10" />

                  <!-- Note -->
                  <section>
                    <div class="flex items-center gap-3 mb-5">
                      <UIcon name="i-lucide-sticky-note" class="text-xl text-teal-500" />
                      <h2 class="font-black text-lg text-gray-900 dark:text-white uppercase tracking-tight">
                        {{ $t('checkout.note') }}
                      </h2>
                    </div>
                    <div class="relative">
                      <UTextarea v-model="form.note" :placeholder="$t('checkout.note_placeholder')" :rows="3"
                        :maxlength="500" class="w-full" />
                      <span class="text-[10px] text-muted tabular-nums absolute -bottom-5 right-0">
                        {{ form.note?.length || 0 }}/500</span>
                    </div>
                  </section>
                </div>
              </div>

              <!-- Payment & Summary -->
              <div class="lg:col-span-5 space-y-6">
                <!-- Payment Method -->
                <div
                  class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 md:p-6">
                  <div class="flex items-center gap-3 mb-5">
                    <UIcon name="i-lucide-credit-card" class="text-xl text-blue-500" />
                    <h2 class="font-black text-lg text-gray-900 dark:text-white uppercase tracking-tight">
                      {{ $t('checkout.payment_method') }}
                    </h2>
                  </div>

                  <URadioGroup v-model="form.paymentMethod" :items="paymentMethods" variant="table" color="primary">
                    <template #label="{ item }">
                      <div class="flex items-center gap-2">
                        <UIcon :name="item.icon" class="text-xl shrink-0" />
                        <span class="font-bold">{{ item.label }}</span>
                      </div>
                    </template>
                  </URadioGroup>

                  <div v-if="form.paymentMethod === 'banking'"
                    class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div class="space-y-4">
                      <UFormField :label="$t('checkout.select_bank') || 'Bank Account'" required>
                        <USelect v-if="bankOptions.length > 0" v-model="form.bankAccount" :items="bankOptions"
                          value-key="value" label-key="label" class="w-full" />
                        <UInput v-else v-model="form.bankAccount" size="lg"
                          :placeholder="$t('checkout.enter_bank_info')" />
                      </UFormField>

                      <div v-if="selectedBankQr"
                        class="mt-4 flex flex-col items-center p-4 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm">
                        <NuxtImg :src="getImage(selectedBankQr)" class="w-48 h-48 rounded-lg object-contain"
                          alt="Bank QR Code" />
                        <p class="text-[10px] text-gray-500 mt-2 font-medium uppercase tracking-widest">
                          {{ $t('checkout.scan_to_pay') || 'Scan to Pay' }}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Order Summary -->
                <div
                  class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
                  <div class="p-5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
                    <h2 class="font-black text-lg uppercase tracking-tight">
                      {{ $t('checkout.order_summary') }}
                    </h2>
                    <UBadge color="primary" variant="subtle">
                      {{ cart.length }} {{ $t('products.items') }}
                    </UBadge>
                  </div>

                  <div class="p-5 space-y-4">
                    <!-- Items List -->
                    <div class="space-y-3 max-h-[30vh] overflow-y-auto pr-1">
                      <div v-for="item in cartItems" :key="item.itemId" class="flex gap-3 group">
                        <div
                          class="w-12 h-12 rounded-lg bg-gray-50 dark:bg-gray-800 shrink-0 border border-gray-100 dark:border-gray-700 overflow-hidden">
                          <NuxtImg v-if="getImage(item.item?.thumbnail)" :src="getImage(item.item?.thumbnail)"
                            class="w-full h-full object-cover" />
                          <div v-else class="w-full h-full flex items-center justify-center opacity-20">
                            <UIcon name="i-lucide-image" class="text-lg" />
                          </div>
                        </div>
                        <div class="flex-1 min-w-0">
                          <p class="font-bold text-gray-900 dark:text-gray-100 truncate text-xs">
                            {{ getLocalizedValue(item.item?.title) }}
                          </p>
                          <p class="text-[10px] text-gray-400 font-medium mt-0.5">
                            <span class="text-primary-500 font-bold">{{ item.quantity }}</span>
                            × {{ formatCurrency(getItemPrice(item.item)) }}
                          </p>
                        </div>
                        <p class="text-xs font-black text-gray-900 dark:text-white">
                          {{ formatCurrency(getItemPrice(item.item) * item.quantity) }}
                        </p>
                      </div>
                    </div>

                    <div class="hidden md:block pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2">
                      <div class="flex justify-between items-center text-xs text-gray-500">
                        <span>{{ $t('checkout.subtotal') }}({{ getCurrencyCode() }})</span>
                        <span class="font-bold text-gray-900 dark:text-white">
                          {{ formatCurrency(totals.itemsPrice) }}
                        </span>
                      </div>
                      <div class="flex justify-between items-center text-xs">
                        <span class="text-gray-500">{{ $t('checkout.shipping') }}({{ getCurrencyCode() }})</span>
                        <span class="font-bold text-gray-900 dark:text-white">
                          + {{ formatCurrency(form.shippingFee) }}
                        </span>
                      </div>
                      <div v-if="totals.discountAmount > 0"
                        class="flex justify-between items-center text-xs text-red-500">
                        <span>{{ $t('checkout.discount') }}({{ getCurrencyCode() }})</span>
                        <span class="font-bold">- {{ formatCurrency(totals.discountAmount) }}</span>
                      </div>
                    </div>

                    <div
                      class="hidden md:flex bg-gray-50 dark:bg-gray-900/50 p-3 rounded-lg justify-between items-center">
                      <span class="text-xs font-black text-gray-400 uppercase tracking-widest">
                        {{ $t('checkout.total') }}({{ getCurrencyCode() }})
                      </span>
                      <span class="text-xl font-black text-primary-500 tabular-nums">
                        {{ formatCurrency(totals.total) }}
                      </span>
                    </div>

                    <UButton block size="xl" color="primary" variant="soft" :loading="loading" :disabled="!isFormValid"
                      class="hidden md:flex" @click="handleSubmit">
                      {{ $t('checkout.place_order') }}
                    </UButton>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </UScrollArea>
    </div>
    <!-- Absolute Footer (Glassmorphism) - Mobile Only -->
    <div v-if="!orderResult && cart.length > 0"
      class="md:hidden absolute w-full bottom-0 left-0 bg-white/40 dark:bg-gray-900/60 backdrop-blur-xl flex flex-col gap-0 shadow-[0_-15px_30px_-5px_rgba(0,0,0,0.1)] border-t border-white/20 dark:border-gray-800/50 z-30 ring-1 ring-black/5 dark:ring-white/5 p-4 space-y-3">
      <!-- Detailed Summary Section -->
      <div class="space-y-1 border-y border-gray-100/10 dark:border-gray-800/30">
        <div class="flex justify-between items-center text-[10px] text-gray-500 font-medium uppercase tracking-widest">
          <span>{{ $t('checkout.subtotal') }}({{ getCurrencyCode() }})</span>
          <span>{{ formatCurrency(totals.itemsPrice) }}</span>
        </div>
        <div class="flex justify-between items-center text-[10px] text-gray-500 font-medium uppercase tracking-widest">
          <span>{{ $t('checkout.shipping') }}({{ getCurrencyCode() }})</span>
          <span class="text-gray-900 dark:text-white">+{{ formatCurrency(form.shippingFee) }}</span>
        </div>
        <div v-if="totals.discountAmount > 0"
          class="flex justify-between items-center text-[10px] text-red-500 font-medium uppercase tracking-widest">
          <span>{{ $t('checkout.discount') }}({{ getCurrencyCode() }})</span>
          <span>-{{ formatCurrency(totals.discountAmount) }}</span>
        </div>
      </div>
      <!-- Top Row: Total -->
      <div class="flex items-center justify-between">
        <span class="text-xs font-black text-gray-400 uppercase tracking-widest leading-none">
          {{ $t('checkout.total') }}({{ getCurrencyCode() }})
        </span>
        <span class="text-2xl font-black text-primary-500 tracking-tighter leading-none">
          {{ formatCurrency(totals.total) }}
        </span>
      </div>
      <!-- Action: Block Button -->
      <UButton block size="xl" color="primary" class="font-bold rounded-2xl shadow-lg shadow-primary-500/20 py-4"
        :loading="loading" :disabled="!isFormValid" @click="handleSubmit">
        {{ $t('checkout.place_order') }}
      </UButton>
    </div>
  </div>

  <!-- Payment Info Modal -->
  <UModal v-model:open="showPaymentModal">
    <template #body>
      <UCard>
        <template #header>
          <div class="text-center">
            <div
              class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-900/30 text-blue-500 mb-4 border border-blue-100 dark:border-blue-800">
              <UIcon name="i-lucide-landmark" class="text-2xl" />
            </div>
            <h2 class="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tight">
              {{ $t('checkout.payment_info') }}
            </h2>
          </div>
        </template>

        <div v-if="paymentInfo" class="p-6 space-y-6">
          <div v-if="paymentInfo.qrCode" class="flex justify-center">
            <NuxtImg :src="getImage(paymentInfo.qrCode)" alt="QR Code" class="w-48 h-48" />
          </div>

          <div class="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl space-y-3">
            <div v-if="paymentInfo.bankName" class="grid grid-cols-2 gap-y-2 text-xs">
              <span class="text-gray-500">{{ $t('checkout.bank_name') }}</span>
              <span class="font-bold text-right">{{ paymentInfo.bankName }}</span>
              <span class="text-gray-500">{{ $t('checkout.account_number') }}</span>
              <span class="font-bold text-right font-mono text-sm">{{ paymentInfo.number }}</span>
              <span class="text-gray-500">{{ $t('checkout.account_name') }}</span>
              <span class="font-bold text-right uppercase">{{ paymentInfo.owner }}</span>
            </div>

            <USeparator class="opacity-10" />

            <div class="flex justify-between items-center">
              <span class="text-gray-500 text-xs">{{ $t('checkout.amount') }}</span>
              <span class="font-black text-primary-500 text-lg">{{ formatCurrency(paymentInfo.amount) }}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-gray-500 text-xs">{{ $t('checkout.transfer_content') }}</span>
              <span class="font-black font-mono text-xs bg-white dark:bg-gray-900 px-2 py-1 rounded">{{
                paymentInfo.transferContent }}</span>
            </div>
          </div>

          <p class="text-[10px] text-center text-gray-500 italic leading-relaxed">
            {{ $t('checkout.payment_instruction') }}
          </p>
        </div>

        <template #footer>
          <UButton block size="lg" color="primary" @click="showPaymentModal = false">
            {{ $t('common.close') }}
          </UButton>
        </template>
      </UCard>
    </template>
  </UModal>
</template>
