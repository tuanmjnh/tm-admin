<script setup lang="ts">
import type { ContentCategoryInput } from '~~/shared/schemas/contentCategory'
const { categories, fetchCategories, schema, validate, categoryTypes } = useAdminContentCategory()
const { getOptionsList, fetchOptions } = useSystemData()

const props = defineProps<{
  category?: any
  loading?: boolean
}>()
const emit = defineEmits(['submit'])

const {
  initLocalizedField,
  initLocalizedArrayField,
  autoFillLocalizedField,
  contentLocale,
  getLocalizedValue
} = useContentLocale()

const { onError } = useFormError()
const formRef = ref()

const { addLocalKeyword } = useAdminKeyword()
const state = reactive<ContentCategoryInput & { _id?: string }>({
  _id: '',
  tenantId: 'default',
  title: initLocalizedField(),
  slug: initLocalizedField(),
  type: 'news',
  description: initLocalizedField(),
  thumbnail: null,
  banner: null,
  gallery: [],
  pid: null,
  tags: [],
  sort: 0,
  isDeleted: false,
  seo: {
    title: initLocalizedField(),
    description: initLocalizedField(),
    keywords: initLocalizedArrayField(),
    image: null,
    ogType: 'website',
    robots: 'index, follow'
  },
  attributes: []
})
const parentOptions = computed(() => {
  const allCategories = categories.value || []
  const tree = listToTree(allCategories)

  return flattenTreeOptions(tree, {
    excludeId: props.category?._id,
    labelFn: (node) => node.title?.[contentLocale.value] || node.title?.en || 'Untitled'
  })
})

// Watch category to populate state
watch(() => props.category, (category) => {
  if (category) {
    state._id = category._id
    state.tenantId = category.tenantId || 'default'
    state.title = { ...initLocalizedField(), ...(category.title || {}) }
    state.slug = { ...initLocalizedField(), ...(category.slug || {}) }
    state.type = category.type || 'news'
    state.description = { ...initLocalizedField(), ...(category.description || {}) }
    state.thumbnail = category.thumbnail
    state.banner = category.banner
    state.gallery = category.gallery || []
    state.pid = typeof category.pid === 'object' ? category.pid?._id : category.pid
    state.tags = (category.tags || []).map((t: any) => typeof t === 'object' ? (t.title || t._id) : t)
    state.sort = category.sort || 0
    state.isDeleted = !!category.isDeleted

    const seoData = category.seo || {}
    state.seo = {
      ...seoData,
      title: { ...initLocalizedField(), ...(seoData.title || {}) },
      description: { ...initLocalizedField(), ...(seoData.description || {}) },
      keywords: { ...initLocalizedArrayField(), ...(seoData.keywords || {}) },
      image: seoData.image || null
    }
    state.attributes = category.attributes || []
  } else {
    // Reset
    state._id = ''
    state.tenantId = 'default'
    state.title = initLocalizedField()
    state.slug = initLocalizedField()
    state.type = 'news'
    state.description = initLocalizedField()
    state.thumbnail = null
    state.banner = null
    state.gallery = []
    state.pid = null
    state.tags = []
    state.sort = 0
    state.isDeleted = false
    state.seo = {
      title: initLocalizedField(),
      description: initLocalizedField(),
      keywords: initLocalizedArrayField(),
      image: null,
      ogType: 'website',
      robots: 'index, follow'
    }
    state.attributes = []
  }
}, { immediate: true })

const onSubmit = (event: any) => {
  // Autofill localized fields
  if (state.title) state.title = autoFillLocalizedField(state.title)
  if (state.slug) state.slug = autoFillLocalizedField(state.slug)
  if (state.description) state.description = autoFillLocalizedField(state.description)

  if (state.seo) {
    if (state.seo.title) state.seo.title = autoFillLocalizedField(state.seo.title)
    if (state.seo.description) state.seo.description = autoFillLocalizedField(state.seo.description)
    if (state.seo.keywords) state.seo.keywords = autoFillLocalizedField(state.seo.keywords)
  }

  // Clone state to avoid reactivity issues upstream
  emit('submit', JSON.parse(JSON.stringify(state)))
}

const onFormError = (event: any) => {
  onError(event, {
    title: 'common.title'
  })
}

const onTitleBlur = (code: string) => {
  if (state.title[code] && state.slug && !state.slug[code])
    state.slug[code] = toSlug(state.title[code])
}

const generateSlugLocal = (code: string) => {
  const slug = generateSlug(state.title, code, state.pid, categories.value)
  if (slug) state.slug![code] = slug
}

const submit = () => {
  formRef.value?.submit()
}

defineExpose({
  submit
})

// No change needed here if already moved to top, but let's check line 147
// In the original file it was: const { fetchOptions, getOptionsList } = useSystemData()
// I'll remove it as I moved it to the top.

// Removed local categoryTypes computed as it's now in the composable

onMounted(() => {
  if (!categories.value.length) fetchCategories()
  fetchOptions('content_category_type')
})

const isConfirmClearAllOpen = ref(false)
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" :validate="validate" :validate-on="['blur']" @submit="onSubmit"
    @error="onFormError" class="flex flex-col h-full overflow-hidden">
    <div class="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
      <LazySharedLanguageSelector />

      <UTabs :items="[
        { label: $t('common.general'), icon: 'i-lucide-file-text', slot: 'general' },
        { label: $t('common.media'), icon: 'i-lucide-image', slot: 'media' },
        { label: $t('common.attributes'), icon: 'i-lucide-settings-2', slot: 'attributes' },
        { label: $t('common.seo_info'), icon: 'i-lucide-search', slot: 'seo' }
      ]" :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0' }" class="w-full">
        <template #general>
          <div class="grid grid-cols-1 md:grid-cols-5 gap-6 pt-3">
            <!-- Right Column: Image thumbnail -->
            <div class="md:col-span-2 flex flex-col items-center justify-center space-y-4">
              <div class="flex items-center justify-center w-full relative">
                <LazyMediaGallery v-model="state.thumbnail" size="185px" :multiple="false" accept="image/*"
                  :dropText="$t('common.avatar')" />
                <div class="absolute top-0 right-0">
                  <LazySharedQuickSync :source="state.thumbnail" :target="state" />
                </div>
              </div>
            </div>

            <!-- Left Column: Text Info -->
            <div class="md:col-span-3 space-y-5">
              <UFormField :label="$t('common.type')" name="type">
                <USelect v-model="state.type" :items="categoryTypes" class="w-full" />
              </UFormField>

              <UFormField :label="$t('common.parent')" name="pid">
                <USelectMenu v-model="state.pid" :items="parentOptions" searchable class="w-full"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value"
                  label-key="label" :placeholder="$t('common.select')">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>

              <UFormField :label="$t('common.title')" :name="`title.${contentLocale}`" required
                :hint="`${state.title[contentLocale]?.length || 0}/200 | ${contentLocale}`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="state.title[contentLocale]" :placeholder="$t('common.title')" class="w-full"
                  v-format-text:first @blur="onTitleBlur(contentLocale)" :maxlength="200" />
              </UFormField>

              <UFormField :label="$t('common.slug')" :name="`slug.${contentLocale}`"
                :hint="`${state.slug![contentLocale]?.length || 0}/200 | ${contentLocale}`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="state.slug![contentLocale]" :placeholder="$t('common.auto_generated')" class="w-full"
                  v-format-text :maxlength="200">
                  <template #trailing>
                    <UButton color="neutral" variant="ghost" icon="i-lucide-wand-2" class="rounded-full -mr-2"
                      @click="generateSlugLocal(contentLocale)" />
                  </template>
                </UInput>
              </UFormField>
              <UFormField :label="$t('common.tags')" name="tags">
                <LazyKeywordsInput v-model="state.tags" type="tag" scope="content" class="w-full"
                  :placeholder="$t('common.select')" @create="(k: any) => addLocalKeyword(k, 'tag', 'content')" />
              </UFormField>
            </div>

            <div class="md:col-span-full space-y-4">
              <UFormField :label="$t('common.description')" :name="`description.${contentLocale}`"
                :hint="`${state.description![contentLocale]?.length || 0}/500 | ${contentLocale}`"
                :ui="{ hint: 'text-[9px]' }">
                <UTextarea v-model="state.description![contentLocale]" :rows="4"
                  :placeholder="$t('common.content_description')" class="w-full" v-format-text:first :maxlength="500" />
              </UFormField>
            </div>
          </div>
        </template>

        <template #media>
          <div class="space-y-4 pt-3">
            <UFormField :label="$t('common.banner')" name="banner">
              <LazyMediaGallery v-model="state.banner" size="100%x230" :multiple="false" accept="image/*" />
            </UFormField>

            <UFormField name="gallery">
              <div class="flex items-center justify-between w-full">
                <span class="text-sm font-medium">{{ $t('common.gallery') }}</span>
                <UButton v-if="state.gallery && state.gallery.length > 0" icon="i-lucide-trash-2" size="xs"
                  variant="ghost" color="error" :label="$t('common.clear_all')" @click="isConfirmClearAllOpen = true" />
              </div>
              <LazyMediaGallery v-model="state.gallery" size="150px" :multiple="true" accept="image/*"
                class="overflow-y-auto max-h-80 " />
            </UFormField>
          </div>
        </template>

        <template #attributes>
          <div class="p-4">
            <LazyAttributesInput v-model="state.attributes" type="content" />
          </div>
        </template>

        <template #seo>
          <LazySharedSeoForm v-model="state.seo!" class="pt-3" />
        </template>
      </UTabs>
    </div>
    <LazyBaseConfirmModal v-model="isConfirmClearAllOpen" :title="$t('common.clear_all')"
      :description="$t('common.confirm_delete')" color="error" icon="i-lucide-trash-2"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.title')"
      @confirm="state.gallery = []; isConfirmClearAllOpen = false" />
  </UForm>
</template>
