<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import type { CustomerInput } from '~~/shared/schemas/customer'

const props = defineProps<{
  modelValue?: any
  placeholder?: string
  multiple?: boolean
}>()

const emit = defineEmits(['update:modelValue'])

const { customers, fetchCustomers, saveCustomer, getInitialFormData, loading: customerLoading } = useAdminCustomer()
const { segments, fetchSegments } = useAdminCustomerSegment()

// Selection Logic
const searchTerm = ref('')
const loading = ref(false)
const options = computed(() => {
  return customers.value.map((c: any) => ({
    customerId: c._id,
    userId: c.userId?._id || c.userId,
    label: c.userId?.profile?.fullName || c.userId?.username || c.username || 'Unknown',
    phone: c.userId?.profile?.phone || '',
    email: c.userId?.email || '',
    address: c.userId?.profile?.address || '',
    avatar: {
      src: getImage(c.userId?.profile?.avatar || c.userId?.avatar),
      alt: c.userId?.profile?.fullName || c.userId?.username
    },
    raw: c
  }))
})

const selected = computed({
  get: () => {
    if (!props.modelValue) return null
    const id = typeof props.modelValue === 'object' ? props.modelValue.customerId : props.modelValue
    return options.value.find(opt => opt.customerId === id) || (typeof props.modelValue === 'object' ? props.modelValue : { customerId: props.modelValue })
  },
  set: (val: any) => {
    emit('update:modelValue', val)
  }
})

// Find rich data for selected item to show in leading slot
const selectedItem = computed(() => {
  if (!selected.value || props.multiple) return null
  const customerId = (selected.value as any).customerId
  return options.value.find(opt => opt.customerId === customerId) || selected.value
})

const onSearch = useDebounceFn(async (q: string) => {
  loading.value = true
  try {
    await fetchCustomers({ q, limit: 20, sort: 'username' }, true)
  } finally {
    loading.value = false
  }
}, 500)

// Form Logic
const isFormOpen = ref(false)
const isSaving = ref(false)
const formState = ref<CustomerInput>(getInitialFormData())
const isEditing = ref(false)

const openCreate = () => {
  formState.value = getInitialFormData()
  isEditing.value = false
  isFormOpen.value = true
}

const openEdit = () => {
  if (!selectedItem.value) return
  const customer = selectedItem.value.raw
  const user = customer.userId || {}

  if (customer) {
    // Map customer model to form input
    formState.value = {
      ...getInitialFormData(),
      _id: customer._id,
      userId: user._id,
      email: user.email,
      fullName: user.profile?.fullName || '',
      phone: user.profile?.phone || '',
      gender: user.profile?.gender || 'other',
      avatar: user.profile?.avatar,
      address: user.profile?.address || '',
      city: user.profile?.city || '',
      country: user.profile?.country || 'Vietnam',
      customerSegment: customer.customerSegment?._id || customer.customerSegment,
      isActive: customer.isActive,
      note: customer.note || '',
      addresses: customer.addresses || [],
      social: user.profile?.social || []
    }
    isEditing.value = true
    isFormOpen.value = true
  }
}

const onSubmit = async () => {
  isSaving.value = true
  try {
    const result = await saveCustomer(formState.value)
    if (result) {
      isFormOpen.value = false
      // If creating, we might want to select the new customer
      if (!isEditing.value) {
        const newVal = {
          customerId: (result as any)._id,
          userId: (result as any).userId?._id || (result as any).userId
        }
        selected.value = newVal
      }
      // Refresh list
      await onSearch(searchTerm.value)
    }
  } finally {
    isSaving.value = false
  }
}
// watch(() => selected.value, (val) => {
//   console.log(val)
// })
onMounted(async () => {
  if (customers.value.length === 0) await onSearch('')
  if (segments.value.length === 0) fetchSegments()
})
</script>

<template>
  <div class="flex gap-2 w-full">
    <USelectMenu v-model="selected" v-model:search-term="searchTerm" :items="options" :multiple="multiple" searchable
      :loading="loading" by="customerId" :ignoreFilter="true" class="flex-1" :avatar="selectedItem?.avatar"
      :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" clear
      :placeholder="placeholder || $t('customers.select')" trailing-icon="i-lucide-user" @update:search-term="onSearch">
      <!-- <template #leading="{ ui }">
        <UAvatar v-if="selectedItem" v-bind="selectedItem.avatar" :size="(ui.leadingAvatarSize() as any)"
          :class="ui.leadingAvatar()" />
      </template> -->
      <!-- <template #item-label="{ item }">
        <div class="flex flex-col text-left">
          <span class="font-medium">{{ item.label }}</span>
          <span class="text-xs text-gray-500">{{ item.phone }}</span>
        </div>
      </template> -->
      <template #default>
        <div v-if="selectedItem" class="flex items-center gap-2">
          <span class="truncate">{{ selectedItem.label }}</span>
          <span v-if="selectedItem.phone" class="text-xs text-gray-400">({{ selectedItem.phone }})</span>
        </div>
        <span v-else class="text-gray-400 dark:text-gray-500">
          {{ placeholder || $t('customers.select') }}
        </span>
      </template>
      <template #item="{ item }">
        <div class="flex flex-col text-left">
          <div class="flex items-center gap-2">
            <UAvatar :src="item.avatar.src" :alt="item.label" size="2xs" />
            <span class="font-medium">{{ item.label }}</span>
          </div>
          <div class="flex flex-col items-start gap-1 text-[10px] text-gray-500 dark:text-gray-300">
            <span v-if="item.email">{{ item.email }}</span>
            <span v-if="item.phone">{{ formatPhoneNumber(item.phone) }}</span>
            <!-- <span v-if="item.address" class="truncate max-w-xs">{{ item.address }}</span> -->
          </div>
        </div>
      </template>
      <template #empty>{{ $t('common.no_data') }}</template>
    </USelectMenu>

    <div class="flex gap-1 shrink-0">
      <UTooltip :text="$t('common.create')">
        <UButton icon="i-lucide-plus" color="primary" size="sm" variant="soft" @click="openCreate" />
      </UTooltip>

      <UTooltip v-if="selected && !multiple" :text="$t('common.edit')">
        <UButton icon="i-lucide-edit" color="secondary" size="sm" variant="soft" @click="openEdit" />
      </UTooltip>
    </div>

    <LazyBaseResponsiveSlideover v-model:open="isFormOpen" :title="isEditing ? $t('common.edit') : $t('common.create')"
      :description="$t('customers.title')" :loading="isSaving" @close="isFormOpen = false">
      <template #body>
        <LazyCommerceCustomersFormBase v-model="formState" :segment-options="segments" :is-editing="isEditing"
          :loading="isSaving" is-slideover @submit="onSubmit" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="() => { isFormOpen = false }">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton type="button" color="primary" variant="soft" :loading="isSaving" @click="onSubmit">
          {{ isEditing ? $t('common.update') : $t('common.create') }}
        </UButton>
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
