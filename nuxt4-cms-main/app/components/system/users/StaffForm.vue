<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import type { UserInput } from '~~/shared/schemas/user'

const props = defineProps<{
  modelValue: UserInput
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: UserInput): void
}>()

const { fetchOptions, getOptionsList } = useSystemData()
const { getLocalizedValue } = useContentLocale()
const { fetchStaffProfile } = useAdminUser()

const form = useVModel(props, 'modelValue', emit, { passive: true, deep: true })

const positionOptions = computed(() => {
  const items = getOptionsList('office')
  return items.map((i: any) => ({
    value: i.code,
    label: getLocalizedValue(i.title)
  }))
})

const loadStaffData = async () => {
  if (form.value._id) {
    const staffData = await fetchStaffProfile(form.value._id)
    if (staffData) {
      form.value.staffProfile = {
        ...form.value.staffProfile,
        ...staffData
      }
    }
  }
}

// Initialize staffProfile if missing
const initStaffProfile = () => {
  if (!form.value.staffProfile) {
    form.value.staffProfile = {
      positionCode: 'staff',
      workStatus: 'probation',
      jobDescription: ''
    }
  }
}

onMounted(() => {
  fetchOptions('office')
  initStaffProfile()
})

// Watch for _id changes (e.g. when parent finishes fetching user data)
watch(() => form.value?._id, (newId) => {
  initStaffProfile()
  if (newId) {
    loadStaffData()
  }
}, { immediate: true })
</script>

<template>
  <div v-if="form.staffProfile" class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <UFormField :label="$t('users.position_code')" name="staffProfile.positionCode">
      <USelectMenu v-model="form.staffProfile.positionCode" :items="positionOptions"
        :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" :placeholder="$t('common.select')"
        value-key="value" label-key="label" class="w-full">
        <template #empty>{{ $t('common.no_data') }}</template>
      </USelectMenu>
    </UFormField>
    <UFormField :label="$t('users.work_status')" name="staffProfile.workStatus">
      <USelectMenu v-model="form.staffProfile.workStatus" :items="[
        { value: 'probation', label: $t('users.probation') },
        { value: 'official', label: $t('users.official') },
        { value: 'resigned', label: $t('users.resigned') }
      ]" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
        :placeholder="$t('common.select')" value-key="value" label-key="label" class="w-full">
        <template #empty>{{ $t('common.no_data') }}</template>
      </USelectMenu>
    </UFormField>
    <UFormField :label="$t('users.job_description')" name="staffProfile.jobDescription" class="col-span-full"
      :hint="`${form.staffProfile.jobDescription?.length || 0}/500`" :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="form.staffProfile.jobDescription" :rows="3" class="w-full" :maxlength="500" />
    </UFormField>
  </div>
</template>
