<script setup lang="ts">
const props = defineProps<{
  categoryId?: string
  item?: Models.ContentCategory
}>()

const { t } = useI18n()
const { formatDate } = useDateTime()
const { fetchCategory, loading, getCategoryTypeLabel } = useAdminContentCategory()
const { getLocalizedValue, contentLocale, defaultContentLocale } = useContentLocale()
const { localeWebsiteUrl } = useWebsite()
const { fetchOptions } = useSystemData()

const categoryTypeLabel = computed(() => {
  return getCategoryTypeLabel(currentItem.value?.type || '')
})

const localizedKeywords = computed(() => {
  const keywords = currentItem.value?.seo?.keywords
  if (!keywords) return []
  if (typeof keywords === 'string') return [keywords]
  if (Array.isArray(keywords)) return keywords
  return (keywords[contentLocale.value] || keywords[defaultContentLocale.value] || Object.values(keywords)[0] || []) as string[]
})

const currentItem = ref<Models.ContentCategory | null>(props.item || null)

const init = async () => {
  if (props.categoryId) {
    const data = await fetchCategory(props.categoryId)
    if (data) {
      currentItem.value = data
    }
  }
}

onMounted(() => {
  init()
  fetchOptions('content_category_type')
})

watch(() => props.categoryId, () => {
  init()
})

const tabs = computed(() => [
  { label: t('content.overview'), icon: 'i-lucide-info', slot: 'overview' },
  { label: t('common.media'), icon: 'i-lucide-image', slot: 'media' },
  { label: t('common.seo_info'), icon: 'i-lucide-search', slot: 'seo' }
])

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

const openPreview = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

defineEmits(['close'])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading State -->
    <div v-if="loading.item && !currentItem" class="p-6 space-y-6 text-primary">
      <div class="flex gap-6">
        <USkeleton class="w-24 h-24 rounded-2xl" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-6 w-1/3" />
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <div class="grid grid-cols-2 gap-4">
        <USkeleton class="h-32 w-full" />
        <USkeleton class="h-32 w-full" />
      </div>
    </div>

    <!-- Data State -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header -->
      <div class="pb-6 shrink-0">
        <div class="flex items-center gap-4 md:gap-6">
          <div
            class="w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shrink-0 shadow-sm transition-transform hover:scale-105 cursor-pointer">
            <template v-if="currentItem.thumbnail">
              <NuxtImg :src="getImage(currentItem.thumbnail)" class="w-full h-full object-cover" width="96" height="96"
                @click="openPreview(currentItem.thumbnail)" />
            </template>
            <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
              <UIcon name="i-lucide-folder" class="w-10 h-10 font-bold text-primary" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <!-- <h2 class="text-xl md:text-2xl font-bold truncate text-primary uppercase italic">
              {{ getLocalizedValue(currentItem.title) }}
            </h2> -->
            <div class="flex items-center gap-2 mt-1">
              <UBadge color="neutral" variant="outline" size="sm" class="font-mono">
                {{ categoryTypeLabel }}
              </UBadge>
              <UBadge :color="currentItem.isDeleted ? 'error' : 'success'" variant="soft" size="sm">
                {{ t(currentItem.isDeleted ? 'common.trash' : 'common.active') }}
              </UBadge>
            </div>
            <div class="flex items-center gap-2 mt-3">
              <div
                class="text-[10px] text-gray-400 font-mono truncate max-w-[350px] py-0.5 px-1.5 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
                /{{ getLocalizedValue(currentItem.slug) }}
              </div>
              <UButton :to="localeWebsiteUrl(getLocalizedValue(currentItem.slug) || '')" target="_blank" variant="ghost"
                color="neutral" size="xs" icon="i-lucide-external-link" square />
            </div>
          </div>
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col">
        <UTabs :items="tabs" class="w-full h-full flex flex-col font-bold"
          :ui="{ list: 'px-4 sm:px-6 flex-nowrap overflow-x-auto scrollbar-hide shrink-0', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 overflow-y-auto custom-scrollbar py-4 sm:py-6 px-4 sm:px-6 pb-24' }">
          <template #overview>
            <div class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Info Section -->
                <div class="space-y-6">
                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.description') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm whitespace-pre-wrap min-h-[100px]">
                      {{ getLocalizedValue(currentItem.description) || t('common.no_data') }}
                    </div>
                  </div>
                </div>

                <!-- Attributes & System Section -->
                <div class="space-y-6">
                  <div class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.system_info') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div v-if="currentItem.pid" class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.parent') }}</span>
                        <span class="font-bold">
                          {{ typeof currentItem.pid === 'string' ? currentItem.pid :
                            getLocalizedValue(currentItem.pid?.title) }}
                        </span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.sort') }}</span>
                        <span class="font-bold">{{ currentItem.sort }}</span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.created_at') }}</span>
                        <span class="font-bold">{{ formatDate(currentItem.createdAt) }}</span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.updated_at') }}</span>
                        <span class="font-bold">{{ formatDate(currentItem.updatedAt) }}</span>
                      </div>
                    </div>
                  </div>

                  <div v-if="currentItem.tags?.length" class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.tags') }}
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <NuxtLink v-for="(tag, idx) in currentItem.tags" :key="idx"
                        :to="localeWebsiteUrl(`/tag/${typeof tag === 'string' ? tag : (getLocalizedValue(tag.slug))}`)"
                        target="_blank">
                        <UBadge variant="soft" color="secondary" size="sm"
                          class="transition-colors hover:bg-gray-800/10 dark:hover:bg-gray-200/10 font-bold">
                          #{{ typeof tag === 'string' ? tag : (getLocalizedValue(tag.title) || tag.slug) }}
                        </UBadge>
                      </NuxtLink>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <template #media>
            <div class="space-y-8">
              <!-- Banner Section -->
              <div v-if="currentItem.banner" class="space-y-3">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-image" class="w-3 h-3" />
                  {{ t('common.banner') }}
                </div>
                <div
                  class="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 group relative">
                  <NuxtImg :src="getImage(currentItem.banner)"
                    class="w-full aspect-video object-cover transition-transform duration-500 group-hover:scale-105 cursor-zoom-in"
                    :alt="getLocalizedValue(currentItem.title)" width="680" height="380" loading="lazy"
                    @click="openPreview(currentItem.banner)" />
                  <div
                    class="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                    <UIcon name="i-lucide-zoom-in" class="w-8 h-8 text-white drop-shadow-md" />
                  </div>
                </div>
              </div>

              <!-- Gallery Section -->
              <div class="space-y-4">
                <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <UIcon name="i-lucide-library" class="w-3 h-3" />
                  {{ t('common.gallery') }}
                </div>
                <div v-if="currentItem.gallery?.length" class="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div v-for="(img, idx) in currentItem.gallery" :key="idx"
                    class="aspect-square rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 group relative cursor-zoom-in">
                    <NuxtImg :src="getImage(img)"
                      class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      :alt="getLocalizedValue(currentItem.title)" width="200" height="200" loading="lazy"
                      @click="openPreview(img)" />
                    <div
                      class="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                      <UIcon name="i-lucide-plus" class="w-6 h-6 text-white" />
                    </div>
                  </div>
                </div>
                <div v-else
                  class="p-8 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-2xl flex flex-col items-center justify-center text-gray-400 gap-2">
                  <UIcon name="i-lucide-image-off" class="w-8 h-8" />
                  <span class="text-xs italic">{{ t('common.no_data') }}</span>
                </div>
              </div>
            </div>
          </template>

          <template #seo>
            <div v-if="currentItem.seo" class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- SEO Content -->
                <div class="space-y-6">
                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.seo_title') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm font-bold text-primary">
                      {{ getLocalizedValue(currentItem.seo.title) || t('common.no_data') }}
                    </div>
                  </div>

                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.seo_description') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm italic">
                      {{ getLocalizedValue(currentItem.seo.description) || t('common.no_data') }}
                    </div>
                  </div>
                </div>

                <!-- SEO Image & Meta -->
                <div class="space-y-6">
                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.seo_image') }}
                    </div>
                    <div
                      class="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 aspect-1200/630 bg-gray-100 dark:bg-gray-800/40">
                      <template v-if="currentItem.seo.image">
                        <NuxtImg :src="getImage(currentItem.seo.image)"
                          class="w-full h-full object-cover cursor-zoom-in" width="300" height="168"
                          @click="openPreview(currentItem.seo.image)" />
                      </template>
                      <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
                        <UIcon name="i-lucide-image" class="w-12 h-12" />
                      </div>
                    </div>
                  </div>

                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.keywords') }}
                    </div>
                    <div class="flex flex-wrap gap-2 mt-1">
                      <template v-if="localizedKeywords.length">
                        <UButton v-for="key in localizedKeywords" :key="key" variant="soft" color="secondary" size="xs"
                          :to="localeWebsiteUrl(`/search?q=${key}`)" target="_blank">
                          {{ key }}
                        </UButton>
                      </template>
                      <span v-else class="text-xs text-gray-400 italic">{{ t('common.none') }}</span>
                    </div>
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
