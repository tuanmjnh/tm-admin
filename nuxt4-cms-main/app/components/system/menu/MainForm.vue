<script setup lang="ts">
const props = defineProps<{
  modelValue?: any
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
  (e: 'submit'): void
}>()

const {
  initLocalizedField,
  buildLocalizedSchema,
  autoFillLocalizedField,
  contentLocale
} = useContentLocale()

const { schema } = useAdminMenu()

const form = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const onSubmit = () => {
  form.value.title = autoFillLocalizedField(form.value.title)
  form.value.slug = autoFillLocalizedField(form.value.slug)
  emit('submit')
}

// Ensure title is initialized as object if string (legacy)
if (typeof form.value.title === 'string') {
  const oldVal = form.value.title
  form.value.title = { ...initLocalizedField(), [contentLocale.value]: oldVal }
}

if (!form.value.title) form.value.title = initLocalizedField()
if (!form.value.slug) form.value.slug = initLocalizedField()

const onTitleBlur = (code: string) => {
  if (form.value.title[code] && !form.value.slug[code])
    form.value.slug[code] = toSlug(form.value.title[code])
}

const formRef = ref()
defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" @submit="onSubmit" class="grid grid-cols-2 gap-4">
    <LazySharedLanguageSelector class="col-span-full" />

    <UFormField :label="$t('common.position')" name="position" class="col-span-full">
      <LazySystemMenuPositionSelect v-model="form.position" class="w-full" />
    </UFormField>

    <UFormField :label="$t('common.title')" :name="`title.${contentLocale}`" required class="col-span-full"
      :hint="`${form.title[contentLocale]?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.title[contentLocale]" :placeholder="$t('menu.title')" class="w-full" :maxlength="100"
        v-format-text:first @blur="onTitleBlur(contentLocale)" />
    </UFormField>

    <UFormField :label="$t('common.slug')" :name="`slug.${contentLocale}`" class="col-span-full"
      :hint="`${form.slug[contentLocale]?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.slug[contentLocale]" :placeholder="$t('common.slug')" class="w-full" :maxlength="100" />
    </UFormField>
  </UForm>
</template>
