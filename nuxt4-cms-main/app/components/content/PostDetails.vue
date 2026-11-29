<script setup lang="ts">
/**
 * @file PostDetails.vue
 * @description A comprehensive component to display post details.
 */

const props = defineProps<{
  postId?: string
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

const { fetchPost, loading, getFormatLabel, getFormatIcon } = useAdminPost()

const currentItem = ref<Models.Content | null>(props.item || null)

const init = async () => {
  if (props.postId) {
    const data = await fetchPost(props.postId)
    if (data) {
      currentItem.value = data
    }
  }
}

onMounted(() => {
  init()
})

watch(() => props.postId, () => {
  init()
})

const getAuthorName = (post: any) => {
  if (!post?.author) return 'Unknown'
  if (typeof post.author === 'string') return post.author
  return post.author.name || post.author.fullName || post.author.profile?.fullName || post.author.username || 'Unknown'
}

const getAuthorAvatar = (post: any) => {
  if (!post?.author || typeof post.author === 'string') return undefined
  return getImage(post?.author?.avatar || post?.author?.profile?.avatar)
}

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

const getCreator = (post: any) => {
  const createEntry = post?.history?.find((h: any) => h.action === 'create')
  if (createEntry) {
    return createEntry.user?.profile?.fullName || createEntry.user?.username || createEntry.user?.email || t('common.system')
  }
  return post?.author?.fullName || post?.author?.profile?.fullName || post?.author?.username || t('common.system')
}

const tabs = [
  { label: t('content.overview'), icon: 'i-lucide-info', slot: 'overview' },
  { label: t('common.content'), icon: 'i-lucide-file-text', slot: 'content' },
  { label: t('content.seo'), icon: 'i-lucide-search', slot: 'seo' }
]

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const previewFiles = ref<any[]>([])

const openPreviewModal = (file: any, files: any[] = []) => {
  if (!file) return
  previewFile.value = file
  previewFiles.value = files
  isPreviewOpen.value = true
}

const firstMedia = computed(() => currentItem.value?.media?.[0])

defineEmits(['close'])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading State -->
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

    <!-- Data State -->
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
              <UIcon name="i-lucide-image" class="w-8 h-8" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-gray-500">
              <div class="flex items-center gap-1">
                <UAvatar :src="getAuthorAvatar(currentItem)" size="2xs" />
                <span>{{ getAuthorName(currentItem) }}</span>
              </div>
              <span>•</span>
              <span>{{ formatDate(currentItem.createdAt) }}</span>
            </div>
            <div class="flex items-center gap-2 mt-2">
              <UBadge size="sm" variant="soft" :color="getStatusColor(currentItem.status)">
                {{ t(`common.${currentItem.status}`) }}
              </UBadge>
              <UBadge size="sm" variant="soft" color="secondary" class="gap-1">
                <UIcon :name="getFormatIcon(currentItem.format)" class="size-3" />
                {{ getFormatLabel(currentItem.format) }}
              </UBadge>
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

      <!-- Content Tabs -->
      <div class="flex-1 min-h-0 flex flex-col">
        <UTabs :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar pr-2' }">
          <template #overview>
            <div class="space-y-6">
              <!-- Excerpt -->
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
                  <div class="space-y-3">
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
                      <span v-else class="text-xs text-gray-400 font-medium italic">
                        {{ t('content.uncategorized') }}
                      </span>
                    </div>
                  </div>

                  <div v-if="currentItem.tags?.length" class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.tags') }}
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <NuxtLink v-for="(tag, idx) in currentItem.tags" :key="idx"
                        :to="localeWebsiteUrl(`/tag/${typeof tag === 'string' ? tag : getLocalizedValue(tag.slug)}`)"
                        target="_blank">
                        <UBadge variant="soft" color="secondary" size="sm"
                          class="transition-colors hover:bg-gray-800/10 dark:hover:bg-gray-200/10">
                          #{{ typeof tag === 'string' ? tag : getLocalizedValue(tag.title) || tag.slug }}
                        </UBadge>
                      </NuxtLink>
                    </div>
                  </div>
                </div>

                <!-- Overview: Attribution & Settings -->
                <div class="space-y-6">
                  <!-- System Usage Tracking -->
                  <!-- <div class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('customers.system_attributes') || 'System info' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-bold uppercase tracking-tighter">
                          {{ t('common.created_by') }}
                        </span>
                        <span class="font-bold">{{ getCreator(currentItem) || t('common.system') }}</span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-bold uppercase tracking-tighter">
                          {{ t('common.created_at') }}
                        </span>
                        <span class="font-bold">{{ formatDate(currentItem.createdAt) }}</span>
                      </div>
                    </div>
                  </div> -->

                  <!-- Display Configuration -->
                  <div class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.display_settings') || 'Display Settings' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-4">
                      <div class="flex justify-between items-center text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.visibility') }}
                        </span>
                        <UBadge :color="currentItem.display?.showOnHome ? 'success' : 'neutral'" variant="soft"
                          size="sm" class="font-semibold">
                          {{ currentItem.display?.showOnHome ? t('common.show_on_home') : t('common.hidden') }}
                        </UBadge>
                      </div>
                      <div class="flex justify-between items-center text-xs">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">
                          {{ t('common.priority') }}
                        </span>
                        <span class="text-xs font-semibold">{{ currentItem.display?.priority || 0 }}</span>
                      </div>
                      <div v-if="currentItem.display?.flags?.length" class="space-y-2">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter block">
                          {{ t('common.mark') }}
                        </span>
                        <div class="flex flex-wrap gap-1.5 px-0.5">
                          <UBadge v-for="flag in currentItem.display.flags" :key="flag" size="sm" color="secondary"
                            variant="subtle" class="capitalize">
                            {{ t(`common.${flag}`) }}
                          </UBadge>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Attributes -->
                  <div v-if="currentItem.attributes?.length" class="space-y-2">
                    <div class="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">
                      {{ t('common.attributes') }}
                    </div>
                    <div
                      class="flex flex-col gap-2 p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800">
                      <div v-for="(attr, idx) in currentItem.attributes" :key="idx"
                        class="flex justify-between text-xs gap-4">
                        <span class="text-xs text-gray-400 font-semibold tracking-tighter">{{ attr.k }}</span>
                        <span class="text-xs text-gray-400 font-semibold text-right">{{ attr.v }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Source Information -->
                  <div v-if="currentItem.source?.name" class="space-y-2">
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
              class="bg-white dark:bg-gray-950 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 min-h-full space-y-6">
              <!-- Media Direct Preview for Video/Audio (Multiple) -->
              <div
                v-if="(currentItem.format === 'video' || currentItem.format === 'audio' || currentItem.format === 'dynamic') && currentItem.media?.length"
                class="space-y-3">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon :name="currentItem.format === 'audio' ? 'i-lucide-music' : 'i-lucide-video'" />
                  {{ t('common.media_preview') }} ({{ currentItem.media.length }})
                </div>
                <div class="max-h-[600px] overflow-y-auto custom-scrollbar pr-2 space-y-6 p-1">
                  <div v-for="(mediaItem, idx) in currentItem.media" :key="idx" class="space-y-3">
                    <div class="space-y-1">
                      <div class="text-xs font-bold text-gray-700 dark:text-gray-300">
                        {{ mediaItem.title || t('common.media_preview') + ' #' + (idx + 1) }}
                      </div>
                      <div v-if="mediaItem.excerpt" class="text-[11px] text-gray-500 italic leading-relaxed">
                        {{ mediaItem.excerpt }}
                      </div>
                    </div>
                    <div :class="[
                      (currentItem.format === 'video' || (currentItem.format === 'dynamic' && mediaItem.type === 'video')) ? 'aspect-video rounded-2xl' : 'rounded-xl',
                      'overflow-hidden border border-gray-200 dark:border-gray-800 bg-black shadow-lg'
                    ]">
                      <ContentMediaPlayer
                        :type="currentItem.format === 'dynamic' ? (mediaItem.type || 'video') : (currentItem.format === 'video' ? (mediaItem.type || 'video') : 'audio')"
                        :url="mediaItem.url" />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Gallery Format Display -->
              <div
                v-if="(currentItem.format === 'gallery' || currentItem.format === 'dynamic') && currentItem.gallery?.length"
                class="space-y-4">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-layers" />
                  {{ t('common.gallery') }} ({{ currentItem.gallery.length }})
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div v-for="(img, idx) in currentItem.gallery" :key="idx"
                    class="aspect-square rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 cursor-zoom-in group relative"
                    @click="openPreviewModal(img, currentItem.gallery)">
                    <NuxtImg :src="getImage(img?.url)" :alt="getLocalizedValue(img.title)" width="160" height="160"
                      class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                    <div
                      class="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                      <UIcon name="i-lucide-maximize" class="text-white w-6 h-6" />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Quote Format Display -->
              <div
                v-if="(currentItem.format === 'quote' || currentItem.format === 'dynamic') && currentItem.quote?.text"
                class="relative py-8 px-10 bg-primary/5 rounded-3xl border border-primary/10 overflow-hidden">
                <UIcon name="i-lucide-quote" class="absolute -top-2 -left-2 w-24 h-24 text-primary/10 -rotate-12" />
                <div class="relative z-10 space-y-4">
                  <blockquote
                    class="text-xl md:text-2xl font-serif italic text-gray-800 dark:text-gray-200 leading-relaxed">
                    "{{ getLocalizedValue(currentItem.quote.text) }}"
                  </blockquote>
                  <cite v-if="currentItem.quote.author" class="block text-sm font-bold text-primary not-italic">
                    — {{ currentItem.quote.author }}
                  </cite>
                </div>
              </div>

              <!-- Link Format Display -->
              <div v-if="(currentItem.format === 'link' || currentItem.format === 'dynamic') && currentItem.linkUrl"
                class="space-y-4">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-link" />
                  {{ t('common.ref_link') || 'Reference Link' }}
                </div>
                <div
                  class="p-6 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 flex flex-col items-center gap-4 text-center">
                  <div class="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <UIcon name="i-lucide-external-link" class="w-6 h-6" />
                  </div>
                  <div class="space-y-1">
                    <div class="text-sm font-bold text-gray-900 dark:text-gray-100 truncate max-w-md">
                      {{ currentItem.linkUrl }}
                    </div>
                    <p class="text-xs text-gray-500 italic">
                      {{ t('content.visit_external_link') }}
                    </p>
                  </div>
                  <UButton :to="currentItem.linkUrl" target="_blank" color="primary" variant="solid"
                    icon="i-lucide-external-link">
                    {{ t('common.visit_site') || 'Visit Website' }}
                  </UButton>
                </div>
              </div>

              <!-- Standard HTML Content -->
              <div class="prose prose-sm dark:prose-invert max-w-none">
                <div v-if="getLocalizedValue(currentItem.content)" v-html="getLocalizedValue(currentItem.content)" />
                <div v-else-if="!currentItem.gallery?.length && !currentItem.quote?.text && !currentItem.linkUrl"
                  class="flex flex-col items-center justify-center py-20 text-gray-400">
                  <UIcon name="i-lucide-file-text" class="w-12 h-12 opacity-20 mb-4" />
                  <p>{{ t('content.no_content_available') }}</p>
                </div>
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
                      {{ $t('common.keywords') }}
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
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ $t('common.seo_description') }}
                    </span>
                    <div class="text-xs text-gray-600 dark:text-gray-400 leading-relaxed max-w-lg">
                      {{ getLocalizedValue((currentItem.seo as any)?.description) ||
                        getLocalizedValue(currentItem.excerpt) ||
                        t('content.no_seo_description') }}
                    </div>
                  </div>
                </div>

                <div v-if="(currentItem.seo as any)?.image" class="space-y-2">
                  <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    {{ $t('common.og_image') }}
                  </span>
                  <div
                    class="aspect-video rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 cursor-zoom-in">
                    <NuxtImg :src="getImage(currentItem?.seo?.image)" class="w-full h-full object-cover" width="300"
                      height="168" @click="openPreviewModal({ url: currentItem?.seo?.image })" />
                  </div>
                </div>
              </div>
            </div>
          </template>
        </UTabs>
      </div>
    </div>
    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" :files="previewFiles" />
  </div>
</template>
