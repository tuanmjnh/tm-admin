<script setup lang="ts">
import type { CustomerInput } from '~~/shared/schemas/customer'

const props = defineProps<{
  itemId: string
  item?: any | null
}>()

const emit = defineEmits(['close', 'success'])

const { t } = useI18n()
const { fetchCustomer, saveCustomer, loading: adminLoading } = useAdminCustomer()
const { fetchSegments, segments } = useAdminCustomerSegment()

const formRef = ref()
const form = ref<any>(null)
const isFetching = ref(false)

const segmentOptions = computed(() => {
  return (segments.value || []).map(s => ({
    label: s.title,
    value: s._id
  }))
})

const initForm = async () => {
  if (props.item) {
    // If we have the item from the list, it might have userId mapping.
    // We need to map it back to CustomerInput format.
    const item = props.item
    form.value = {
      _id: item._id,
      fullName: item.userId?.profile?.fullName || item.fullName || '',
      email: item.userId?.email || item.email || '',
      phone: item.userId?.profile?.phone || item.phone || '',
      avatar: item.userId?.profile?.avatar || item.avatar || undefined,
      isActive: item.isActive ?? true,
      customerSegment: item.customerSegment?._id || item.customerSegment || null,
      loyaltyPoints: item.loyaltyPoints || 0,
      note: item.note || '',
      gender: item.userId?.profile?.gender || item.gender || 'other',
      birthday: item.userId?.profile?.birthday || item.birthday || undefined,
      city: item.userId?.profile?.city || item.city || '',
      country: item.userId?.profile?.country || item.country || 'Vietnam'
    }
    return
  }

  isFetching.value = true
  try {
    const res = await fetchCustomer(props.itemId)
    if (res) {
      // Mapping handled by getInitialFormData pattern if needed, but here we just use it
      form.value = { ...res }
    }
  } finally {
    isFetching.value = false
  }
}

onMounted(async () => {
  if (!segments.value.length) {
    await fetchSegments({ limit: 100 })
  }
  initForm()
})

const handleSubmit = async () => {
  if (!form.value) return

  const success = await saveCustomer(form.value)
  if (success) {
    emit('success')
    emit('close')
  }
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <div v-if="isFetching || !form" class="space-y-4">
    <USkeleton class="h-10 w-full" />
    <USkeleton class="h-24 w-full" />
    <div class="grid grid-cols-2 gap-4">
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-10 w-full" />
    </div>
    <USkeleton class="h-10 w-full" />
  </div>

  <UForm v-else ref="formRef" :state="form" class="space-y-6" @submit="handleSubmit">
    <!-- Header Bar: Active Status -->
    <div
      class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
      <div class="flex items-center gap-2">
        <UBadge :color="form.isActive ? 'primary' : 'neutral'" variant="subtle" size="sm"
          class="uppercase font-bold tracking-wider">
          {{ form.isActive ? $t('common.active') : $t('common.inactive') }}
        </UBadge>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[10px] font-bold uppercase text-gray-400">{{ $t('common.active') }}</span>
        <USwitch v-model="form.isActive" size="sm" />
      </div>
    </div>

    <!-- Section 1: Personal Info -->
    <div class="grid grid-cols-1 md:grid-cols-12 gap-6">
      <!-- Avatar -->
      <div class="md:col-span-4 flex flex-col gap-2">
        <div class="relative group">
          <LazyMediaGallery v-model="form.avatar" size="100%x180" :multiple="false" accept="image/*"
            :drop-text="$t('common.avatar')" />
        </div>
      </div>

      <!-- Basic Info -->
      <div class="md:col-span-8 flex flex-col gap-4">
        <UFormField :label="$t('users.full_name')" name="fullName" required>
          <UInput v-model="form.fullName" class="w-full" :placeholder="$t('users.full_name')" v-format-text:words />
        </UFormField>

        <UFormField :label="$t('users.email')" name="email" required>
          <UInput v-model="form.email" type="email" class="w-full" placeholder="email@example.com" v-format-text />
        </UFormField>

        <UFormField :label="$t('common.phone')" name="phone">
          <UInput v-model="form.phone" class="w-full" placeholder="09xx..." v-format-text />
        </UFormField>
      </div>
    </div>

    <!-- Section 2: Account & Details -->
    <UCard :ui="{ body: 'p-4 space-y-6' }">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UFormField :label="$t('customers.segment')" name="customerSegment">
          <USelectMenu v-model="form.customerSegment" :items="segmentOptions" value-key="value" label-key="label"
            class="w-full" searchable :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
            <template #empty>{{ $t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>

        <UFormField :label="$t('customers.loyalty_points')" name="loyaltyPoints">
          <UInputNumber v-model="form.loyaltyPoints" class="w-full" :min="0" />
        </UFormField>

        <UFormField :label="$t('users.gender')" name="gender">
          <USelect v-model="form.gender" :items="[
            { label: $t('users.gender_male'), value: 'male' },
            { label: $t('users.gender_female'), value: 'female' },
            { label: $t('users.gender_other'), value: 'other' }
          ]" class="w-full" />
        </UFormField>

        <UFormField :label="$t('users.birthday')" name="birthday">
          <LazyInputsInputDate v-model="form.birthday" class="w-full" />
        </UFormField>

        <UFormField :label="$t('common.note')" name="note" class="col-span-full">
          <UTextarea v-model="form.note" :rows="3" autoresize class="w-full" :placeholder="$t('common.note')"
            v-format-text:first />
        </UFormField>
      </div>
    </UCard>
  </UForm>
</template>
