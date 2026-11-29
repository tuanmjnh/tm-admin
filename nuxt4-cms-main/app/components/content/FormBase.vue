<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  loading?: boolean
  isPage?: boolean
  schema?: any
  validate?: (state: any) => Promise<any[]>
}>()

const emit = defineEmits(['update:modelValue', 'submit'])

const { contentLocale } = useContentLocale()
const { postFormatOptions, getFormatLabel } = useAdminPost()
const { onError } = useFormError()
const { editorType } = useDashboard()

const formRef = ref()
const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const isSidebarOpen = ref(false)
const extraSections = ref<string[]>([])

const activateSectionsFromData = () => {
  if (form.value.gallery?.length) addSection('gallery')

  const mTypes = form.value.media?.map((m: any) => m.type) || []
  if (mTypes.some((t: string) => ['video', 'iframe', 'embed'].includes(t))) addSection('video')
  if (mTypes.includes('audio')) addSection('audio')

  if (form.value.quote && (Object.values(form.value.quote.text || {}).some(v => v) || form.value.quote.author)) {
    addSection('quote')
  }
  if (form.value.linkUrl) addSection('link')
}

// Auto-activate sections based on existing data on mount
onMounted(() => {
  // Only auto-activate extra sections if the format is dynamic
  // This prevents non-dynamic formats from showing multiple sections even if data exists
  if (form.value.format === 'dynamic') {
    activateSectionsFromData()
  } else if (form.value.format === 'quote' && !form.value.quote) {
    form.value.quote = { text: {}, author: '' }
  }
})

// Support preserving sections when switching to dynamic
watch(() => form.value.format, (newFormat) => {
  if (newFormat === 'dynamic') {
    activateSectionsFromData()
  } else if (newFormat === 'quote' && !form.value.quote) {
    form.value.quote = { text: {}, author: '' }
  }
})

const isShown = (key: string) => {
  if (form.value.format === key) return true
  // Only allow extra sections from the list if format is dynamic
  return form.value.format === 'dynamic' && extraSections.value.includes(key)
}

const addSection = (key: string) => {
  if (!extraSections.value.includes(key)) {
    extraSections.value.push(key)

    if (key === 'quote' && !form.value.quote) {
      form.value.quote = { text: {}, author: '' }
    }
  }
}

const isConfirmVisible = ref(false)
const sectionToHide = ref<string | null>(null)

const hideSection = (key: string) => {
  sectionToHide.value = key
  isConfirmVisible.value = true
}

const performHideSection = () => {
  const key = sectionToHide.value
  if (!key) return

  extraSections.value = extraSections.value.filter(s => s !== key)

  // Clear data when section is hidden
  if (key === 'gallery') {
    form.value.gallery = []
  } else if (key === 'video') {
    form.value.media = form.value.media?.filter((m: any) => m.type === 'audio') || []
  } else if (key === 'audio') {
    form.value.media = form.value.media?.filter((m: any) => m.type !== 'audio') || []
  } else if (key === 'quote') {
    form.value.quote = null
  } else if (key === 'link') {
    form.value.linkUrl = ''
  }

  isConfirmVisible.value = false
  sectionToHide.value = null
}

const addMenuItems = computed(() => {
  // Only allow adding sections if format is "dynamic"
  if (form.value.format !== 'dynamic') return []

  return postFormatOptions.value
    .filter(opt => opt.value !== 'standard' && opt.value !== 'dynamic' && !isShown(opt.value))
    .map(opt => ({
      label: opt.label,
      icon: opt.icon,
      onSelect: () => addSection(opt.value)
    }))
})

const onTitleBlur = (code: string) => {
  if (form.value.title[code] && !form.value.slug[code])
    form.value.slug[code] = toSlug(form.value.title[code])
}

const generateSlugLocal = (code: string) => {
  const categories = [] // For posts/pages, we might not have a direct categories list here like in Category forms
  // But wait, many posts HAVE categories. We should check if we can prefix.
  // However, usually only category forms use the hierarchical slug prefixing.
  // For standard posts, we just generate from title.
  const slug = generateSlug(form.value.title, code)
  if (slug) form.value.slug[code] = slug
}

const openSidebar = () => {
  isSidebarOpen.value = true
}

defineExpose({
  submit: () => formRef.value?.submit(),
  openSidebar,
  isSidebarOpen,
  formRef
})

const isConfirmClearAllOpen = ref(false)
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" :validate="validate" :validate-on="['blur']"
    @submit="$emit('submit', $event)" @error="onError" class="space-y-6">
    <div class="grid gap-6 lg:grid-cols-8">
      <!-- Main Content -->
      <div class="lg:col-span-6 space-y-6">
        <UCard :ui="{ header: 'font-bold' }">
          <template #header>
            {{ $t('common.info') }}
            <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase ml-1">
              ({{ contentLocale }})
            </span>
          </template>

          <div v-if="contentLocale" class="space-y-5">
            <UFormField :label="$t('common.title')" :name="`title.${contentLocale}`"
              :hint="`${form.title[contentLocale]?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }"
              required>
              <UInput v-model="form.title[contentLocale]" :placeholder="$t('content.title_placeholder')" class="w-full"
                v-format-text:first @blur="onTitleBlur(contentLocale)" :maxlength="255" />
            </UFormField>

            <UFormField :label="$t('common.slug')" :name="`slug.${contentLocale}`"
              :hint="`${form.slug[contentLocale]?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="form.slug[contentLocale]" :placeholder="$t('content.slug_placeholder')" class="w-full"
                v-format-text :maxlength="255">
                <template #trailing>
                  <UButton color="neutral" variant="ghost" icon="i-lucide-wand-2" class="rounded-full -mr-2"
                    @click="generateSlugLocal(contentLocale)" />
                </template>
              </UInput>
            </UFormField>

            <UFormField :label="$t('common.excerpt')" :name="`excerpt.${contentLocale}`"
              :hint="`${form.excerpt[contentLocale]?.length || 0}/500 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
              <UTextarea v-model="form.excerpt[contentLocale]" :rows="3"
                :placeholder="$t('content.excerpt_placeholder')" class="w-full" v-format-text:first :maxlength="500" />
            </UFormField>
          </div>
        </UCard>

        <!-- Dynamic/Media Content -->
        <UCard v-if="form.type === 'post' && form.format !== 'standard'" :ui="{ header: 'font-bold' }">
          <template #header>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span>
                  {{ form.format === 'dynamic' ? $t('content.dynamic_format') : getFormatLabel(form.format) }}
                </span>
                <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase">
                  ({{ contentLocale }})
                </span>
              </div>
              <div class="flex items-center gap-2">
                <UButton v-if="isShown('gallery') && form.gallery?.length > 0" icon="i-lucide-trash-2" size="xs"
                  variant="ghost" color="error" :label="$t('common.clear_all')" @click="isConfirmClearAllOpen = true" />

                <UDropdownMenu v-if="addMenuItems.length" :items="addMenuItems" :ui="{ content: 'w-48' }">
                  <UButton color="primary" variant="ghost" icon="i-lucide-plus" size="xs"
                    :label="$t('common.add_section')" />
                </UDropdownMenu>
              </div>
            </div>
          </template>

          <div class="space-y-8 divide-y divide-gray-100 dark:divide-gray-800">
            <!-- Gallery Section -->
            <div v-if="isShown('gallery')" class="pt-6 first:pt-0">
              <LazyContentGalleryFormat v-model="form.gallery" :content-locale="contentLocale"
                :is-dynamic="form.format === 'dynamic'" :show-remove="form.format !== 'gallery'"
                @remove="hideSection('gallery')" />
            </div>

            <!-- Video Section -->
            <div v-if="isShown('video')" class="pt-6 first:pt-0 space-y-4">
              <div v-if="form.format === 'dynamic'" class="flex items-center justify-between">
                <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-play-circle" class="size-3.5 text-primary" />
                  {{ $t('common.video') }}
                </label>
                <UTooltip :text="$t('common.remove')">
                  <UButton v-if="form.format !== 'video'" icon="i-lucide-x" color="error" variant="ghost" size="xs"
                    @click="hideSection('video')" />
                </UTooltip>
              </div>
              <LazyContentVideoFormat v-model="form.media" />
            </div>

            <!-- Audio Section -->
            <div v-if="isShown('audio')" class="pt-6 first:pt-0 space-y-4">
              <div v-if="form.format === 'dynamic'" class="flex items-center justify-between">
                <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-mic" class="size-3.5 text-primary" />
                  {{ $t('common.audio') }}
                </label>
                <UTooltip :text="$t('common.remove')">
                  <UButton v-if="form.format !== 'audio'" icon="i-lucide-x" color="error" variant="ghost" size="xs"
                    @click="hideSection('audio')" />
                </UTooltip>
              </div>
              <LazyContentAudioFormat v-model="form.media" is-show-direct-preview />
            </div>

            <!-- Quote Section -->
            <div v-if="isShown('quote')" class="pt-6 first:pt-0 space-y-4">
              <div v-if="form.format === 'dynamic'" class="flex items-center justify-between">
                <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-quote" class="size-3.5 text-primary" />
                  {{ $t('common.quote') }}
                </label>
                <UTooltip :text="$t('common.remove')">
                  <UButton v-if="form.format !== 'quote'" icon="i-lucide-x" color="error" variant="ghost" size="xs"
                    @click="hideSection('quote')" />
                </UTooltip>
              </div>
              <UFormField :label="$t('content.quote_text')" :name="`quote.text.${contentLocale}`" :hint="contentLocale">
                <UTextarea v-model="form.quote.text[contentLocale]" :rows="3" class="w-full" />
              </UFormField>
              <UFormField :label="$t('content.quote_author')">
                <UInput v-model="form.quote.author" class="w-full" />
              </UFormField>
            </div>

            <!-- Link Section -->
            <div v-if="isShown('link')" class="pt-6 first:pt-0 space-y-4">
              <div v-if="form.format === 'dynamic'" class="flex items-center justify-between">
                <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-link" class="size-3.5 text-primary" />
                  {{ $t('common.link') }}
                </label>
                <UTooltip :text="$t('common.remove')">
                  <UButton v-if="form.format !== 'link'" icon="i-lucide-x" color="error" variant="ghost" size="xs"
                    @click="hideSection('link')" />
                </UTooltip>
              </div>
              <UFormField :label="$t('common.link')">
                <UInput v-model="form.linkUrl" placeholder="https://..." class="w-full" />
              </UFormField>
            </div>

            <!-- Empty State if no format content -->
            <div
              v-if="!isShown('gallery') && !isShown('video') && !isShown('audio') && !isShown('quote') && !isShown('link')"
              class="py-12 text-center text-gray-400 italic text-sm">
              {{ $t('content.no_additional_formats') }}
            </div>
          </div>
        </UCard>

        <UCard :ui="{ header: 'font-bold' }">
          <template #header>
            {{ $t('common.seo_info') }}
            <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase ml-1">
              ({{ contentLocale }})
            </span>
          </template>
          <LazySharedSeoForm v-model="form.seo" />
        </UCard>

        <UCard :ui="{ header: 'font-bold', body: 'p-0 sm:p-0' }">
          <template #header>
            <div class="flex items-center justify-between">
              <div>
                {{ $t('common.content') }}
                <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase ml-1">
                  ({{ contentLocale }})
                </span>
              </div>
              <LazySharedEditorTypeSwitch />
            </div>
          </template>
          <LazyEditorTiptap v-if="editorType === 'Tiptap'" v-model="form.content[contentLocale]" contentType="html"
            is-bubble class="w-full min-h-[500px] max-h-[510px] overflow-y-auto" />
          <LazyEditorTinymce v-else-if="editorType === 'Tinymce'" v-model="form.content[contentLocale]"
            contentType="html" is-bubble class="w-full min-h-[500px] max-h-[510px] overflow-y-auto" />
        </UCard>
      </div>

      <!-- Desktop Sidebar -->
      <div class="hidden lg:block lg:col-span-2">
        <LazyContentFormSidebar v-model="form">
          <template #sidebar-extras>
            <slot name="sidebar-extras" />
          </template>
          <template #sidebar-cards="{ locale }">
            <slot name="sidebar-cards" :locale="locale" />
          </template>
        </LazyContentFormSidebar>
      </div>
    </div>

    <!-- Mobile Sidebar Slideover -->
    <LazyBaseResponsiveSlideover v-if="isSidebarOpen" v-model:open="isSidebarOpen" :modal="false" side="right"
      :title="$t('common.settings')" :description="$t('common.settings_description')">
      <template #body>
        <LazyContentFormSidebar v-model="form">
          <template #sidebar-extras>
            <slot name="sidebar-extras" />
          </template>
          <template #sidebar-cards="{ locale }">
            <slot name="sidebar-cards" :locale="locale" />
          </template>
        </LazyContentFormSidebar>
      </template>
      <template #footer>
        <UButton block :label="$t('common.update')" color="primary" variant="soft" @click="isSidebarOpen = false" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Confirm Hide Section -->
    <LazyBaseConfirmModal v-model="isConfirmVisible" :title="$t('confirm.delete_title')"
      :description="$t('confirm.delete_desc')" :confirm-label="$t('confirm.accept')" :cancel-label="$t('common.cancel')"
      color="error" icon="i-lucide-alert-triangle" @confirm="performHideSection" />

    <!-- Confirm Clear All Modal -->
    <LazyBaseConfirmModal v-model="isConfirmClearAllOpen" :title="$t('common.clear_all')"
      :description="$t('common.confirm_delete')" color="error" icon="i-lucide-trash-2"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.title')"
      @confirm="form.gallery = []; isConfirmClearAllOpen = false" />
  </UForm>
</template>
