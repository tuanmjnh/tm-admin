<script setup lang="ts">
const props = defineProps<{
  modelValue?: string | number
  placeholder?: string
  defaultFormat?: 'none' | 'upper' | 'lower' | 'first' | 'words'
  label?: string
  name?: string
  help?: string
  hint?: string
  required?: boolean
  noForm?: boolean
  loading?: boolean
}>()
const emit = defineEmits(['update:modelValue'])
const format = ref<string>(props.defaultFormat || 'none')
const innerValue = computed({
  get: () => String(props.modelValue ?? ''),
  set: (val: string) => {
    let newVal = val || ''
    if (format.value === 'upper') newVal = newVal.toUpperCase()
    else if (format.value === 'lower') newVal = newVal.toLowerCase()
    else if (format.value === 'first') newVal = newVal.charAt(0).toUpperCase() + newVal.slice(1)
    else if (format.value === 'words') newVal = newVal.replace(/\b\w/g, l => l.toUpperCase())
    emit('update:modelValue', newVal)
  }
})
const applyFormat = () => {
  innerValue.value = String(props.modelValue ?? '')
}
const toggleFormat = () => {
  const formats = ['none', 'upper', 'lower', 'first', 'words']
  const currentIndex = formats.indexOf(format.value)
  format.value = formats[(currentIndex + 1) % formats.length] || 'none'
  applyFormat()
}
// Icon based on format
const formatIcon = computed(() => {
  if (format.value === 'upper') return 'i-lucide-case-upper'
  if (format.value === 'lower') return 'i-lucide-case-lower'
  if (format.value === 'first') return 'i-lucide-arrow-big-up-dash'
  if (format.value === 'words') return 'i-lucide-case-sensitive'
  return 'i-lucide-remove-formatting'
})
// Dynamic hint based on format
const dynamicHint = computed(() => {
  // If user provides a specific hint, use it?
  // User asked to "change hint according to format".
  // Strategy: If props.hint is provided, use it. If not, show format name.
  // OR: If props.hint is provided, maybe append?
  // Let's assume the user will REMOVE static hints like 'uppercase' from parent usage to let this work.
  if (props.hint) return props.hint

  if (format.value === 'upper') return $t('common.uppercase')
  if (format.value === 'lower') return $t('common.lowercase')
  if (format.value === 'first') return $t('common.capitalize_first')
  if (format.value === 'words') return $t('common.capitalize_words')
  return ''
})

watch(format, applyFormat)
</script>

<template>
  <div v-if="noForm" class="relative flex items-center w-full">
    <UInput v-model="innerValue" class="flex-1" v-bind="$attrs" :ui="{ trailing: 'pe-0.5' }" :placeholder="placeholder"
      v-format-text :loading="loading">
      <template #trailing>
        <UIcon v-if="loading" name="i-lucide-loader-2" class="animate-spin text-gray-500" />
        <UTooltip v-else :text="dynamicHint">
          <UButton :icon="formatIcon" variant="ghost" color="neutral" size="sm" :padded="false" @click="toggleFormat" />
        </UTooltip>
      </template>
    </UInput>
  </div>
  <UFormField v-else :label="label" :name="name" :help="help" :hint="dynamicHint" :required="required">
    <div class="relative flex items-center w-full">
      <UInput v-model="innerValue" class="flex-1" v-bind="$attrs" :ui="{ trailing: 'pe-0.5' }"
        :placeholder="placeholder" v-format-text :loading="loading">
        <template #trailing>
          <UIcon v-if="loading" name="i-lucide-loader-2" class="animate-spin text-gray-500" />
          <UTooltip v-else :text="dynamicHint">
            <UButton :icon="formatIcon" variant="ghost" color="neutral" size="sm" :padded="false"
              @click="toggleFormat" />
          </UTooltip>
        </template>
      </UInput>
      <slot name="trailing"></slot>
    </div>
  </UFormField>
</template>
