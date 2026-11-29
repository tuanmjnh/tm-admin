<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  loading?: boolean
  isEdit?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
  (e: 'submit'): void
  (e: 'cancel'): void
}>()

const { contentLocale, contentLocales, autoFillLocalizedField } = useContentLocale()
const { schema, validate } = useAdminItem()
const { onError } = useFormError()
const form = useVModel(props, 'modelValue', emit)
const formRef = ref()
const keywordsStore = useAdminKeyword()
const { tagOptions: tags } = keywordsStore
const { editorType } = useDashboard()

const onTitleBlur = () => {
  const currentLang = contentLocale.value
  const title = form.value.title?.[currentLang]
  const basicSlug = form.value.slug?.[currentLang]

  if (title && !basicSlug) {
    if (!form.value.slug) form.value.slug = {}
    form.value.slug[currentLang] = toSlug(title)
  }
}

const generateSlugLocal = (code: string) => {
  const slug = generateSlug(form.value.title, code)
  if (slug) form.value.slug[code] = slug
}

const onSubmit = () => {
  // Autofill localized fields before submitting
  if (form.value.title) form.value.title = autoFillLocalizedField(form.value.title)
  if (form.value.slug) form.value.slug = autoFillLocalizedField(form.value.slug)
  if (form.value.description) form.value.description = autoFillLocalizedField(form.value.description)
  if (form.value.shortDesc) form.value.shortDesc = autoFillLocalizedField(form.value.shortDesc)

  if (form.value.seo) {
    if (form.value.seo.title) form.value.seo.title = autoFillLocalizedField(form.value.seo.title)
    if (form.value.seo.description) form.value.seo.description = autoFillLocalizedField(form.value.seo.description)
  }
  emit('submit')
}

const isSidebarOpen = ref(false)
const openSidebar = () => {
  isSidebarOpen.value = true
}

onMounted(() => {
  keywordsStore.fetchKeywords({ scope: 'item' })
})

defineExpose({
  submit: () => formRef.value?.submit(),
  openSidebar,
  isSidebarOpen
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" :validate="validate" :validate-on="['blur', 'change', 'input']"
    :validate-on-input-delay="500" @submit="onSubmit" @error="onError"
    class="space-y-6 lg:space-y-0 lg:flex-1 lg:flex lg:flex-col lg:min-h-0">
    <div class="grid grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
      <!-- LEFT COLUMN (Main) -->
      <div class="col-span-12 lg:col-span-8 space-y-6 lg:overflow-y-auto lg:min-h-0 p-1 lg:pr-2 lg:-mr-2 lg:pb-6">
        <!-- Basic Info Card -->
        <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-0 sm:p-0' }">
          <template #header>
            <div class="p-4 border-b border-gray-100 dark:border-gray-800">
              <h3 class="font-bold">{{ $t('common.info') }}</h3>
            </div>
          </template>

          <div class="p-6 space-y-6">
            <!-- Product Title -->
            <UFormField :label="$t('products.name')" :name="`title.${contentLocale}`" required
              :hint="`${form.title[contentLocale]?.length || 0}/200 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="form.title[contentLocale]" @blur="onTitleBlur" class="w-full" :maxlength="200"
                v-format-text:first />
            </UFormField>

            <!-- Slug -->
            <UFormField :label="$t('common.slug')" :name="`slug.${contentLocale}`" :help="$t('products.slug_desc')"
              :hint="`${form.slug[contentLocale]?.length || 0}/200 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="form.slug[contentLocale]" class="w-full" :maxlength="200"
                :placeholder="`/products/${form.slug[contentLocale]}`" v-format-text>
                <template #trailing>
                  <UButton color="neutral" variant="ghost" icon="i-lucide-wand-2" class="rounded-full -mr-2"
                    @click="generateSlugLocal(contentLocale)" />
                </template>
              </UInput>
            </UFormField>

            <!-- Short Description -->
            <UFormField :label="$t('common.excerpt')" :name="`shortDesc.${contentLocale}`"
              :hint="`${form.shortDesc[contentLocale]?.length || 0}/500 | ${contentLocale}`"
              :ui="{ hint: 'text-[9px]' }">
              <UTextarea v-model="form.shortDesc[contentLocale]" :rows="3"
                :placeholder="$t('common.excerpt_placeholder')" class="w-full" :maxlength="500" />
            </UFormField>

            <!-- Full Description (Rich Text) -->
            <!-- <div class="space-y-1">
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-200">
                {{ $t('common.description')}}
              </label>
              <CommonTiptapEditor v-model="form.description[contentLocale]" contentType="html"
                class="w-full min-h-[300px] max-h-[500px] overflow-y-auto border rounded-md dark:border-gray-700" />
            </div> -->
          </div>
        </UCard>

        <UCard :ui="{ header: 'font-bold', body: 'p-0 sm:p-0' }">
          <template #header>
            <div class="flex items-center justify-between">
              <div>
                {{ $t('common.description') }}
                <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase ml-1">
                  ({{ contentLocale }})
                </span>
              </div>
              <LazySharedEditorTypeSwitch />
            </div>
          </template>
          <LazyEditorTiptap v-if="editorType === 'Tiptap'" v-model="form.description[contentLocale]" contentType="html"
            is-bubble class="w-full min-h-[500px] max-h-[510px] overflow-y-auto" />
          <LazyEditorTinymce v-else-if="editorType === 'Tinymce'" v-model="form.description[contentLocale]"
            contentType="html" is-bubble class="w-full min-h-[500px] max-h-[510px] overflow-y-auto" />
        </UCard>
      </div>

      <!-- RIGHT COLUMN (Sidebar) -->
      <div class="col-span-12 lg:col-span-4 lg:overflow-y-auto lg:min-h-0 p-1 lg:pr-2 lg:-mr-2 lg:pb-6">
        <div class="hidden lg:block space-y-6">
          <LazyProductsItemsFormSidebar v-model="form" :tags="tags" :is-edit="isEdit"
            @create-tag="(t: any) => keywordsStore.addLocalKeyword(t, 'tag', 'item')" />
        </div>
      </div>
    </div>

    <!-- Mobile Sidebar Slideover -->
    <LazyUSlideover v-if="isSidebarOpen" v-model:open="isSidebarOpen" :modal="false" side="right"
      :title="$t('common.settings')" :description="$t('common.settings_description')">
      <template #body>
        <div class="overflow-y-auto custom-scrollbar">
          <LazyProductsItemsFormSidebar v-model="form" :tags="tags" :is-edit="isEdit"
            @create-tag="(t: any) => keywordsStore.addLocalKeyword(t, 'tag', 'item')" />
        </div>
      </template>
      <template #footer>
        <UButton block :label="$t('common.update')" color="primary" variant="soft" @click="isSidebarOpen = false" />
      </template>
    </LazyUSlideover>
  </UForm>
</template>
