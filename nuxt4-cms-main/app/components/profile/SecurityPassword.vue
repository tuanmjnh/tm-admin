<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '#ui/types'
const formRef = ref()
const passwordSchema = z.object({
  currentPassword: z.string().min(6, $t('error.min_chars', { min: 6 })),
  newPassword: z.string().min(6, $t('error.min_chars', { min: 6 })),
  confirmPassword: z.string().min(6, $t('error.min_chars', { min: 6 }))
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: $t('error.passwords_mismatch'),
  path: ['confirmPassword']
})
type PasswordSchema = z.output<typeof passwordSchema>
defineProps<{
  user?: any
}>()

const passwordState = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})
const passwordLoading = ref(false)
const { changePassword } = useAuth()
async function onChangePassword(event: FormSubmitEvent<PasswordSchema>) {
  passwordLoading.value = true
  try {
    await changePassword({
      currentPassword: event.data.currentPassword,
      newPassword: event.data.newPassword
    })
    // Reset form
    passwordState.currentPassword = ''
    passwordState.newPassword = ''
    passwordState.confirmPassword = ''
  } catch (error: any) {
    // Error handled in store
  } finally {
    passwordLoading.value = false
  }
}
</script>

<template>
  <UCard :ui="{ header: 'flex items-center justify-between', body: 'flex justify-center', footer: 'justify-end' }">
    <template #header>
      <div class="text-lg font-semibold">{{ $t('users.change_password') }}</div>
    </template>
    <UForm ref="formRef" :schema="passwordSchema" :state="passwordState" @submit="onChangePassword"
      class="space-y-4 max-w-lg">
      <UFormField :label="$t('users.current_password')" name="currentPassword" required>
        <InputsInputPassword v-model="passwordState.currentPassword" class="w-full"
          :placeholder="$t('users.current_password_placeholder')" />
      </UFormField>
      <UFormField :label="$t('users.new_password')" name="newPassword" required>
        <InputsInputPassword v-model="passwordState.newPassword" class="w-full"
          :placeholder="$t('users.new_password_placeholder')" />
      </UFormField>
      <UFormField :label="$t('users.confirm_new_password')" name="confirmPassword" required>
        <InputsInputPassword v-model="passwordState.confirmPassword" class="w-full"
          :placeholder="$t('users.confirm_new_password_placeholder')" />
      </UFormField>
    </UForm>
  </UCard>

  <!-- Absolute Footer -->
  <LazySharedAbsoluteFooter>
    <template #left>
    </template>
    <template #right>
      <UButton color="primary" variant="soft" icon="i-lucide-key" :label="$t('users.update_password')"
        :loading="passwordLoading" @click="formRef?.submit()" class="w-full sm:w-auto px-6" />
    </template>
  </LazySharedAbsoluteFooter>
</template>
