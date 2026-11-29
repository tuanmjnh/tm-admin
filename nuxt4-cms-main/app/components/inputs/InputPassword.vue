<script setup lang="ts">
/**
 * A reusable password input component with a show/hide toggle.
 * Wraps UInput.
 */

defineOptions({
  inheritAttrs: false
})

const props = defineProps<{
  modelValue?: string
  placeholder?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  color?: 'success' | 'primary' | 'secondary' | 'info' | 'warning' | 'error' | 'neutral'
  variant?: 'outline' | 'soft' | 'subtle' | 'ghost' | 'none'
  ui?: any
  loading?: boolean
}>()

const emit = defineEmits(['update:modelValue'])

const showPassword = ref(false)

const value = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})
</script>

<template>
  <UInput v-bind="$attrs" v-model="value" :type="showPassword ? 'text' : 'password'" :placeholder="placeholder"
    :size="size" :color="color" :variant="variant" :ui="{
      trailing: 'pointer-events-auto',
      ...ui
    }">
    <template #trailing>
      <UIcon v-if="loading" name="i-lucide-loader-2" class="animate-spin text-gray-500" />
      <UButton v-else color="neutral" variant="ghost" :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        size="xs" :padded="false" @click="showPassword = !showPassword" />
    </template>
  </UInput>
</template>
