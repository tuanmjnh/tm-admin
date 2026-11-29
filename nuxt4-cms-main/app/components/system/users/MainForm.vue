<script setup lang="ts">
import type { UserInput } from '~~/shared/schemas/user'

const props = defineProps<{
  modelValue: UserInput
  roleOptions: any[]
  loading?: boolean
  isEditing?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: UserInput): void
  (e: 'submit'): void
}>()

const form = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const formRef = ref()
const { schema, validate } = useAdminUser()
const { fetchOptions, getOptionsList } = useSystemData()
const { getLocalizedValue } = useContentLocale()

// Associations
const { warehouses, fetchList: fetchWarehouses } = useAdminWarehouse()
const { suppliers, fetchList: fetchSuppliers, loading: loadingSupplier } = useAdminSupplier()

const itemTypes = computed(() => {
  const items = getOptionsList('user_type')
  return items.map((i: any) => ({
    label: getLocalizedValue(i.title),
    value: i.code,
    description: i.code.toUpperCase(),
    icon: i.meta?.icon,
    hasStaffProfile: i.meta?.hasStaffProfile
  }))
})
const filteredRoles = computed(() => {
  if (!form.value.type || !props.roleOptions) return props.roleOptions || []
  return props.roleOptions.filter((r: any) => {
    // If roles have types field, check if it includes current user type
    if (r.types && Array.isArray(r.types) && r.types.length > 0) {
      return r.types.includes(form.value.type)
    }
    return true // Default show all if no types specified
  })
})

// Fetch options
onMounted(() => {
  fetchWarehouses({ limit: 20 })
  fetchSuppliers({ limit: 20 })
  fetchOptions('user_type')
})

const supplierOptions = computed(() => {
  return suppliers.value.map((i: any) => ({
    _id: i._id,
    label: getLocalizedValue(i.title),
    description: i.code.toUpperCase(),
    avatar: i.avatar
  }))
})
// Watch type change to initialize necessary profile objects
watch(() => form.value.type, (newType) => {
  if (!form.value.profile) {
    form.value.profile = { ...props.modelValue.profile || { fullName: '', phone: '' } }
  }

  const typeInfo = itemTypes.value.find(t => t.value === newType)
  if (typeInfo?.hasStaffProfile && !form.value.staffProfile) {
    form.value.staffProfile = {
      positionCode: 'staff',
      workStatus: 'probation',
      jobDescription: ''
    }
  }

  // Auto-switch to a valid role if current one is missing or doesn't match the new type
  nextTick(() => {
    if (filteredRoles.value.length > 0) {
      const isCurrentValid = filteredRoles.value.some(r => r._id === form.value.roleId)
      // Only overwrite if current role is NOT valid for this type OR IF no role is set yet
      if (!form.value.roleId || !isCurrentValid) {
        const targetRole = filteredRoles.value.find(r => r.isDefault) || filteredRoles.value[0]
        if (targetRole) form.value.roleId = targetRole._id
      }
    }
  })
}, { immediate: true })

const searchSuppliers = async (q: string) => {
  await fetchSuppliers({ q, limit: 20 })
  return suppliers.value
}

// Local overrides only if absolutely necessary based on props,
// but user said "check zod hết ở schema chung".
// However, roles is usually dynamic. baseSchema handles .min(1) now.

const onSubmit = async () => {
  emit('submit')
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" :validate="validate" :validate-on="['blur', 'change', 'input']"
    :validate-on-input-delay="500" @submit="onSubmit" class="grid gap-6 lg:grid-cols-8">
    <!-- Main Content -->
    <div class="lg:col-span-6 space-y-6">
      <!-- Basic Info Card -->
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('users.info') }}</h3>
        </template>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UFormField :label="$t('users.username')" name="username" required :hint="`${form.username?.length || 0}/50`"
            :ui="{ hint: 'text-[9px]' }">
            <div v-if="isEditing" class="text-sm text-gray-600 dark:text-gray-400">@{{ form.username }}</div>
            <UInput v-else v-model="form.username" class="w-full" :maxlength="50" v-format-text />
          </UFormField>
          <UFormField :label="$t('users.email')" name="email" required>
            <div v-if="isEditing" class="text-sm text-gray-600 dark:text-gray-400">{{ form.email }}</div>
            <UInput v-else v-model="form.email" type="email" class="w-full" v-format-text />
          </UFormField>
          <UFormField v-if="!isEditing" :label="$t('users.password')" name="password" required>
            <LazyInputsInputPassword v-model="form.password" :placeholder="$t('users.password_placeholder')"
              class="w-full" />
          </UFormField>
          <UFormField :label="$t('users.full_name')" name="profile.fullName" required
            :hint="`${form.profile?.fullName?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-if="form.profile" v-model="form.profile.fullName" class="w-full" :maxlength="100"
              v-format-text:words />
          </UFormField>
          <UFormField :label="$t('users.phone')" name="profile.phone" :hint="`${form.profile?.phone?.length || 0}/15`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-if="form.profile" v-model="form.profile.phone" class="w-full" :maxlength="15" v-format-text />
          </UFormField>
          <UFormField :label="$t('users.birthday')" name="profile.birthday">
            <LazyInputsInputDate v-if="form.profile" v-model="form.profile.birthday" />
          </UFormField>
          <UFormField :label="$t('users.gender')" name="profile.gender">
            <USelect v-if="form.profile" v-model="form.profile.gender" class="w-full" :items="[
              { label: $t('users.gender_male'), value: 'male' },
              { label: $t('users.gender_female'), value: 'female' },
              { label: $t('users.gender_other'), value: 'other' }]" />
          </UFormField>
          <UFormField :label="$t('common.country')" name="profile.country">
            <LazyInputsSelectCountry v-if="form.profile" v-model="form.profile.country" />
          </UFormField>
          <UFormField :label="$t('common.city')" name="profile.city">
            <LazyInputsSelectCity v-if="form.profile" v-model="form.profile.city" />
          </UFormField>
          <UFormField :label="$t('common.address')" name="profile.address" class="col-span-full"
            :hint="`${form.profile?.address?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
            <UTextarea v-if="form.profile" v-model="form.profile.address" :rows="3" class="w-full" :maxlength="255"
              v-format-text:first />
          </UFormField>
          <UFormField :label="$t('profile.bio')" name="profile.bio" class="col-span-full"
            :hint="`${form.profile?.bio?.length || 0}/500`" :ui="{ hint: 'text-[9px]' }">
            <UTextarea v-if="form.profile" v-model="form.profile.bio" :rows="5" class="w-full" :maxlength="500"
              v-format-text:first />
          </UFormField>
        </div>
      </UCard>

      <!-- Professional Info (Staff/HR/System) -->
      <UCard v-if="itemTypes.find(t => t.value === form.type)?.hasStaffProfile">
        <template #header>
          <h3 class="font-semibold">{{ $t('users.professional_info') }}</h3>
        </template>
        <LazySystemUsersStaffForm v-model="form" />
      </UCard>

      <!-- Social Links Card -->
      <!-- <CommonSocialLinks v-model="form.social" /> -->
    </div>

    <!-- Sidebar -->
    <div class="lg:col-span-2 space-y-6">
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('common.settings') }}</h3>
        </template>
        <div class="space-y-4">
          <!-- <UFormField :label="$t('common.status')" name="isActive"> -->
          <div class="flex items-center justify-between">
            <span class="flex">{{ $t('common.status') }}</span>
            <USwitch v-model="form.isActive" />
          </div>
          <!-- </UFormField> -->
          <UFormField :label="$t('users.type')" name="type" required>
            <USelectMenu v-model="form.type" :items="itemTypes" value-key="value" class="w-full"
              :placeholder="$t('common.select')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
              <template #leading="{ modelValue, ui }">
                <UIcon v-if="modelValue?.icon" :name="modelValue.icon" :class="ui.leadingIcon()" />
                <UIcon v-else-if="form.type" :name="itemTypes.find(t => t.value === form.type)?.icon"
                  :class="ui.leadingIcon()" />
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('users.role')" name="roleId" required>
            <USelectMenu v-model="form.roleId" :items="filteredRoles"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
              :placeholder="$t('common.select')" label-key="title" value-key="_id" class="w-full">
              <template #leading="{ modelValue, ui }">
                <UIcon v-if="modelValue?.icon" :name="modelValue.icon" :class="ui.leadingIcon()" />
                <UIcon v-else-if="form.roleId" :name="filteredRoles.find((t: any) => t._id === form.roleId)?.icon"
                  :class="ui.leadingIcon()" />
              </template>
              <template #item-leading="{ item }">
                <UIcon v-if="item.icon" :name="item.icon" class="size-4" />
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>

          <UFormField v-if="form.type !== 'customer'" :label="$t('users.warehouse')" name="warehouseId">
            <USelectMenu v-model="form.warehouseId" :items="warehouses" value-key="_id" label-key="title" class="w-full"
              :placeholder="$t('common.select')" icon="i-lucide-warehouse"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
              <template #leading="{ modelValue, ui }">
                <UAvatar v-if="modelValue?.avatar" :src="getImage(modelValue?.avatar)"
                  :size="(ui.leadingAvatarSize() as any)" :class="ui.leadingAvatar()" />
                <UIcon v-else name="i-lucide-warehouse" :class="ui.leadingIcon()" />
              </template>
              <template #item-leading="{ item, ui }">
                <UAvatar v-if="item?.avatar" :src="getImage(item?.avatar)" :size="(ui.leadingAvatarSize() as any)" />
                <UIcon v-else name="i-lucide-warehouse" class="size-4" />
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>

          <UFormField v-if="form.type === 'supplier'" :label="$t('users.supplier')" name="supplierId">
            <USelectMenu v-model="form.supplierId" :items="supplierOptions" :search="searchSuppliers" searchable
              :loading="!!loadingSupplier?.list" :placeholder="$t('common.select')" value-key="_id" label-key="label"
              class="w-full" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
              <template #leading="{ modelValue, ui }">
                <UAvatar v-if="modelValue?.avatar" :src="getImage(modelValue?.avatar)"
                  :size="(ui.leadingAvatarSize() as any)" :class="ui.leadingAvatar()" />
                <UIcon v-else name="i-lucide-truck" :class="ui.leadingIcon()" />
              </template>
              <template #item-leading="{ item, ui }">
                <UAvatar v-if="item?.avatar" :src="getImage(item?.avatar)" :size="(ui.leadingAvatarSize() as any)" />
                <UIcon v-else name="i-lucide-truck" class="size-4" />
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
        </div>
      </UCard>

      <!-- Avatar Card -->
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('common.avatar') }}</h3>
        </template>
        <LazyMediaGallery v-if="form.profile" v-model="form.profile.avatar" size="230px" :multiple="false"
          accept="image/*" />
      </UCard>
    </div>
  </UForm>
</template>
