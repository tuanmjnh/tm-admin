<script setup lang="ts">
/**
 * @file CustomerDetails.vue
 * @description A comprehensive component to display customer details, orders summary, and profile.
 */

const props = defineProps<{
  customerId?: string
  item?: any
}>()

const { t } = useI18n()
const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const { fetchCustomer, loading, currentCustomer, addressTitleOptions } = useAdminCustomer()

const currentItem = ref<any>(props.item || null)
const showOrders = ref(false)

const init = async () => {
  if (props.customerId) {
    await fetchCustomer(props.customerId)
    currentItem.value = currentCustomer.value
    // console.log(currentItem.value)
  }
}

onMounted(() => {
  init()
})

watch(() => props.customerId, () => {
  init()
})

const getStatusColor = (active?: boolean) => {
  return active ? 'success' : 'neutral'
}

const getAddressTitle = (type?: string) => {
  return addressTitleOptions.value.find((t) => t.value === type)?.label || type
}

const tabs = [
  { label: t('customers.profile'), icon: 'i-lucide-user', slot: 'profile' },
  { label: t('common.addresses'), icon: 'i-lucide-map-pin', slot: 'addresses' },
  { label: t('customers.activity'), icon: 'i-lucide-activity', slot: 'activity' }
]

defineEmits(['close'])

const customer = computed(() => {
  if (!currentItem.value) return null
  // Case 1: Item is a Customer doc (has populated userId)
  if (currentItem.value.userId && typeof currentItem.value.userId === 'object') {
    const user = currentItem.value.userId
    return {
      ...currentItem.value,
      ...user, // Flattens profile, email, username etc. from User
      realCustomerId: currentItem.value._id,
      _id: currentItem.value._id
    }
  }
  // Case 2: Item is a User doc (has populated customerId) - legacy/fallback
  if (currentItem.value.customerId && typeof currentItem.value.customerId === 'object') {
    return {
      ...currentItem.value,
      ...currentItem.value.customerId,
      realCustomerId: currentItem.value.realCustomerId || currentItem.value.customerId?._id,
      _id: currentItem.value._id || currentItem.value.customerId?._id
    }
  }
  return currentItem.value
})
</script>

<template>
  <div class="flex flex-col h-full bg-white dark:bg-gray-900 md:bg-transparent md:dark:bg-transparent">
    <!-- Loading -->
    <div v-if="loading.item" class="p-6 space-y-6">
      <div class="flex gap-6">
        <USkeleton class="w-24 h-24 rounded-full" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-8 w-1/2" />
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Data -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header / Profile Summary -->
      <div class="pb-6 shrink-0 pt-2 px-4 md:px-6">
        <div class="flex gap-4 md:gap-6 items-center">
          <div class="relative">
            <UAvatar :src="getImage(customer?.avatar || customer?.profile?.avatar)"
              :alt="customer?.fullName || customer?.username || customer?.profile?.fullName" size="3xl"
              class="w-20 h-20 md:w-24 md:h-24 ring-4 ring-gray-50 dark:ring-gray-800 shadow-sm rounded-2xl" />
            <div class="absolute -bottom-1 -right-1">
              <UBadge :color="getStatusColor(customer?.isActive)" size="xs" variant="solid"
                class="rounded-full h-4 w-4 p-0 flex items-center justify-center border-2 border-white dark:border-gray-950" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex flex-col md:flex-row md:items-center gap-x-2 gap-y-1">
              <h3 class="text-base md:text-xl font-black text-gray-900 dark:text-gray-100 leading-tight truncate">
                {{ customer?.fullName || customer?.profile?.fullName || customer?.username }}
              </h3>
              <UBadge size="sm" variant="soft" color="primary" class="w-fit font-bold uppercase tracking-wider">
                {{ customer?.customerSegment?.title || $t('customers.standard_member') }}
              </UBadge>
            </div>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-500">
              <div class="flex items-center gap-1.5 min-w-0">
                <UIcon name="i-lucide-mail" class="w-4 h-4 text-gray-400" />
                <span class="truncate">{{ customer?.email }}</span>
              </div>
              <div v-if="customer?.phone || customer?.profile?.phone" class="flex items-center gap-1.5">
                <UIcon name="i-lucide-phone" class="w-4 h-4 text-gray-400" />
                <span>{{ customer.phone || customer.profile?.phone }}</span>
              </div>
            </div>
            <div class="flex items-center gap-4 mt-3">
              <div class="flex flex-col">
                <span class="text-[9px] uppercase font-bold text-gray-400 tracking-[0.15em] leading-none mb-1">
                  {{ $t('customers.loyalty_points') }}
                </span>
                <div class="flex items-center gap-1">
                  <span class="text-sm font-black text-primary-600 dark:text-primary-400">
                    {{ (customer?.loyaltyPoints || 0).toLocaleString() }}
                  </span>
                  <UIcon name="i-lucide-award" class="size-3 text-orange-400" />
                </div>
              </div>
              <div class="w-px h-6 bg-gray-100 dark:bg-gray-800" />
              <div class="flex flex-col">
                <span class="text-[9px] uppercase font-bold text-gray-400 tracking-[0.15em] leading-none mb-1">
                  {{ $t('customers.customer_code') }}
                </span>
                <span class="text-sm font-mono font-bold text-gray-500 dark:text-gray-300">
                  {{ customer?.code || '-' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 min-h-0 flex flex-col p-4 md:p-6 pt-2">
        <UTabs :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar pr-2' }">
          <template #profile>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-8 pr-1">
              <!-- Left Column: Social & Bank -->
              <div class="space-y-6">
                <!-- Social -->
                <div class="space-y-3">
                  <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    <UIcon name="i-lucide-share-2" class="text-primary-500" />
                    {{ $t('customers.social_networks') || 'Social networks' }}
                  </div>
                  <div v-if="(customer?.social?.length || customer?.profile?.social?.length)"
                    class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800">
                    <div class="flex flex-wrap gap-2">
                      <UButton v-for="s in (customer?.social || customer?.profile?.social || [])" :key="s.platform"
                        variant="soft" color="neutral" size="xs" :icon="s.icon || `i-lucide-share-2`" :to="s.url"
                        target="_blank">
                        {{ s.platform }}
                      </UButton>
                    </div>
                  </div>
                  <div v-else
                    class="p-8 bg-gray-50/50 dark:bg-gray-800/20 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-center text-gray-400 text-xs italic">
                    {{ $t('common.no_social_links') }}
                  </div>
                </div>

                <!-- Bank Accounts -->
                <div class="space-y-3">
                  <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    <UIcon name="i-lucide-banknote" class="text-primary-500" />
                    {{ $t('customers.bank_accounts') }}
                  </div>
                  <div v-if="(customer?.bankAccounts?.length || customer?.profile?.bankAccounts?.length)"
                    class="space-y-3">
                    <div v-for="(bank, idx) in (customer?.bankAccounts || customer?.profile?.bankAccounts || [])"
                      :key="idx"
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 relative group transition-all hover:shadow-sm">
                      <UBadge v-if="bank.isDefault" size="xs" color="primary" class="absolute top-3 right-3">
                        {{ $t('common.default') }}
                      </UBadge>
                      <div class="flex items-start gap-4">
                        <div v-if="getImage(bank.qrCode)"
                          class="grow-0 shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-800 bg-white p-1">
                          <NuxtImg :src="getImage(bank.qrCode)" class="w-full h-full object-contain" />
                        </div>
                        <div class="flex-1 min-w-0 space-y-1">
                          <div
                            class="text-[11px] font-black uppercase text-primary-600 dark:text-primary-400 leading-tight">
                            {{ bank.bankName }}
                          </div>
                          <div class="text-sm font-mono font-bold text-gray-900 dark:text-white">
                            {{ bank.number }}
                          </div>
                          <div class="flex items-center gap-1.5 text-[10px] text-gray-500 font-medium">
                            <UIcon name="i-lucide-user" class="size-3" />
                            {{ bank.owner }}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div v-else
                    class="p-5 bg-gray-50/50 dark:bg-gray-800/20 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-center text-gray-400 text-xs italic">
                    {{ $t('customers.no_bank_accounts') }}
                  </div>
                </div>
              </div>

              <!-- Right Column: Notes & System Info -->
              <div class="space-y-6">
                <!-- Notes -->
                <div class="space-y-3">
                  <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    <UIcon name="i-lucide-notebook" class="text-primary-500" />
                    {{ $t('customers.notes') }}
                  </div>
                  <div
                    class="p-5 bg-yellow-50/30 dark:bg-yellow-950/10 rounded-2xl border border-yellow-200 dark:border-yellow-900/50 text-sm text-gray-600 dark:text-gray-400 italic min-h-[135px] max-h-[135px] md:max-h-[135px] overflow-y-auto">
                    {{ customer?.note || $t('customers.no_notes') }}
                  </div>
                </div>

                <!-- System Info -->
                <div class="space-y-3">
                  <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    <UIcon name="i-lucide-settings-2" class="text-primary-500" />
                    {{ $t('users.system_info') }}
                  </div>
                  <div
                    class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                    <div class="flex justify-between text-xs">
                      <span class="text-xs text-gray-400 font-bold tracking-tighter">
                        {{ $t('common.created_at') }}
                      </span>
                      <div class="flex items-center gap-1">
                        <span class="font-medium text-gray-500 dark:text-gray-300">
                          {{ formatDate(customer?.createdAt) }}
                        </span>
                        <UIcon name="i-lucide-calendar" class="size-3 text-gray-400" />
                      </div>
                    </div>
                    <div class="flex justify-between text-xs">
                      <span class="text-xs text-gray-400 font-bold tracking-tighter">
                        {{ $t('users.last_login') }}
                      </span>
                      <div v-if="customer?.lastLoginAt || customer?.lastLogin" class="flex items-center gap-1">
                        <span class="font-medium text-gray-500 dark:text-gray-300">
                          {{ formatDate(customer?.lastLoginAt || customer?.lastLogin) }}
                        </span>
                        <UIcon name="i-lucide-calendar-check" class="size-3 text-gray-400" />
                      </div>
                      <div v-else class="flex items-center gap-1">
                        <span class="font-medium text-gray-500 dark:text-gray-300">
                          {{ $t('users.not_login') }}
                        </span>
                        <UIcon name="i-lucide-calendar-x" class="size-3 text-gray-400" />
                      </div>
                    </div>
                    <div class="flex justify-between text-xs">
                      <span class="text-xs text-gray-400 font-bold tracking-tighter">
                        {{ $t('users.last_login_ip') }}
                      </span>
                      <div class="flex items-center gap-1">
                        <span class="font-medium text-gray-500 dark:text-gray-300">
                          {{ customer?.lastLoginIp || '-' }}
                        </span>
                        <UIcon name="i-lucide-map-pin" class="size-3 text-gray-400" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template #addresses>
            <div class="space-y-4 pr-1">
              <div class="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
                <div class="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <UIcon name="i-lucide-map-pin" class="text-primary-500" />
                  {{ $t('common.addresses') }}
                  <span class="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400">
                    {{ customer?.addresses?.length || 0 }}
                  </span>
                </div>
              </div>

              <div v-if="customer?.addresses?.length" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div v-for="(addr, idx) in (customer?.addresses as any[])" :key="idx"
                  class="p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 relative group transition-all hover:ring-2 hover:ring-primary-500/20 hover:border-primary-500/30">
                  <UBadge v-if="addr.isDefault" size="sm" color="primary" variant="subtle"
                    class="absolute top-4 right-4">
                    {{ $t('common.default') }}
                  </UBadge>

                  <div class="space-y-4">
                    <div class="flex items-center gap-2">
                      <div class="p-1.5 rounded-lg bg-primary-50 dark:bg-primary-900/30">
                        <UIcon
                          :name="addr.title === 'office' ? 'i-lucide-building' : (addr.title === 'home' ? 'i-lucide-home' : 'i-lucide-map-pin')"
                          class="flex size-4 text-primary-500" />
                      </div>
                      <span class="text-xs font-black uppercase text-gray-700 dark:text-gray-300">
                        {{ getAddressTitle(addr.title) }}
                      </span>
                    </div>

                    <div class="space-y-3">
                      <div class="flex items-center gap-3">
                        <div
                          class="size-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
                          <UIcon name="i-lucide-user" class="size-4 text-gray-400" />
                        </div>
                        <div class="flex flex-col min-w-0">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none mb-1">
                            {{ $t('profile.full_name') }}
                          </span>
                          <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
                            {{ addr.recipientName }}
                          </span>
                        </div>
                      </div>

                      <div class="flex items-center gap-3">
                        <div
                          class="size-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
                          <UIcon name="i-lucide-phone" class="size-4 text-gray-400" />
                        </div>
                        <div class="flex flex-col min-w-0">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none mb-1">
                            {{ $t('common.phone') }}
                          </span>
                          <span class="text-sm font-bold text-gray-900 dark:text-white font-mono">
                            {{ addr.phone }}
                          </span>
                        </div>
                      </div>

                      <div class="flex gap-3">
                        <div
                          class="size-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0 mt-1">
                          <UIcon name="i-lucide-map" class="size-4 text-gray-400" />
                        </div>
                        <div class="flex flex-col min-w-0">
                          <span class="text-[10px] uppercase font-bold text-gray-400 leading-none mb-1">
                            {{ $t('common.address') }}
                          </span>
                          <div class="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                            <span class="font-bold block">{{ addr.street }}</span>
                            <span class="text-xs text-gray-500">
                              {{ [addr.ward, addr.district, addr.city, addr.country].filter(Boolean).join(', ') }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div v-else
                class="flex flex-col items-center justify-center py-20 px-4 bg-gray-50/50 dark:bg-gray-800/20 rounded-3xl border-2 border-dashed border-gray-200 dark:border-gray-800">
                <div class="size-16 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-4">
                  <UIcon name="i-lucide-map-pin-off" class="size-8 text-gray-300" />
                </div>
                <h3 class="text-base font-bold text-gray-900 dark:text-white mb-1">
                  {{ $t('customers.no_addresses') }}
                </h3>
                <p class="text-sm text-gray-500 text-center max-w-xs">
                  {{ $t('customers.no_addresses_desc') || "This customer hasn't added any addresses yet." }}
                </p>
              </div>
            </div>
          </template>

          <template #activity>
            <div class="space-y-8 pr-1">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  class="p-6 bg-primary-50 dark:bg-primary-950/30 rounded-2xl border border-primary-100 dark:border-primary-900/50 flex flex-col items-center gap-2">
                  <UIcon name="i-lucide-shopping-cart" class="w-8 h-8 text-primary-500 mb-2" />
                  <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest">
                    {{ $t('customers.total_orders') }}
                  </span>
                  <span class="text-2xl font-black text-gray-900 dark:text-white">
                    {{ customer?.metrics?.totalOrders || 0 }}
                  </span>
                </div>
                <div
                  class="p-6 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 flex flex-col items-center gap-2">
                  <UIcon name="i-lucide-wallet" class="w-8 h-8 text-emerald-500 mb-2" />
                  <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest">
                    {{ $t('customers.total_spent') }}
                  </span>
                  <span class="text-2xl font-black text-gray-900 dark:text-white">
                    {{ formatCurrency(customer?.metrics?.totalSpent || 0) }}
                  </span>
                </div>
              </div>

              <div class="space-y-4">
                <div class="flex items-center justify-between">
                  <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <UIcon name="i-lucide-list-checks" class="text-amber-500" />
                    {{ $t('customers.recent_orders') }}
                  </div>
                  <UButton size="xs" variant="link" color="primary" @click="showOrders = true">
                    {{ $t('customers.view_all_orders') }}
                  </UButton>
                </div>

                <!-- Recent Orders List -->
                <div v-if="customer?.recentOrders?.length" class="space-y-3">
                  <div v-for="order in customer.recentOrders" :key="order._id"
                    class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 flex items-center justify-between group hover:border-primary-200 dark:hover:border-primary-800 transition-colors">
                    <div class="flex flex-col gap-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-bold text-gray-900 dark:text-white font-mono uppercase">
                          #{{ order.code || order._id.slice(-6) }}
                        </span>
                        <UBadge :color="order.orderStatus === 'completed' ? 'success' : 'neutral'" variant="soft"
                          size="xs" class="capitalize">
                          {{ $t(`common.${order.orderStatus}`) }}
                        </UBadge>
                      </div>
                      <div class="flex items-center gap-2 text-[10px] text-gray-400">
                        <UIcon name="i-lucide-calendar" class="size-3" />
                        {{ formatDate(order.createdAt) }}
                      </div>
                    </div>
                    <div class="flex flex-col items-end gap-1">
                      <span class="text-sm font-black text-primary-600 dark:text-primary-400">
                        {{ formatCurrency(order.totalAmount) }}
                      </span>
                      <span class="text-[10px] text-gray-400">
                        {{ order.items?.length || 0 }} {{ $t('products.items', order.items?.length) }}
                      </span>
                    </div>
                  </div>
                  <UButton block variant="soft" color="neutral" icon="i-lucide-list" @click="showOrders = true">
                    {{ $t('customers.view_all_orders') }}
                  </UButton>
                </div>

                <!-- Empty State -->
                <div v-else
                  class="p-8 bg-gray-50/50 dark:bg-gray-800/20 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-center">
                  <div class="flex flex-col items-center gap-2 text-gray-400">
                    <UIcon name="i-lucide-shopping-bag" class="size-8 opacity-20" />
                    <span class="text-xs italic">{{ $t('customers.no_recent_orders') }}</span>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </UTabs>
      </div>
    </div>

    <!-- Orders Modal -->
    <LazyCommerceCustomersOrdersModal v-if="customer && showOrders" v-model="showOrders"
      :customer-id="customer.realCustomerId || customer._id" />
  </div>
</template>
