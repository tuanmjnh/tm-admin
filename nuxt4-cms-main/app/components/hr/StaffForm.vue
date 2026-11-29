<script setup lang="ts">
import { useAdminStaff } from '~/composables/hr/useAdminStaff'
import type { StaffProfileInput } from '~~/shared/schemas/hr'

const props = defineProps<{
  modelValue?: Models.StaffProfile | null
}>()

const emit = defineEmits(['updated', 'close', 'loading'])
const { users, fetchUsers } = useAdminUser()
const { saveProfile, loading, schema } = useAdminStaff()
const { fetchOptions, getOptionsList, getOptionTitle } = useSystemData()

const formRef = ref()
const state = ref<StaffProfileInput>({
  userId: typeof props.modelValue?.userId === 'object' ? props.modelValue?.userId?._id : (props.modelValue?.userId || ''),
  positionCode: props.modelValue?.positionCode || 'staff',
  jobDescription: props.modelValue?.jobDescription || '',
  workStatus: props.modelValue?.workStatus || 'probation'
})

const onSubmit = async () => {
  const data = {
    ...state.value,
    _id: props.modelValue?._id
  }
  const res = await saveProfile(data)
  if (res) {
    emit('updated')
    emit('close')
  }
}

watch(() => loading.value.action, (val) => {
  emit('loading', val)
}, { immediate: true })

onMounted(() => {
  fetchUsers({ limit: 100 })
  fetchOptions('office')
})

const { t } = useI18n()

const userOptions = computed(() => users.value.map(u => ({
  value: u._id,
  label: u.profile?.fullName || u.username
})))

const positionOptions = computed(() => getOptionsList('office').map(opt => ({
  value: opt.code,
  label: getOptionTitle('office', opt.code)
})))

const statusOptions = computed(() => [
  { value: 'probation', label: t('hr.status_probation') },
  { value: 'official', label: t('hr.status_official') },
  { value: 'resigned', label: t('hr.status_resigned') }
])

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" class="space-y-6 p-4" @submit="onSubmit">
    <UFormField :label="$t('users.title')" name="userId" required>
      <USelectMenu v-model="state.userId" :items="userOptions" value-key="value" label-key="label" class="w-full"
        :disabled="!!modelValue" />
    </UFormField>

    <UFormField :label="$t('hr.position')" name="positionCode" required>
      <USelect v-model="state.positionCode" :items="positionOptions" class="w-full" />
    </UFormField>

    <UFormField :label="$t('common.status')" name="workStatus" required>
      <USelect v-model="state.workStatus" :items="statusOptions" class="w-full" />
    </UFormField>

    <UFormField :label="$t('hr.job_description')" name="jobDescription"
      :hint="`${state.jobDescription?.length || 0}/500`" :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="state.jobDescription" :rows="4" v-format-text:first class="w-full" :maxlength="500" />
    </UFormField>
  </UForm>
</template>
