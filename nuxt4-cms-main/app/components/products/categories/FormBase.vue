<script setup lang="ts">
import type { CategoryInput } from '~~/shared/schemas/ItemCategory'
import type { FormSubmitEvent } from '#ui/types'

const props = defineProps<{
  category?: any
}>()
const emit = defineEmits(['submit'])

const {
  initLocalizedField,
  initLocalizedArrayField,
  autoFillLocalizedField,
  contentLocale
} = useContentLocale()

const formRef = ref()

const { schema, validate, fetchCategories } = useAdminItemCategory()
const { onError } = useFormError()
const itemCategoryStore = useItemCategoryStore()

const { addLocalKeyword } = useAdminKeyword()
const state = reactive<CategoryInput & { _id?: string }>({
  _id: undefined,
  tenantId: 'default',
  title: initLocalizedField(),
  slug: initLocalizedField(),
  description: initLocalizedField(),
  banner: null,
  thumbnail: null,
  gallery: [],
  attributes: [],
  tags: [],
  pid: null,
  sort: 0,
  isDeleted: false,
  seo: {
    title: initLocalizedField(),
    description: initLocalizedField(),
    keywords: initLocalizedArrayField(),
    image: null,
    ogType: 'website',
    robots: 'index, follow'
  }
})

const parentOptions = computed(() => {
  const categories = itemCategoryStore.categories || []
  const tree = listToTree(categories)

  return flattenTreeOptions(tree, {
    excludeId: props.category?._id,
    labelFn: (node) => typeof node.title === 'string'
      ? node.title
      : (node.title?.[contentLocale.value] || node.title?.en || 'Untitled')
  })
})

const { getDuplicateData, clearDuplicateData } = useDuplicateData()

// Watch category to populate state
watch(() => props.category, (category) => {
  if (category && category._id) {
    state._id = category._id
    state.tenantId = category.tenantId || 'default'
    state.title = { ...initLocalizedField(), ...(category.title || {}) }
    state.slug = { ...initLocalizedField(), ...(category.slug || {}) }
    state.description = { ...initLocalizedField(), ...(category.description || {}) }
    state.banner = category.banner
    state.thumbnail = category.thumbnail
    state.gallery = category.gallery || []
    state.attributes = category.attributes || []
    state.tags = (category.tags || []).map((t: any) => typeof t === 'object' ? (t.title || t._id) : t)
    state.pid = category.pid && typeof category.pid === 'object' ? category.pid._id : category.pid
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
  } else {
    // Check for duplicate data or parentId (when category is { pid: ... })
    const dup = getDuplicateData()
    const mergedData = { ...(category || {}), ...(dup || {}) }

    if (Object.keys(mergedData).length > 0) {
      state._id = undefined
      state.title = { ...initLocalizedField(), ...(mergedData.title || {}) }
      state.slug = initLocalizedField() // Always reset slug for duplicate/new
      state.description = { ...initLocalizedField(), ...(mergedData.description || {}) }
      state.banner = mergedData.banner
      state.thumbnail = mergedData.thumbnail
      state.gallery = mergedData.gallery || []
      state.attributes = mergedData.attributes || []
      state.tags = (mergedData.tags || []).map((t: any) => typeof t === 'object' ? (t.title || t._id) : t)
      state.pid = mergedData.pid && typeof mergedData.pid === 'object' ? mergedData.pid._id : mergedData.pid
      state.sort = mergedData.sort || 0
      state.isDeleted = !!mergedData.isDeleted

      const seoData = mergedData.seo || {}
      state.seo = {
        ...seoData,
        title: { ...initLocalizedField(), ...(seoData.title || {}) },
        description: { ...initLocalizedField(), ...(seoData.description || {}) },
        keywords: { ...initLocalizedArrayField(), ...(seoData.keywords || {}) },
        image: seoData.image || null
      }
      if (dup) clearDuplicateData()
    } else {
      // Reset
      state._id = undefined
      state.tenantId = 'default'
      state.title = initLocalizedField()
      state.slug = initLocalizedField()
      state.description = initLocalizedField()
      state.banner = null
      state.thumbnail = null
      state.gallery = []
      state.attributes = []
      state.tags = []
      state.pid = null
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
    }
  }
}, { immediate: true })

const onSubmit = () => {
  // Autofill localized fields
  state.title = autoFillLocalizedField(state.title)
  state.slug = autoFillLocalizedField(state.slug)
  state.description = autoFillLocalizedField(state.description)
  // Clone state to avoid reactivity issues upstream if they modify it, avoiding proxied object if possible
  emit('submit', JSON.parse(JSON.stringify(state)))
}

const onTitleBlur = (code: string) => {
  if (state.title[code] && !state.slug[code])
    state.slug[code] = toSlug(state.title[code])
}

const generateSlugLocal = (code: string) => {
  const slug = generateSlug(state.title, code, state.pid, itemCategoryStore.categories)
  if (slug) state.slug[code] = slug
}

defineExpose({
  submit: () => formRef.value?.submit()
})

onMounted(() => {
  if (!itemCategoryStore.categories.length) fetchCategories()
})

const isConfirmClearAllOpen = ref(false)
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" :validate="validate" :validate-on="['blur']" @submit="onSubmit"
    @error="onError" class="flex flex-col h-full overflow-hidden">
    <div class="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
      <LazySharedLanguageSelector />

      <UTabs :items="[
        { label: $t('common.general'), icon: 'i-lucide-file-text', slot: 'general' },
        { label: $t('common.media'), icon: 'i-lucide-image', slot: 'media' },
        { label: $t('common.attributes'), icon: 'i-lucide-settings-2', slot: 'attributes' },
        { label: $t('common.seo_info'), icon: 'i-lucide-search', slot: 'seo' }
      ]" :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0' }" class="w-full">
        <template #general>
          <div class="grid grid-cols-1 md:grid-cols-6 gap-6 pt-3">
            <!-- Right Column: Thumbnail -->
            <div class="md:col-span-3">
              <UFormField :label="$t('common.avatar')" name="thumbnail">
                <div class="flex items-center justify-center w-full relative">
                  <MediaGallery v-model="state.thumbnail" size="185px" :multiple="false" accept="image/*"
                    :dropText="$t('common.avatar')" />
                  <div class="absolute top-0 right-0">
                    <LazySharedQuickSync :source="state.thumbnail" :target="state" />
                  </div>
                </div>
              </UFormField>
            </div>

            <!-- Left Column: Text Info -->
            <div class="md:col-span-3 space-y-5">
              <UFormField :label="$t('common.parent')" name="pid">
                <USelectMenu v-model="state.pid" :items="parentOptions" searchable class="w-full"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value"
                  label-key="label" :placeholder="$t('common.select')">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField>

              <!-- <UFormField :label="$t('common.attributes')" name="attributes">
                <USelectMenu v-model="state.attributes" :items="attributeOptions" multiple searchable
                  class="w-full" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                  value-key="value" label-key="label" :placeholder="$t('common.select')">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </UFormField> -->

              <UFormField :label="$t('common.title')" :name="`title.${contentLocale}`" required
                :hint="`${state.title[contentLocale]?.length || 0}/100 | ${contentLocale}`"
                :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="state.title[contentLocale]" :placeholder="$t('common.name')" class="w-full"
                  v-format-text:first @blur="onTitleBlur(contentLocale)" :maxlength="100" />
              </UFormField>

              <UFormField :label="$t('common.slug')" :name="`slug.${contentLocale}`"
                :hint="`${state.slug[contentLocale]?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
                <UInput v-model="state.slug[contentLocale]" :placeholder="$t('common.auto_generated')" class="w-full"
                  v-format-text :maxlength="100">
                  <template #trailing>
                    <UButton color="neutral" variant="ghost" icon="i-lucide-wand-2" class="rounded-full -mr-2"
                      @click="generateSlugLocal(contentLocale)" />
                  </template>
                </UInput>
              </UFormField>
              <UFormField :label="$t('common.tags')" name="tags">
                <LazyKeywordsInput v-model="state.tags" type="tag" scope="item" class="w-full"
                  :placeholder="$t('common.select')" @create="(k: any) => addLocalKeyword(k, 'tag', 'item')" />
              </UFormField>
            </div>

            <UFormField :label="$t('common.description')" :name="`description.${contentLocale}`"
              :hint="`${state.description[contentLocale]?.length || 0}/500 | ${contentLocale}`"
              :ui="{ hint: 'text-[9px]' }" class="md:col-span-full">
              <UTextarea v-model="state.description[contentLocale]" :rows="4"
                :placeholder="$t('common.content_description')" class="w-full" :maxlength="500" v-format-text:first />
            </UFormField>

            <!-- <UFormField :label="$t('common.attributes')" name="attributes"
              class="md:col-span-full space-y-4 overflow-y-auto max-h-[200px]">
              <LazyAttributesInput v-model="state.attributes" type="item-category" />
            </UFormField> -->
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
            <LazyAttributesInput v-model="state.attributes" type="item" />
          </div>
        </template>

        <template #seo>
          <LazySharedSeoForm v-model="state.seo" class="pt-3" />
        </template>
      </UTabs>
    </div>
    <LazyBaseConfirmModal v-model="isConfirmClearAllOpen" :title="$t('common.clear_all')"
      :description="$t('common.confirm_delete')" color="error" icon="i-lucide-trash-2"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.title')"
      @confirm="state.gallery = []; isConfirmClearAllOpen = false" />
  </UForm>
</template>
