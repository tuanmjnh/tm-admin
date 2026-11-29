<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  loading: boolean
}>()
const emit = defineEmits(['update:modelValue', 'submit'])

const { pageParentOptions: parentPages, fetchPages, schema, validate } = useAdminPage()

// Fetch pages for parent options
onMounted(() => {
  fetchPages()
})

const onSubmit = (data: any) => {
  emit('submit')
}

const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const baseForm = ref()
const submit = () => {
  baseForm.value?.formRef?.submit()
}

defineExpose({
  submit,
  openSidebar: () => { if (baseForm.value) baseForm.value.openSidebar() }
})
</script>

<template>
  <LazyContentFormBase ref="baseForm" v-model="form" :loading="loading" :schema="schema" :validate="validate"
    @submit="onSubmit">
    <template #sidebar-extras>
      <UFormField :label="$t('common.parent')" name="parent">
        <USelectMenu v-model="form.parent" :items="parentPages" searchable :placeholder="$t('common.select_parent')"
          :searchInput="{ placeholder: $t('common.search'), variant: 'none' }" valueKey="value" labelKey="label"
          :search-attributes="['label']" class="w-full">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>
    <!--   <UFormField :label="$t('common.template')" name="template">
        <USelect v-model="form.template" :items="templateOptions" class="w-full" :placeholder="$t('common.select')" />
      </UFormField> -->
      <UFormField :label="$t('common.display_order')" name="sort">
        <UInput v-model.number="form.sort" type="number" class="w-full" :placeholder="$t('common.menu_order')" />
      </UFormField>

      <UFormField :label="$t('common.author')" name="author">
        <LazyInputsInputAuthor v-model="form.author" :loading="loading" class="w-full" />
      </UFormField>

      <div class="mt-3">
        <LazyInputsInputSource v-model="form.source" />
      </div>
    </template>
  </LazyContentFormBase>
</template>
