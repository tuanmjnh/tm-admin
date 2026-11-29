<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: any[]
  items?: any[]
  placeholder?: string
  type?: 'tag' | 'keyword' | 'hashtag'
  searchable?: (query: string) => Promise<any[]> | any[]
  loading?: boolean
  valueKey?: string // Changed from valueAttribute to match USelectMenu
  labelKey?: string // Changed from optionAttribute to match USelectMenu
  maxHeight?: string // e.g. 'max-h-32' or 'max-h-[150px]'
}>(), {
  modelValue: () => [],
  items: () => [],
  placeholder: undefined,
  type: 'tag',
  loading: false,
  valueKey: '_id',
  labelKey: 'title',
  maxHeight: 'max-h-[120px]'
})

const emit = defineEmits(['update:modelValue', 'create'])
const searchTerm = ref('')

const selected = computed({
  get: () => {
    const val = props.modelValue || []
    return val.map((item: any) => {
      // If item is an object (populated from API), extract the ID
      if (typeof item === 'object' && item !== null) {
        return props.valueKey ? item[props.valueKey] : (item._id || item.id)
      }
      return item
    })
  },
  set: (value) => emit('update:modelValue', value)
})

// Helper to get label for the BADGE display
const getBadgeLabel = (val: any) => {
  // If val is an object, try to find label via labelKey
  if (typeof val === 'object' && val !== null) {
    if (props.labelKey && val[props.labelKey]) return val[props.labelKey]
    return val.title || val.name || JSON.stringify(val)
  }

  // Find the object in `items` to get its label
  if (props.items && props.items.length > 0) {
    const found = props.items.find(i => {
      if (typeof i === 'object' && i !== null && props.valueKey) {
        return i[props.valueKey] === val
      }
      return i === val
    })

    if (found) {
      if (typeof found === 'object' && found !== null && props.labelKey) {
        return found[props.labelKey]
      }
      return found
    }
  }

  // Fallback: return val itself
  return val
}

const removeItem = (item: any) => {
  // If we are dealing with a list of IDs (because valueKey is set), 'item' here from the loop is likely the ID itself
  // OR the object if USelectMenu v-model returns objects.
  // Standard USelectMenu with valueKey returns the VALUES (ids), not objects.

  // So 'selected' is an array of IDs (or strings).
  selected.value = selected.value.filter(i => i !== item)
}

const onCreate = (item: string) => {
  const current = Array.isArray(props.modelValue) ? props.modelValue : []
  if (!current.includes(item)) {
    const newValue = [...current, item]
    emit('update:modelValue', newValue)
    searchTerm.value = ''
    emit('create', item)
  }
}
</script>

<template>
  <USelectMenu v-model="selected" v-model:search-term="searchTerm" :items="items" :search="searchable" searchable
    multiple creatable :create-item="{ when: 'always', position: 'top' }" :value-key="valueKey" :label-key="labelKey"
    :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" :loading="loading"
    :placeholder="placeholder || $t('tags.select') || 'Select tags...'" class="w-full" @create="onCreate">
    <template #default="{ open }">
      <div v-if="selected.length"
        :class="['flex flex-wrap gap-1.5 py-0.5 overflow-y-auto custom-scrollbar', maxHeight]">
        <UBadge v-for="(item, index) in selected" :key="index" variant="subtle" color="primary" size="sm"
          class="flex items-center gap-1 pl-2 pr-1">
          <span>{{ getBadgeLabel(item) }}</span>
          <UIcon name="i-lucide-x" class="w-3.5 h-3.5 cursor-pointer hover:text-red-500 transition-colors"
            @click.stop="removeItem(item)" />
        </UBadge>
      </div>
      <span v-else class="text-gray-400 dark:text-gray-500">
        {{ placeholder || $t('tags.select') || 'Select tags...' }}
      </span>
    </template>

    <template #create-item-label="{ item }">
      <div class="flex items-center gap-1">
        <span class="shrink-0">{{ $t('common.create') }}:</span>
        <UBadge class="shrink-0 truncate font-medium" variant="subtle" color="primary" size="sm">
          {{ item }}
        </UBadge>
      </div>
    </template>

    <template #empty>{{ $t('common.no_data') }}</template>
  </USelectMenu>
</template>
