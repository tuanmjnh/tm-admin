<script setup lang="ts">
const props = defineProps<{
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  error?: boolean
}>()
const emit = defineEmits(['update:modelValue'])
const items = [
  'Vietnam', 'United States', 'United Kingdom', 'Japan', 'South Korea', 'China',
  'Singapore', 'Thailand', 'Malaysia', 'Indonesia', 'Philippines',
  'Australia', 'Canada', 'France', 'Germany', 'Russia'
].sort()
const selected = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})
</script>

<template>
  <USelectMenu v-model="selected" :items="items" :placeholder="placeholder || $t('common.select') || 'Select Country'"
    :disabled="disabled" :color="error ? 'error' : 'neutral'" class="w-full" searchable
    :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
    <template #empty>{{ $t('common.no_data') }}</template>
  </USelectMenu>
</template>
