<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  loading: boolean
}>()
const emit = defineEmits(['update:modelValue', 'submit'])

const { fetchCategories } = useAdminContentCategory()
const { schema, validate } = useAdminPost()
const keywordsStore = useAdminKeyword()
const { tagOptions: tags } = keywordsStore

// Fetch options on mount
onMounted(async () => {
  await fetchCategories({ sort: 'sort' })
  await keywordsStore.fetchKeywords({ scope: 'content' })
})

const onSubmit = (event: any) => {
  const data = event.data || form.value
  if (data.categories) data.categories = data.categories.filter((c: any) => c)
  emit('submit', data)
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
      <UFormField :label="$t('categories.title')" name="categories">
        <LazySharedCategoryHeTree v-model="form.categories" multiple type="content"
          :placeholder="$t('common.select_category')" />
      </UFormField>

      <UFormField :label="$t('common.author')" name="author">
        <LazyInputsInputAuthor v-model="form.author" :loading="loading"
          :params="{ roles: ['ADMIN', 'MANAGER', 'CONTENT_WRITER', 'CONTENT_EDITOR', 'CONTENT_APPROVER'] }"
          :placeholder="$t('common.author')" class="w-full" />
      </UFormField>

      <UFormField :label="$t('tags.title')" name="tags">
        <LazyInputsInputTags v-model="form.tags" :items="tags" class="w-full"
          @create="(t: any) => keywordsStore.addLocalKeyword(t, 'tag', 'content')" />
      </UFormField>

      <div class="mt-3">
        <LazyInputsInputSource v-model="form.source" />
      </div>
    </template>
  </LazyContentFormBase>
</template>
