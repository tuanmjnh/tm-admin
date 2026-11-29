<script setup lang="ts">
import type { CustomerInput } from '~~/shared/schemas/customer'

const { schema, addressTitleOptions } = useAdminCustomer()

const props = defineProps<{
  modelValue: CustomerInput
  segmentOptions: any[]
  loading?: boolean
  isEditing?: boolean
  isSlideover?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: CustomerInput): void
  (e: 'submit'): void
}>()

const form = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const formRef = ref()
const onError = (event) => {
  console.log(event)
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="form" @error="onError" @submit="emit('submit')"
    :class="[isSlideover ? 'flex flex-col' : 'flex flex-col lg:grid lg:grid-cols-9 lg:items-start', 'gap-4 md:gap-6 w-full']">
    <!-- Main Content -->
    <div :class="[isSlideover ? 'w-full' : 'lg:col-span-6 min-w-0', 'space-y-4 md:space-y-6 flex-1']">
      <!-- Identity Card -->
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('common.general_info') }}</h3>
        </template>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UFormField :label="$t('users.full_name')" name="fullName" required class="col-span-full"
            :hint="`${form.fullName?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.fullName" class="w-full" :maxlength="100" v-format-text:words />
          </UFormField>
          <UFormField :label="$t('users.email')" name="email" required :hint="`${form.email?.length || 0}/150`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.email" type="email" class="w-full" :disabled="isEditing" v-format-text />
          </UFormField>
          <UFormField :label="$t('common.phone')" name="phone" :hint="`${form.phone?.length || 0}/15`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.phone" class="w-full" :maxlength="15" v-format-text />
          </UFormField>
          <!-- <UFormField :label="$t('customers.loyalty_points')" name="loyaltyPoints">
            <UInput v-model="form.loyaltyPoints" type="number" class="w-full" />
          </UFormField> -->
          <UFormField :label="$t('common.country')" name="country">
            <LazyInputsSelectCountry v-model="form.country" />
          </UFormField>
          <UFormField :label="$t('common.city')" name="city">
            <LazyInputsSelectCity v-model="form.city" />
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
          <UFormField :label="$t('common.note')" name="note" class="col-span-full"
            :hint="`${form.note?.length || 0}/500`" :ui="{ hint: 'text-[9px]' }">
            <UTextarea v-model="form.note" :rows="3" class="w-full" :maxlength="500" v-format-text:first />
          </UFormField>
        </div>
      </UCard>

      <!-- Addresses Card -->
      <LazySharedAddressList v-model="form.addresses" :titles="addressTitleOptions" />

      <!-- Social Links Card -->
      <LazySharedSocialLinks v-model="form.social" />
    </div>

    <!-- Sidebar -->
    <div :class="[isSlideover ? 'w-full' : 'lg:col-span-3 min-w-0', 'space-y-4 md:space-y-6 lg:w-full']">
      <!-- Status Card -->
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('common.info') }}</h3>
        </template>
        <div class="grid grid-cols-1 gap-6">
          <UFormField name="customerSegment" :label="$t('common.category')">
            <USelect v-model="form.customerSegment" :items="props.segmentOptions" label-key="title" value-key="_id"
              :placeholder="$t('common.select_category')" class="w-full" />
          </UFormField>
          <!-- <UFormField name="isActive" :label="$t('common.status')"> -->
          <div class="flex items-center justify-between">
            <span>{{ form.isActive ? $t('common.active') : $t('common.inactive') }}</span>
            <USwitch v-model="form.isActive" />
          </div>
          <!-- </UFormField> -->
        </div>
      </UCard>

      <!-- Avatar Card -->
      <UCard>
        <template #header>
          <h3 class="font-semibold">{{ $t('common.avatar') }}</h3>
        </template>
        <div class="flex justify-center">
          <LazyMediaGallery v-model="form.avatar" size="230px" :multiple="false" accept="image/*" />
        </div>
      </UCard>
    </div>
  </UForm>
</template>
