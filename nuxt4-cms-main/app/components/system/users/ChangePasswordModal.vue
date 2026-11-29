<script setup lang="ts">
import { z } from 'zod'

const props = defineProps<{
  modelValue: boolean
  user: any
}>()

const emit = defineEmits(['update:modelValue'])
const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const { changePassword } = useAdminUser()
const loading = ref(false)
const formRef = ref()
const state = reactive({
  password: '',
  confirmPassword: ''
})

const schema = z.object({
  password: z.string().min(6, $t('error.min_chars', { min: 6 })),
  confirmPassword: z.string().min(1, $t('error.required'))
}).refine((data) => data.password === data.confirmPassword, {
  message: $t('error.passwords_do_not_match'),
  path: ['confirmPassword']
})

const onSubmit = async () => {
  loading.value = true
  try {
    const success = await changePassword(props.user._id, state.password)
    if (success) {
      isOpen.value = false
      state.password = ''
      state.confirmPassword = ''
    }
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal v-model:open="isOpen" :title="$t('users.change_password')"
    :description="$t('users.change_password_desc', [user?.name || user?.username])"
    :ui="{ footer: 'flex justify-end gap-2' }">
    <template #body>
      <UForm ref="formRef" :state="state" :schema="schema" @submit="onSubmit" class="space-y-4">
        <UFormField :label="$t('users.new_password')" name="password" required>
          <LazyInputsInputPassword v-model="state.password" :placeholder="$t('users.new_password_placeholder')"
            class="w-full" />
        </UFormField>
        <UFormField :label="$t('users.confirm_new_password')" name="confirmPassword" required>
          <LazyInputsInputPassword v-model="state.confirmPassword"
            :placeholder="$t('users.confirm_new_password_placeholder')" class="w-full" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton color="neutral" variant="ghost" @click="isOpen = false">{{ $t('common.cancel') }}</UButton>
        <UButton type="submit" :loading="loading" variant="soft" @click="formRef?.submit()">
          {{ $t('common.update') }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
