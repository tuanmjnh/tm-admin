<script setup lang="ts">
type ConfirmColor = 'error' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'neutral'
const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  color?: ConfirmColor
  loading?: boolean
  dismissible?: boolean
  icon?: string
  ui?: any
}>(), {
  color: 'neutral',
  confirmLabel: '', // Will use default based on type if empty
  cancelLabel: '',
  dismissible: true
})
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()
const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => {
    if (!val) emit('cancel')
    emit('update:modelValue', val)
  }
})
const colorConfig = computed(() => {
  switch (props.color) {
    case 'error':
      return { icon: 'i-lucide-alert-circle', color: 'error' as const, defaultTitle: 'Error' }
    case 'warning':
      return { icon: 'i-lucide-triangle-alert', color: 'warning' as const, defaultTitle: 'Warning' }
    case 'success':
      return { icon: 'i-lucide-check-circle', color: 'success' as const, defaultTitle: 'Success' }
    case 'info':
      return { icon: 'i-lucide-info', color: 'info' as const, defaultTitle: 'Info' }
    case 'primary':
      return { icon: 'i-lucide-info', color: 'primary' as const, defaultTitle: 'Confirm' }
    default:
      return { icon: 'i-lucide-help-circle', color: 'neutral' as const, defaultTitle: 'Confirm' }
  }
})
const actualTitle = computed(() => props.title || colorConfig.value.defaultTitle)
const actualIcon = computed(() => props.icon || colorConfig.value.icon)
const actualConfirmLabel = computed(() => props.confirmLabel || 'Confirm')
const actualCancelLabel = computed(() => props.cancelLabel || 'Cancel')
const handleConfirm = () => {
  emit('confirm')
}
const handleCancel = () => {
  emit('cancel')
  isOpen.value = false
}
</script>

<template>
  <LazyUModal v-model:open="isOpen" :title="actualTitle" :description="description" :dismissible="dismissible"
    :close="!loading" :ui="ui">
    <template v-if="$slots.body" #body>
      <slot name="body" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton color="neutral" variant="ghost" :disabled="loading" @click="handleCancel">
          {{ actualCancelLabel }}
        </UButton>
        <UButton :color="colorConfig.color" variant="soft" :loading="loading" @click="handleConfirm" :icon="actualIcon">
          {{ actualConfirmLabel }}
        </UButton>
      </div>
    </template>
  </LazyUModal>
</template>
