<script setup lang="ts">
const route = useRoute()
const { currentRights } = usePermission('/commerce/customers')
const localePath = useLocalePath()

const { fetchCustomer, currentCustomer, saveCustomer, loading } = useAdminCustomer()
const { fetchSegments, segments } = useAdminCustomerSegment()

const showHistory = ref(false)
const showOrders = ref(false)

const customerId = route.params.id as string

// Form State - Initialize early to avoid ReferenceError
const form = ref<any>({})

// Fetch Customer & Segments
await fetchCustomer(customerId)
const customer = computed(() => currentCustomer.value)

onMounted(async () => {
  await fetchSegments()
})
const segmentOptions = computed(() => segments.value)

// Initialize form
watch(() => customer.value, (newVal) => {
  const data = newVal
  if (data) {
    form.value = {
      _id: data._id,
      fullName: data.fullName,
      email: data.email,
      phone: data.phone || '',
      loyaltyPoints: data.loyaltyPoints || 0,
      isActive: data.isActive,
      note: data.note || '',
      customerSegment: (typeof data.customerSegment === 'object' ? data.customerSegment?._id : data.customerSegment),
      avatar: data.avatar,
      social: data.social ? data.social.map((s: any) => ({ ...s })) : [],
      addresses: data.addresses ? data.addresses.map((a: any) => ({ ...a })) : [], // Preserve addresses if needed in form
      // address: data.address || '',
      city: data.city || '',
      country: data.country || 'Vietnam'
    }
  }
}, { immediate: true })

const onSave = async () => {
  if (!currentRights.value.edit) return
  const success = await saveCustomer(form.value)
  if (success) navigateTo(localePath('/commerce/customers'))
}
</script>

<template>
  <div v-if="customer" class="flex flex-col h-full overflow-hidden">
    <!-- Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center w-full md:w-auto gap-2 min-w-0 px-1">
        <UButton :to="localePath('/commerce/customers')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <UAvatar :src="(typeof customer.avatar === 'string' ? customer.avatar : customer.avatar?.url) || undefined"
          :alt="customer.fullName" size="sm" />
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ customer.fullName }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ customer.email }}
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
        <UTooltip :text="$t('common.history')">
          <UButton v-if="currentRights.history" color="secondary" variant="ghost" icon="i-lucide-history"
            :loading="loading.action" @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('common.details')">
          <UButton icon="i-lucide-eye" variant="soft" color="warning" :label="$t('common.details')"
            :to="localePath(`/commerce/customers/${route.params.id}`)" />
        </UTooltip>
        <UTooltip :text="$t('customers.recent_orders')">
          <UButton color="info" variant="soft" icon="i-lucide-shopping-bag" :label="$t('customers.recent_orders')"
            :loading="loading.action" @click="showOrders = true" />
        </UTooltip>
        <UButton v-if="currentRights.edit" variant="soft" color="primary" :loading="loading.action"
          icon="i-lucide-cloud-check" :label="$t('common.save_changes')" @click="onSave" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazyCommerceCustomersFormBase v-model="form" :segment-options="segmentOptions" :is-editing="true"
        @submit="onSave" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton v-if="currentRights.history" color="secondary" variant="soft" icon="i-lucide-history"
        @click="showHistory = true" />
      <UButton icon="i-lucide-eye" variant="soft" color="warning"
        :to="localePath(`/commerce/customers/${route.params.id}`)" />
      <UButton color="info" variant="soft" icon="i-lucide-shopping-bag" @click="showOrders = true" />
      <UButton v-if="currentRights.edit" variant="soft" color="primary" :loading="loading.action"
        icon="i-lucide-cloud-check" :label="$t('common.save_changes')" class="flex-1 justify-center" @click="onSave" />
    </div>

    <LazyCommerceCustomersOrdersModal v-model="showOrders" :customer-id="customerId" />
    <LazySharedHistoryModal v-model="showHistory" :url="`/api/v1/admin/commerce/customers/${customerId}/history`" />
  </div>
</template>
