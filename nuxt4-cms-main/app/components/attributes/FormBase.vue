<script setup lang="ts">
const props = defineProps<{
  modelValue?: {
    title: string
    values: string[] | string
    _id?: string
    slug?: string
    type?: string
    sort?: number
  }
  loading?: boolean
  isEditing?: boolean
  schema?: any
  validate?: (state: any) => Promise<any[]>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
  (e: 'submit'): void
  (e: 'cancel'): void
}>()

// Internal state
const state = reactive({
  _id: undefined as string | undefined,
  title: '',
  values: [] as string[]
})

// Sync props to internal state
watch(() => props.modelValue, (val) => {
  if (!val) {
    state._id = undefined
    state.title = ''
    state.values = []
    return
  }

  state._id = val._id

  // Update title if changed
  if (val.title !== state.title) {
    state.title = val.title || ''
  }

  // Update values only if semantically different to avoid recursive loop
  const newValues = Array.isArray(val.values) ? val.values : []
  // Compare filtered existing values (as we emit filtered) vs new values
  const currentValues = state.values.filter(v => v.trim())

  if (JSON.stringify(newValues) !== JSON.stringify(currentValues)) {
    state.values = [...newValues]
  }
}, { immediate: true })

// Sync internal state to parent
watch(state, (val) => {
  const payload = {
    ...(props.modelValue || {}),
    title: val.title,
    values: val.values.filter(v => v.trim()) // Filter empty strings
  }
  emit('update:modelValue', payload)
}, { deep: true })

const addValue = () => {
  state.values.push('')
}

const removeValue = (index: number) => {
  state.values.splice(index, 1)
}

// const onError = (error: any) => {
//   console.log(error)
// }
const formRef = ref()
defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" :validate="validate" :validate-on="['blur']" class="space-y-8"
    @submit="emit('submit')">
    <UFormField :label="$t('common.title')" name="title" required :hint="`${state.title?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="state.title" v-format-text:first :placeholder="$t('common.title')" class="w-full"
        :maxlength="100" />
    </UFormField>
    <UFormField :label="$t('common.attributes')" name="values" required>
      <UButton icon="i-lucide-plus" size="sm" color="neutral" variant="soft" class="absolute -top-8 right-0"
        @click.prevent="addValue">
        {{ $t('common.add_value') }}
      </UButton>
      <div class="space-y-2 max-h-[200px] overflow-y-auto pt-1 pr-2">
        <div v-for="(item, index) in state.values" :key="index" class="flex gap-2">
          <UInput v-model="state.values[index]" :placeholder="$t('products.values_placeholder')" class="flex-1"
            :maxlength="100" />
          <UTooltip :text="$t('common.remove')">
            <UButton icon="i-lucide-trash" color="error" variant="ghost" size="sm"
              @click.prevent="removeValue(index)" />
          </UTooltip>
        </div>
      </div>
      <!-- <p class="text-xs text-gray-500 mt-1">{{ $t('products.values_help') }}</p> -->
    </UFormField>
  </UForm>
</template>
