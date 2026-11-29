<script setup lang="ts">
const props = defineProps<{ modelValue: any, scope?: 'all' | 'content' | 'item' }>()
const emit = defineEmits(['update:modelValue', 'submit'])
const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})
const chip = computed(() => ({ backgroundColor: form.value.color || '#3b82f6' }))
const { schema, keywordTypeOptions, keywordScopeAllOptions, keywordScopeContentOptions, keywordScopeItemOptions } =
  useAdminKeyword()
const scopeOptions = computed(() => {
  if (props.scope === 'content') return keywordScopeContentOptions.value
  if (props.scope === 'item') return keywordScopeItemOptions.value
  return keywordScopeAllOptions.value
})
const formRef = ref()
const onTitleBlur = () => {
  if (form.value.title && !form.value.slug) {
    form.value.slug = toSlug(form.value.title)
  }
}
defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" @submit="$emit('submit')" class="grid grid-cols-2 gap-4">
    <UFormField :label="$t('common.title')" name="title" required class="col-span-2"
      :hint="`${form.title?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.title" @blur="onTitleBlur" :placeholder="$t('common.title')" class="w-full" :maxlength="100"
        v-format-text:first />
    </UFormField>
    <UFormField :label="$t('common.slug')" name="slug" class="col-span-2" :hint="`${form.slug?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.slug" :placeholder="$t('common.slug')" class="w-full" :maxlength="100" v-format-text />
    </UFormField>
    <UFormField :label="$t('common.type')" name="type">
      <USelect v-model="form.type" :items="keywordTypeOptions" option-attribute="label" value-attribute="value"
        class="capitalize w-full" />
    </UFormField>
    <UFormField :label="$t('common.color')" name="color">
      <UPopover>
        <UButton color="neutral" variant="outline" class="w-full justify-start">
          <template #leading>
            <span :style="chip" class="size-3 rounded-full shadow-sm" />
          </template>
          {{ form.color || $t('common.choose_color') }}
        </UButton>
        <template #content>
          <UColorPicker v-model="form.color" class="p-2" />
        </template>
      </UPopover>
    </UFormField>
    <UFormField :label="$t('common.scope')" name="scope" class="col-span-2">
      <USelect v-model="form.scope" :items="scopeOptions" class="w-full capitalize" />
    </UFormField>
    <UFormField :label="$t('common.description')" name="description" class="col-span-2"
      :hint="`${form.description?.length || 0}/500`" :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="form.description" class="w-full" :maxlength="500" v-format-text:first />
    </UFormField>
  </UForm>
</template>
