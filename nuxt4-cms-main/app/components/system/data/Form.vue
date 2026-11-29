<script setup lang="ts">
const props = defineProps<{
  item?: any
}>()

const emit = defineEmits(['close', 'refresh'])

const { schema, types: knownTypes, loading, createItem, updateItem, addLocalType } = useSystemData()
const { initLocalizedField, autoFillLocalizedField, contentLocale } = useContentLocale()

const formRef = ref()
const state = reactive({
  title: initLocalizedField(),
  code: '',
  type: '',
  group: 'general',
  description: initLocalizedField(),
  sort: 1,
  meta: {} as any
})

// Meta fields helper (simple key-value for now, or specific based on type)

watch(() => props.item, (newItem) => {
  if (newItem) {
    state.title = { ...initLocalizedField(), ...(newItem.title || {}) }
    state.code = newItem.code || ''
    state.type = newItem.type || ''
    state.group = newItem.group || 'general'
    state.description = { ...initLocalizedField(), ...(newItem.description || newItem.desc || {}) }
    state.sort = newItem.sort || 1

    // Ensure meta is always an object
    if (newItem.meta && typeof newItem.meta === 'string') {
      try {
        state.meta = JSON.parse(newItem.meta)
      } catch {
        state.meta = {}
      }
    } else {
      state.meta = newItem.meta || {}
    }
  } else {
    // Reset
    state.title = initLocalizedField()
    state.code = ''
    state.type = '' // Keep list filter type? Maybe passed as prop?
    state.group = 'general'
    state.description = initLocalizedField()
    state.sort = 1
    state.meta = {}
  }
}, { immediate: true })

const onTypeCreate = (val: string) => {
  if (!val) return
  state.type = val.toUpperCase()
  addLocalType(state.type)
}

const onSubmit = async () => {
  try {
    // Autofill localized fields
    state.title = autoFillLocalizedField(state.title)
    state.description = autoFillLocalizedField(state.description)

    // Ensure meta is always an object
    if (typeof state.meta === 'string') {
      try {
        state.meta = JSON.parse(state.meta)
      } catch {
        state.meta = {}
      }
    } else if (!state.meta || typeof state.meta !== 'object') {
      state.meta = {}
    }

    const payload = { ...state }
    let success = false
    if (props.item?._id) success = await updateItem(props.item._id, payload)
    else success = await createItem(payload)

    if (success) {
      emit('refresh')
      emit('close')
    }
  } catch (error) {
    console.error(error)
  }
}

defineExpose({
  submit: () => formRef.value?.submit()
})
// onMounted(() => {
//   console.log('onMounted')
// })
</script>

<template>
  <UForm ref="formRef" :state="state" :schema="schema" @submit="onSubmit" class="space-y-4">
    <UFormField :label="$t('common.type')" name="type" required>
      <div class="flex gap-2">
        <USelectMenu v-model="state.type" :items="knownTypes" searchable creatable class="w-full"
          :create-item="{ when: 'always', position: 'top' }" @create="(val: string) => onTypeCreate(val)"
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
          :placeholder="$t('common.key_name')">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
        <LazySharedLanguageSelector variant="icon" />
      </div>
    </UFormField>

    <LazyInputsInputFormat v-model="state.code" default-format="upper" class="w-full" :placeholder="$t('common.code')"
      :label="$t('common.code')" name="code" required :maxlength="50" />

    <UFormField :label="$t('common.name')" required
      :hint="`${state.title[contentLocale]?.length || 0}/200 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="state.title[contentLocale]" class="w-full" v-format-text:first :maxlength="200" />
    </UFormField>

    <UFormField :label="$t('common.description')" name="description"
      :hint="`${state.description[contentLocale]?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="state.description[contentLocale]" class="w-full" v-format-text:first :maxlength="255" />
    </UFormField>

    <UFormField :label="$t('common.sort_order')" name="sort">
      <UInput v-model="state.sort" type="number" class="w-full" />
    </UFormField>

    <div class="border-t pt-4">
      <label class="text-sm font-medium mb-1 block">Meta Data (JSON)</label>
      <LazyInputsJsonEditor v-model="state.meta" class="h-64" />
      <p class="text-xs text-gray-500 mt-1">Example: { "icon": "i-lucide-home", "color": "#ff0000" }</p>
    </div>
  </UForm>
</template>
