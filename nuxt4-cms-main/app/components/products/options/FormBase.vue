<script setup lang="ts">
import { createOptionSchema } from '~~/shared/schemas/option'

const props = defineProps<{
  initialData?: Models.Option | null
}>()

const emit = defineEmits(['done'])

const { createOption, updateOption, loading } = useAdminOption()
const { t } = useI18n()
const schema = createOptionSchema(t)

const formRef = ref()
const form = ref<Models.Option>({
  title: '',
  code: '',
  ui_type: 'text',
  values: [] as { label: string, value: string, meta?: string }[],
  isDeleted: false
})

watch(() => props.initialData, (val) => {
  if (val) {
    form.value = {
      title: val.title,
      code: val.code,
      ui_type: val.ui_type,
      values: val.values ? [...val.values] : [],
      isDeleted: val.isDeleted
    }
  } else {
    form.value = {
      title: '',
      code: '',
      ui_type: 'text',
      values: [] as { label: string, value: string, meta?: string }[],
      isDeleted: false
    }
  }
}, { immediate: true })

const onSubmit = async () => {
  let success = false
  if (props.initialData?._id) {
    success = await updateOption(props.initialData._id, form.value)
  } else {
    success = await createOption(form.value)
  }

  if (success) {
    emit('done')
  }
}

// Helper for Values input
const valuesInput = computed({
  get: () => form.value.values.map(v => v.label),
  set: (labels) => {
    form.value.values = labels.map(l => {
      const existing = form.value.values.find(v => v.label === l)
      return existing || { label: l, value: toSlug(l) }
    })
  }
})

const onTitleBlur = () => {
  if (form.value.title && !form.value.code) {
    form.value.code = toSlug(form.value.title)
  }
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" @submit="onSubmit" class="space-y-3">
    <UFormField :label="$t('common.title')" name="title" required :hint="`${form.title?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.title" @blur="onTitleBlur" :placeholder="$t('products.option_title_placeholder')" autofocus
        class="w-full" :maxlength="100" v-format-text:first />
    </UFormField>

    <UFormField :label="$t('common.code')" name="code" :hint="`${form.code?.length || 0}/50`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.code" placeholder="e.g. color" class="w-full" :maxlength="50" v-format-text>
        <template #trailing>
          <UButton color="neutral" variant="ghost" icon="i-lucide-wand-2" class="rounded-full -mr-2"
            @click="form.code = toSlug(form.title)" />
        </template>
      </UInput>
    </UFormField>

    <UFormField :label="$t('products.ui_type')" name="ui_type">
      <USelect v-model="form.ui_type" :items="[
        { label: $t('common.text'), value: 'text' },
        { label: $t('common.color'), value: 'color' },
        { label: $t('common.image'), value: 'image' },
        { label: $t('common.dropdown'), value: 'dropdown' },
        { label: $t('common.radio'), value: 'radio' },
        { label: $t('common.checkbox'), value: 'checkbox' }
      ]" class="w-full" />
    </UFormField>

    <UFormField :label="$t('common.values')" name="values" :hint="$t('common.values_help')">
      <LazyInputsInputTags v-model="valuesInput" :placeholder="$t('common.add_value')" />
    </UFormField>
  </UForm>
</template>
