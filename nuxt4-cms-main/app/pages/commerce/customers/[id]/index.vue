<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { fetchCustomer, loading } = useAdminCustomer()

const customerId = route.params.id as string
const customer = ref<any>(null)
const showHistory = ref(false)
const showOrders = ref(false)

onMounted(async () => {
  const data = await fetchCustomer(customerId)
  if (data) customer.value = data
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate">
        <UButton :to="localePath('/commerce/customers')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('customers.details') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ customer ? (customer.profile?.fullName || customer.fullName || customer.username) : '' }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('customers.recent_orders')">
          <UButton color="info" variant="soft" icon="i-lucide-shopping-bag" :label="$t('customers.recent_orders')"
            @click="showOrders = true" />
        </UTooltip>
        <UTooltip :text="$t('common.edit')">
          <UButton v-if="customer" icon="i-lucide-pencil" variant="soft" color="primary" :label="$t('common.edit')"
            :to="localePath(`/commerce/customers/${customerId}/edit`)" />
        </UTooltip>
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto">
      <div v-if="loading.item && !customer" class="p-4 sm:p-6 space-y-4">
        <USkeleton class="h-8 w-1/3" />
        <USkeleton class="h-64 w-full" />
      </div>
      <LazyCommerceCustomersCustomerDetails v-else-if="customer" :customer-id="customerId" :item="customer" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl border-t border-gray-200 dark:border-gray-800">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton color="info" variant="soft" icon="i-lucide-shopping-bag" @click="showOrders = true" />
      <UButton v-if="customer" icon="i-lucide-pencil" variant="soft" color="primary" :label="$t('common.edit')"
        :to="localePath(`/commerce/customers/${customerId}/edit`)" class="flex-1 justify-center" />
    </div>

    <LazyCommerceCustomersOrdersModal v-if="customerId" v-model="showOrders" :customer-id="customerId" />
    <LazySharedHistoryModal v-if="customerId" v-model="showHistory"
      :url="`/api/v1/admin/commerce/customers/${customerId}/history`" />
  </div>
</template>
