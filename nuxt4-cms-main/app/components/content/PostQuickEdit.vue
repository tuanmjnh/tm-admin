<script setup lang="ts">
const props = defineProps<{
  itemId: string
  item?: Models.Content | null
}>()

const emit = defineEmits(['close', 'success'])

const { t } = useI18n()
const { getLocalizedValue, contentLocale, autoFillLocalizedField, initLocalizedField } = useContentLocale()
const { fetchPost, savePost, loading: adminLoading, postFormatOptions } = useAdminPost()
const formRef = ref()
const form = ref<any>(null)
const isFetching = ref(false)

const initForm = async () => {
  // Use props.item as initial temporary data if available for better UX
  if (props.item) {
    const data = JSON.parse(JSON.stringify(props.item))
    data.title = (data.title && typeof data.title === 'object') ? data.title : initLocalizedField(data.title)
    data.excerpt = (data.excerpt && typeof data.excerpt === 'object') ? data.excerpt : initLocalizedField(data.excerpt)
    data.content = (data.content && typeof data.content === 'object') ? data.content : initLocalizedField(data.content)
    data.attributes = data.attributes || []
    data.tags = data.tags || []
    data.categories = data.categories || []
    data.display = data.display || { flags: [], isFeatured: false, isPopular: false }
    form.value = data
  }

  // Always fetch full fresh data from API to ensure we have all fields (like excerpt, categories, etc.)
  isFetching.value = !form.value // Only show skeleton if we don't have initial data
  try {
    const res = await fetchPost(props.itemId)
    if (res) {
      const data = JSON.parse(JSON.stringify(res))
      data.title = (data.title && typeof data.title === 'object') ? data.title : initLocalizedField(data.title)
      data.excerpt = (data.excerpt && typeof data.excerpt === 'object') ? data.excerpt : initLocalizedField(data.excerpt)
      data.content = (data.content && typeof data.content === 'object') ? data.content : initLocalizedField(data.content)
      data.attributes = data.attributes || []
      data.tags = data.tags || []
      data.categories = data.categories || []
      data.display = data.display || { flags: [], isFeatured: false, isPopular: false }
      data.seo = data.seo || {}
      data.seo = data.seo || {}
      form.value = data
    }
  } finally {
    isFetching.value = false
  }
}

onMounted(async () => {
  initTree() // Fetch categories once
  initForm()
})

const { categories } = useAdminContentCategory()
const initTree = async () => {
  if (!categories.value.length) {
    await useAdminContentCategory().fetchCategories({ sort: 'sort' })
  }
}

const handleSubmit = async () => {
  if (!form.value) return

  // Autofill localized fields before submitting
  if (form.value.title) form.value.title = autoFillLocalizedField(form.value.title)
  if (form.value.excerpt) form.value.excerpt = autoFillLocalizedField(form.value.excerpt)
  if (form.value.content) form.value.content = autoFillLocalizedField(form.value.content)

  const success = await savePost(form.value)
  if (success) {
    emit('success')
    emit('close')
  }
}

defineExpose({
  submit: () => formRef.value?.submit()
})

const statusOptions = [
  { label: t('common.draft'), value: 'draft' },
  { label: t('common.published'), value: 'published' },
  { label: t('common.scheduled'), value: 'scheduled' },
  { label: t('common.archived'), value: 'archived' }
]

const { addLocalKeyword } = useAdminKeyword()

const showDisplaySettings = ref(false)
const showSeoModal = ref(false)
const displayFlagOptions = ref<Models.SystemData[]>([])
onMounted(async () => {
  displayFlagOptions.value = await useSystemData().fetchOptions('content_display_flag')
})
const displayItems = computed(() => {
  return displayFlagOptions.value.map(opt => ({
    id: opt.code,
    label: getLocalizedValue(opt.title)
  }))
})
</script>

<template>
  <div v-if="isFetching || !form" class="space-y-4">
    <USkeleton class="h-10 w-full" />
    <USkeleton class="h-24 w-full" />
    <div class="grid grid-cols-2 gap-4">
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-10 w-full" />
    </div>
    <USkeleton class="h-10 w-full" />
  </div>

  <UForm v-else ref="formRef" :state="form" class="space-y-6" @submit="handleSubmit">
    <!-- Header Bar: Language, Format, Active -->
    <div
      class="flex flex-col sm:flex-row items-center justify-between gap-4 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
      <LazySharedLanguageSelector hide-title class="w-full sm:w-auto min-w-[300px]" />
      <div class="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
        <UBadge color="secondary" variant="subtle" size="sm" class="uppercase font-bold tracking-wider">
          {{postFormatOptions.find(f => f.value === form.format)?.label || form.format}}
        </UBadge>

        <USeparator orientation="vertical" class="h-4 hidden sm:block" />

        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold uppercase text-gray-400">{{ $t('common.active') }}</span>
          <USwitch v-model="form.isActive" size="sm" />
        </div>
      </div>
    </div>

    <!-- Section 1: Media & Core Info -->
    <div class="grid grid-cols-1 md:grid-cols-12 gap-6">
      <!-- Thumbnail -->
      <div class="md:col-span-4 flex flex-col gap-2">
        <div class="relative group">
          <LazyMediaGallery v-model="form.thumbnail" size="100%x180" :multiple="false" accept="image/*"
            :drop-text="$t('common.thumbnail')" />
          <div class="absolute top-3 left-3 flex items-center transition-opacity">
            <LazySharedQuickSync :source="form.thumbnail" :target="form" />
          </div>
        </div>
      </div>

      <!-- Basic Text Info -->
      <div class="md:col-span-8 flex flex-col gap-4">
        <UFormField :label="$t('common.title')" :name="`title.${contentLocale}`" required
          :hint="`${form.title[contentLocale]?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="form.title[contentLocale]" class="w-full" :maxlength="255"
            :placeholder="$t('content.title_placeholder')" v-format-text:first />
        </UFormField>

        <UFormField :label="$t('common.excerpt')" :name="`excerpt.${contentLocale}`"
          :hint="`${form.excerpt[contentLocale]?.length || 0}/500 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UTextarea v-model="form.excerpt[contentLocale]" class="w-full" :rows="4" autoresize :maxlength="500"
            :placeholder="$t('content.excerpt_placeholder')" />
        </UFormField>
      </div>
    </div>

    <!-- Section 2: Organization & Classification -->
    <UCard :ui="{ body: 'p-4 space-y-6' }">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UFormField :label="$t('common.status')" name="status">
          <USelect v-model="form.status" :items="statusOptions" class="w-full" />
        </UFormField>

        <UFormField :label="$t('common.categories')" name="categories">
          <LazySharedCategoryHeTree v-model="form.categories" multiple type="content"
            :placeholder="$t('common.select_category')" />
        </UFormField>

        <UFormField :label="$t('common.format')" name="format" class="col-span-full sm:col-span-1">
          <USelect v-model="form.format" :items="postFormatOptions" class="w-full" />
        </UFormField>

        <UFormField :label="$t('common.author')" name="author">
          <LazyInputsInputAuthor v-model="form.author" :loading="adminLoading.item"
            :params="{ roles: ['ADMIN', 'MANAGER', 'CONTENT_WRITER', 'CONTENT_EDITOR', 'CONTENT_APPROVER'] }"
            :placeholder="$t('common.author')" class="w-full" />
        </UFormField>

        <UFormField :label="$t('tags.title')" name="tags" class="col-span-full">
          <LazyKeywordsInput v-model="form.tags" type="tag" scope="item" class="w-full"
            @create="(k: any) => addLocalKeyword(k, 'tag', 'item')" />
        </UFormField>

        <UFormField :label="$t('common.attributes')" name="attributes" class="col-span-full">
          <LazyAttributesInput v-model="form.attributes" type="content" use-slideover scrollable />
        </UFormField>

        <div class="flex items-center justify-between col-span-full">
          <span class="text-xs font-bold uppercase text-gray-400">{{ $t('common.display_settings') }}</span>
          <UButton color="neutral" variant="soft" icon="i-lucide-settings" size="xs"
            @click="showDisplaySettings = true" />
        </div>

        <div class="flex items-center justify-between col-span-full">
          <span class="text-xs font-bold uppercase text-gray-400">{{ $t('common.seo_info') }}</span>
          <UButton color="neutral" variant="soft" icon="i-lucide-search" size="xs" @click="showSeoModal = true" />
        </div>
      </div>
    </UCard>

    <LazyInputsInputSource v-model="form.source" />
  </UForm>

  <LazyBaseResponsiveModal v-model:open="showDisplaySettings" :title="$t('common.display_settings')"
    icon="i-lucide-settings">
    <template #body>
      <LazyContentDisplaySettings v-if="form?.display" v-model="form.display" :items="displayItems" />
    </template>
    <template #footer>
      <UButton block color="primary" variant="soft" @click="showDisplaySettings = false">
        {{ $t('common.update') }}
      </UButton>
    </template>
  </LazyBaseResponsiveModal>

  <LazyBaseResponsiveModal v-model:open="showSeoModal" :title="$t('common.seo_info')" icon="i-lucide-search">
    <template #body>
      <LazySharedSeoForm v-if="form?.seo" v-model="form.seo" />
    </template>
    <template #footer>
      <UButton block color="primary" variant="soft" @click="showSeoModal = false">
        {{ $t('common.update') }}
      </UButton>
    </template>
  </LazyBaseResponsiveModal>
</template>
