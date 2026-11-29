<script setup lang="ts">
import type { FormError } from '#ui/types'

const props = defineProps<{
  provider?: any
}>()

const emit = defineEmits(['success', 'close'])

const { t } = useI18n()
const toast = useToast()
const { connectProvider } = useAdminConnect()

const state = reactive({
  cloud_name: props.provider?.meta?.cloud_name || '',
  api_key: props.provider?.meta?.api_key || '',
  api_secret: props.provider?.meta?.api_secret || '',
  upload_preset: props.provider?.meta?.upload_preset || 'ml_default'
})

const validate = (state: any): FormError[] => {
  const errors = []
  if (!state.cloud_name) errors.push({ path: 'cloud_name', message: t('error.required') })
  if (!state.api_key) errors.push({ path: 'api_key', message: t('error.required') })
  if (!state.api_secret) errors.push({ path: 'api_secret', message: t('error.required') })
  return errors
}

const loading = ref(false)

const onSubmit = async () => {
  loading.value = true
  try {
    await connectProvider('cloudinary', state)

    toast.add({ title: t('success.connect') || 'Connected successfully', color: 'success' })
    emit('success')
  } catch (error: any) {
    toast.add({ title: 'Connection Failed', description: error.statusMessage || error.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

defineExpose({
  submit: onSubmit,
  loading
})
</script>

<template>
  <UForm :state="state" :validate="validate" @submit="onSubmit" class="space-y-4">
    <!-- Hidden fields to catch browser autofill -->
    <input type="text" name="fake_user" style="display:none" aria-hidden="true">
    <input type="password" name="fake_password" style="display:none" aria-hidden="true">

    <UFormField label="Cloud Name" name="cloud_name" required>
      <UInput v-model="state.cloud_name" autocomplete="off" placeholder="e.g. demo" class="w-full" v-format-text />
    </UFormField>

    <UFormField label="API Key" name="api_key" required>
      <UInput v-model="state.api_key" autocomplete="new-password" placeholder="e.g. 1234567890123456" class="w-full"
        v-format-text />
    </UFormField>

    <UFormField label="API Secret" name="api_secret" required>
      <LazyInputsInputPassword v-model="state.api_secret" autocomplete="new-password" placeholder="e.g. my_secret_key"
        class="w-full" v-format-text />
    </UFormField>

    <UFormField label="Upload Preset (Optional)" name="upload_preset">
      <UInput v-model="state.upload_preset" autocomplete="off" placeholder="ml_default" class="w-full" v-format-text />
    </UFormField>
  </UForm>
</template>
