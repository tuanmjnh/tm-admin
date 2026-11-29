<script setup lang="ts">
/**
 * @file PageDetails.vue
 * @description A comprehensive component to display page details.
 */

const props = defineProps<{
  pageId?: string
  item?: Models.Content
}>()

const { t } = useI18n()
const { getLocalizedValue, contentLocale, defaultContentLocale } = useContentLocale()
const { formatDate } = useDateTime()
const { localeWebsiteUrl } = useWebsite()

const localizedKeywords = computed(() => {
  const keywords = (currentItem.value?.seo as any)?.keywords
  if (!keywords) return []
  if (typeof keywords === 'string') return [keywords]
  if (Array.isArray(keywords)) return keywords
  return (keywords[contentLocale.value] || keywords[defaultContentLocale.value] || Object.values(keywords)[0] || []) as string[]
})

const { fetchPage, loading } = useAdminPage()

const currentItem = ref<Models.Content | null>(props.item || null)

const init = async () => {
  if (props.pageId) {
    const data = await fetchPage(props.pageId)
    if (data) {
      currentItem.value = data
    }
  }
}

onMounted(() => {
  init()
})

watch(() => props.pageId, () => {
  init()
})

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

const tabs = [
  { label: t('content.overview'), icon: 'i-lucide-info', slot: 'overview' },
  { label: t('common.content'), icon: 'i-lucide-file-text', slot: 'content' },
  { label: t('content.seo'), icon: 'i-lucide-search', slot: 'seo' }
]

const getAuthorName = (author: any) => {
  if (!author) return 'Unknown'
  if (typeof author === 'string') return author
  return author.name || author.fullName || author.profile?.fullName || author.username || 'Unknown'
}

const getAuthorAvatar = (author: any) => {
  if (!author || typeof author === 'string') return undefined
  return getImage(author.avatar || author.profile?.avatar)
}

const templates = [
  { label: t('content.templates.default'), value: 'default' },
  { label: t('content.templates.full_width'), value: 'full_width' },
  { label: t('content.templates.landing'), value: 'landing' },
  { label: t('content.templates.contact'), value: 'contact' }
]

const getTemplateLabel = (template?: string) => {
  return templates.find(t => t.value === template)?.label || t('content.templates.default')
}

const getAuthorEmail = (author: any) => {
  if (!author || typeof author === 'string') return undefined
  return author.email
}

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

const openPreviewModal = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

defineEmits(['close'])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading -->
    <div v-if="loading.item && !currentItem" class="p-6 space-y-6">
      <div class="flex gap-6">
        <USkeleton class="w-24 h-24 rounded-2xl" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Data -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header -->
      <div class="pb-6 shrink-0">
        <div class="flex items-center gap-4 md:gap-6">
          <div
            class="w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shrink-0 shadow-sm transition-transform hover:scale-105 cursor-pointer">
            <NuxtImg v-if="currentItem?.thumbnail" :src="getImage(currentItem?.thumbnail)"
              class="w-full h-full object-cover" width="96" height="96"
              @click="openPreviewModal(currentItem.thumbnail)" />
            <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
              <UIcon name="i-lucide-file-text" class="w-8 h-8 opacity-20" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-gray-500">
              <span v-if="currentItem.publishedAt">{{ formatDate(currentItem.publishedAt) }}</span>
              <UBadge size="sm" variant="soft" :color="getStatusColor(currentItem.status)">
                {{ t(`common.${currentItem.status}`) }}
              </UBadge>
              <span v-if="currentItem.template"
                class="text-xs px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded font-medium text-gray-400">
                {{ getTemplateLabel(currentItem.template) }}
              </span>
            </div>
            <div class="flex items-center gap-2 mt-2">
              <div
                class="text-[10px] text-gray-400 font-mono truncate max-w-[350px] py-0.5 px-1.5 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
                /{{ getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug) }}
              </div>
              <UButton
                :to="localeWebsiteUrl(getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug))"
                target="_blank" variant="ghost" color="neutral" size="xs" icon="i-lucide-external-link" square />
            </div>
          </div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex-1 min-h-0 flex flex-col">
        <UTabs :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar' }">
          <template #overview>
            <div class="space-y-6">
              <div v-if="getLocalizedValue(currentItem.excerpt)" class="space-y-2">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  {{ t('common.excerpt') }}
                </div>
                <div
                  class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm italic text-gray-600 dark:text-gray-400">
                  {{ getLocalizedValue(currentItem.excerpt) }}
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Taxonomy: Categories & Tags -->
                <div class="space-y-6">
                  <div v-if="currentItem.categories?.length || currentItem.tags?.length" class="space-y-3">
                    <div v-if="currentItem.categories?.length" class="space-y-2">
                      <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                        {{ t('common.categories') }}
                      </div>
                      <div class="flex flex-wrap gap-2">
                        <template v-if="currentItem.categories?.length">
                          <UBadge v-for="cat in currentItem.categories" :key="typeof cat === 'string' ? cat : cat._id"
                            variant="subtle" color="primary">
                            {{ typeof cat === 'string' ? cat : (cat.title ? getLocalizedValue(cat.title) : 'Unnamed') }}
                          </UBadge>
                        </template>
                      </div>
                    </div>
                    <div v-if="currentItem.tags?.length" class="space-y-2">
                      <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                        {{ t('common.tags') }}
                      </div>
                      <div class="flex flex-wrap gap-2">
                        <UBadge v-for="(tag, idx) in currentItem.tags" :key="idx" variant="soft" color="neutral"
                          size="xs">
                          #{{ typeof tag === 'string' ? tag : getLocalizedValue(tag.slug) }}
                        </UBadge>
                      </div>
                    </div>

                    <!-- <div v-if="currentItem.attributes?.length" class="space-y-2">
                      <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                        {{ t('common.attributes') }}
                      </div>
                      <div
                        class="flex flex-col gap-2 p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800">
                        <div v-for="(attr, idx) in currentItem.attributes" :key="idx"
                          class="flex justify-between text-xs gap-4">
                          <span class="text-gray-400 font-bold uppercase tracking-tighter">{{ attr.title }}</span>
                          <span class="font-bold text-right">{{ attr.value }}</span>
                        </div>
                      </div>
                    </div> -->
                  </div>

                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('content.page_structure') }}
                    </div>
                    <div
                      class="flex flex-col gap-2 p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800">
                      <!-- <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-bold uppercase tracking-tighter">
                          {{ t('common.status') }}
                        </span>
                        <UBadge :color="getStatusColor(currentItem.status)" variant="soft" size="sm"
                          class="font-bold uppercase">
                          {{ t(`common.${currentItem.status}`) }}
                        </UBadge>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-bold uppercase tracking-tighter">
                          {{ t('common.template') }}
                        </span>
                        <span class="font-bold">{{ getTemplateLabel(currentItem.template) }}</span>
                      </div> -->
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.parent') }}
                        </span>
                        <span class="font-semibold text-primary-500">
                          {{ currentItem.parent ? (typeof currentItem.parent === 'string' ? currentItem.parent :
                            getLocalizedValue(currentItem.parent.title)) : t('common.none') }}
                        </span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.display_order') }}
                        </span>
                        <span class="font-semibold">{{ currentItem.sort || 0 }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Attributes -->
                  <div v-if="currentItem.attributes?.length" class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.attributes') }}
                    </div>
                    <div
                      class="flex flex-col gap-2 p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800">
                      <div v-for="(attr, idx) in currentItem.attributes" :key="idx"
                        class="flex justify-between text-xs gap-4">
                        <span class="text-gray-400 font-semibold tracking-tighter">{{ attr.k }}</span>
                        <span class="text-gray-400 font-semibold text-right">{{ attr.v }}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- System Info & Attribution -->
                <div class="space-y-6">
                  <div class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('customers.system_attributes') || 'System info' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs text-gray-500">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.created_by') }}
                        </span>
                        <div class="flex items-center gap-1.5 font-semibold text-gray-600 dark:text-gray-500">
                          <UAvatar :src="getAuthorAvatar(currentItem.author)" size="3xs" />
                          {{ getAuthorName(currentItem.author) }}
                        </div>
                      </div>
                      <div class="flex justify-between text-xs text-gray-500">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.created_at') }}
                        </span>
                        <div class="flex items-center gap-1.5 font-semibold text-gray-400 dark:text-gray-500">
                          <UIcon name="i-lucide-clock" />
                          <span>{{ formatDate(currentItem.createdAt) }}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Source Information -->
                  <div v-if="currentItem.source?.name" class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.source_info') || 'Source Information' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.source_name') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-bold">{{ currentItem.source.name }}</span>
                          <UButton v-if="currentItem.source.url" :to="currentItem.source.url" target="_blank"
                            variant="ghost" color="neutral" size="xs" icon="i-lucide-external-link" square />
                        </div>
                      </div>
                      <div v-if="currentItem.source.license" class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.license') || 'License' }}
                        </span>
                        <span class="font-medium text-gray-500">{{ currentItem.source.license }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template #content>
            <div
              class="bg-white dark:bg-gray-950 p-8 rounded-2xl border border-gray-200 dark:border-gray-800 min-h-full prose prose-sm dark:prose-invert max-w-none">
              <div v-if="getLocalizedValue(currentItem.content)" v-html="getLocalizedValue(currentItem.content)" />
              <div v-else class="flex flex-col items-center justify-center py-20 text-gray-400">
                <UIcon name="i-lucide-file-text" class="w-12 h-12 opacity-20 mb-4" />
                <p>{{ t('content.no_page_content') }}</p>
              </div>
            </div>
          </template>

          <template #seo>
            <div class="space-y-6">
              <div
                class="p-6 bg-blue-50/30 dark:bg-blue-900/10 rounded-2xl border border-blue-100/50 dark:border-blue-900/50 space-y-4">
                <div class="flex items-center gap-2 text-primary-500 font-bold text-sm">
                  <UIcon name="i-lucide-search" />
                  {{ t('content.search_engine_preview') }}
                </div>
                <div class="space-y-1">
                  <div class="text-blue-600 dark:text-blue-400 text-lg font-medium hover:underline cursor-pointer">
                    {{ getLocalizedValue((currentItem.seo as any)?.title) || getLocalizedValue(currentItem.title) }}
                  </div>
                  <div class="text-emerald-600 dark:text-emerald-500 text-sm">
                    {{ localeWebsiteUrl(getLocalizedValue(currentItem.fullPath) || getLocalizedValue(currentItem.slug)
                      || '') }}
                  </div>
                  <div class="text-gray-600 dark:text-gray-400 text-sm line-clamp-2">
                    {{ getLocalizedValue((currentItem.seo as any)?.description) ||
                      getLocalizedValue(currentItem.excerpt) ||
                      t('content.no_seo_description') }}
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Meta Details -->
                <div class="space-y-4">
                  <div class="space-y-1">
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.keywords') }}
                    </span>
                    <div class="flex flex-wrap gap-2 mt-1">
                      <template v-if="localizedKeywords.length">
                        <UButton v-for="key in localizedKeywords" :key="(key as any)" variant="soft" color="secondary"
                          size="xs" :to="localeWebsiteUrl(`/search?q=${key}`)" target="_blank">
                          {{ key }}
                        </UButton>
                      </template>
                      <span v-else class="text-xs text-gray-400 italic">{{ t('common.none') }}</span>
                    </div>
                  </div>

                  <div class="space-y-1">
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{{
                      $t('common.seo_description') }}</span>
                    <div class="text-xs text-gray-600 dark:text-gray-400 leading-relaxed max-w-lg">
                      {{ getLocalizedValue((currentItem.seo as any)?.description) ||
                        getLocalizedValue(currentItem.excerpt) ||
                        t('content.no_seo_description') }}
                    </div>
                  </div>
                </div>

                <div v-if="(currentItem.seo as any)?.image" class="space-y-2">
                  <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    {{ t('common.og_image') }}
                  </span>
                  <div
                    class="aspect-video rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 cursor-zoom-in">
                    <NuxtImg :src="getImage(currentItem?.seo?.image)" class="w-full h-full object-cover" width="300"
                      height="168" @click="openPreviewModal(currentItem?.seo?.image)" />
                  </div>
                </div>
              </div>
            </div>
          </template>
        </UTabs>
      </div>
    </div>
    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
  </div>
</template>
