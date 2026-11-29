<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: any[]
  items?: any[]
  placeholder?: string
  type?: 'tag' | 'keyword' | 'hashtag'
  scope?: string
  loading?: boolean
  valueKey?: string
  labelKey?: string
}>(), {
  modelValue: () => [],
  items: () => [],
  placeholder: undefined,
  type: 'tag',
  loading: false,
  valueKey: 'title',
  labelKey: 'title',
  scope: 'all'
})
const emit = defineEmits(['update:modelValue', 'create'])
const { fetchList, keywordsList, isLocalMode } = useAdminKeyword()

const searchTerm = ref('')
const loadingState = ref(false)
const localOptions = ref<any[]>([])

const options = computed(() => {
  if (isLocalMode.value) return keywordsList.value
  if (localOptions.value.length > 0) return localOptions.value
  return props.items || []
})

const selected = computed({
  get: () => {
    const val = props.modelValue || []
    return val.map((item: any) => {
      if (typeof item === 'object' && item !== null && props.valueKey) {
        return item[props.valueKey]
      }
      return item
    })
  },
  set: (value) => emit('update:modelValue', value)
})

const getBadgeLabel = (val: any) => {
  if (typeof val === 'object' && val !== null) {
    if (props.labelKey && val[props.labelKey]) return val[props.labelKey]
    return val.title || val.name || JSON.stringify(val)
  }

  if (options.value && options.value.length > 0) {
    const found = options.value.find(i => {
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

  return val
}

const removeItem = (item: any) => {
  selected.value = selected.value.filter(i => i !== item)
}

const onCreate = (item: string) => {
  // Add to selected (ensure uniqueness)
  const current = Array.isArray(props.modelValue) ? props.modelValue : []
  const isObj = typeof current[0] === 'object' && current[0] !== null
  // In NuxtUI Creatable, the fired item is the string. We need to format if needed
  // For safety, assume simple string binding or rely on parent @create mapping
  const valToCheck = isObj && props.valueKey ? (item as any)[props.valueKey] : item

  if (!current.some(c => (isObj ? c[props.valueKey] === valToCheck : c === valToCheck))) {
    emit('update:modelValue', [...current, item])
    searchTerm.value = ''
    emit('create', item)
  }
}

const doSearch = useDebounceFn(async (q: string) => {
  if (isLocalMode.value) {
    await fetchList({ q, type: props.type, scope: props.scope }, true)
    return
  }

  loadingState.value = true
  try {
    const res = await $api<IApiResponse<Models.Keywords[]>>('/api/v1/admin/keywords/list', {
      method: 'POST',
      body: { limit: 10, q, type: props.type, scope: props.scope }
    })
    localOptions.value = res?.data || []
  } finally {
    loadingState.value = false
  }
}, 300)

const onSearch = (q: string) => {
  doSearch(q)
}

onMounted(() => {
  // If we don't have enough items loaded, fetch the initial 10
  if (!props.items || props.items.length === 0) {
    doSearch('')
  }
})
</script>

<template>
  <USelectMenu v-model="selected" v-model:search-term="searchTerm" :items="options" multiple searchable creatable
    :create-item="{ when: 'always', position: 'top' }" :loading="loading || loadingState" :value-key="valueKey"
    :label-key="labelKey" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
    :placeholder="placeholder || $t('tags.select') || 'Select...'" class="w-full" @create="onCreate"
    @update:search-term="onSearch">
    <template #default="{ open }">
      <div v-if="selected.length" class="flex flex-wrap gap-1.5 py-0.5">
        <UBadge v-for="(item, index) in selected" :key="index" variant="subtle" color="primary" size="sm"
          class="flex items-center gap-1 pl-2 pr-1">
          <span>{{ getBadgeLabel(item) }}</span>
          <UIcon name="i-lucide-x" class="w-3.5 h-3.5 cursor-pointer hover:text-red-500 transition-colors"
            @click.stop="removeItem(item)" />
        </UBadge>
      </div>
      <span v-else class="text-gray-400 dark:text-gray-500">
        {{ placeholder || $t('tags.select') || 'Select...' }}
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
