<script setup lang="ts">
const localePath = useLocalePath()
const { getInitialFormData, saveCustomer, loading } = useAdminCustomer()
const { fetchSegments, segments } = useAdminCustomerSegment()
const segmentOptions = computed(() => segments.value)
const formRef = ref()
const form = ref(getInitialFormData())
const { duplicateState, clearDuplicateData } = useDuplicateData()

const create = async () => {
  const success = await saveCustomer(form.value)
  if (success) {
    navigateTo(localePath('/commerce/customers'))
  }
}

// Check for duplicate data (Synchronous in setup)
if (duplicateState.value) {
  const source = duplicateState.value as any
  form.value = {
    ...getInitialFormData(),
    fullName: source.userId?.profile?.fullName || '',
    phone: source.userId?.profile?.phone || '',
    gender: source.userId?.profile?.gender || 'other',
    birthday: source.userId?.profile?.birthday,
    avatar: source.userId?.profile?.avatar,
    bio: source.userId?.profile?.bio || '',
    address: source.userId?.profile?.address || '',
    city: source.userId?.profile?.city || '',
    country: source.userId?.profile?.country || 'Vietnam',
    customerSegment: source.customerSegment?._id || source.customerSegment || null,
    isActive: source.isActive,
    note: source.note || '',
    email: '' // Reset email to avoid conflict
  }

  if (form.value.fullName) {
    form.value.fullName = `${form.value.fullName} (Copy)`
  }
  clearDuplicateData()
}

onMounted(async () => {
  await fetchSegments()
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center w-full md:w-auto gap-2">
        <UButton :to="localePath('/commerce/customers')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('customers.create') }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
        <UButton type="submit" color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
          :label="$t('common.create')" @click="formRef?.submit()" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazyCommerceCustomersFormBase ref="formRef" v-model="form" :segment-options="segmentOptions" :is-editing="false"
        @submit="create" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton type="submit" color="primary" variant="soft" :loading="loading.action" icon="i-lucide-cloud-check"
        :label="$t('common.create')" class="flex-1 justify-center" @click="formRef?.submit()" />
    </div>
  </div>
</template>
