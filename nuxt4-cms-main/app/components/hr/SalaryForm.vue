<script setup lang="ts">
import { useAdminSalary } from '~/composables/hr/useAdminSalary'
import type { SalaryConfigInput } from '~~/shared/schemas/hr'

const props = defineProps<{
  userId: string
  fullName?: string
}>()

const emit = defineEmits(['updated', 'close', 'loading'])
const { fetchSalaryConfig, saveSalaryConfig, loading, schema } = useAdminSalary()

const formRef = ref()
const state = reactive<SalaryConfigInput>({
  userId: props.userId,
  baseSalary: 0,
  allowances: [],
  effectiveDate: Date.now()
})

onMounted(async () => {
  const config = await fetchSalaryConfig(props.userId)
  if (config) {
    state.baseSalary = config.baseSalary || 0
    state.allowances = config.allowances || []
    state.effectiveDate = config.effectiveDate || Date.now()
  }
})

const addAllowance = () => {
  state.allowances.push({ title: '', amount: 0 })
}

const removeAllowance = (index: number) => {
  state.allowances.splice(index, 1)
}

const onSubmit = async () => {
  const res = await saveSalaryConfig(state)
  if (res) {
    emit('updated')
    emit('close')
  }
}

watch(() => loading.value.action, (val) => {
  emit('loading', val)
}, { immediate: true })

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" class="space-y-6" @submit="onSubmit">
    <div class="space-y-4">
      <div v-if="fullName"
        class="p-3 bg-primary-50 dark:bg-primary-900/10 rounded-lg flex items-center justify-between">
        <span class="text-sm font-bold text-primary">{{ fullName }}</span>
        <span class="text-[10px] font-mono text-gray-500">{{ userId }}</span>
      </div>

      <UFormField :label="$t('hr.base_salary')" name="baseSalary" required>
        <UInputNumber v-model="state.baseSalary" :min="0" icon="i-lucide-banknote" class="w-full" />
      </UFormField>

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <label class="text-sm font-bold uppercase tracking-widest text-gray-400">{{ $t('hr.allowances') }}</label>
          <UButton icon="i-lucide-plus" size="xs" variant="ghost" color="primary" @click="addAllowance" />
        </div>

        <div v-for="(allowance, index) in state.allowances" :key="index" class="space-y-1">
          <UFormField :name="`allowances.${index}.title`" :hint="`${allowance.title?.length || 0}/100`"
            :ui="{ hint: 'text-[9px]' }">
            <div class="flex gap-2 items-start">
              <UInput v-model="allowance.title" :placeholder="$t('common.title')" class="flex-1" :maxlength="100" />
              <UInputNumber v-model="allowance.amount" :min="0" class="w-32" />
              <UButton icon="i-lucide-trash" color="error" variant="ghost" size="xs" square
                @click="removeAllowance(index)" />
            </div>
          </UFormField>
        </div>
      </div>
    </div>
  </UForm>
</template>
