<script setup lang="ts">
const props = defineProps<{
  thumbnail?: any
  gallery?: any[]
  seo?: any
  target?: any // Parent form object for quick sync
}>()

const emit = defineEmits(['update:thumbnail', 'update:gallery', 'update:seo'])

const thumbnailVal = useVModel(props, 'thumbnail', emit)
const galleryVal = useVModel(props, 'gallery', emit)
const seoVal = useVModel(props, 'seo', emit)

const { contentLocale } = useContentLocale()
const isGalleryOpen = ref(false)
const isSeoOpen = ref(false)
</script>

<template>
  <div>
    <UCard>
      <template #header>
        <h3 class="font-bold">{{ $t('common.media') }} & {{ $t('common.seo_info') }}</h3>
      </template>
      <div class="space-y-3">
        <div class="relative">
          <LazyMediaGallery v-model="thumbnailVal" size="230px" :multiple="false" accept="image/*"
            :drop-text="$t('common.avatar')" />
          <div class="absolute top-0 right-0">
            <LazySharedQuickSync :source="thumbnailVal" :target="target" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <UButton block color="neutral" variant="subtle" icon="i-lucide-images" size="sm"
            @click="isGalleryOpen = true">
            {{ $t('common.gallery') }}
            <span v-if="galleryVal?.length"
              class="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700">
              {{ galleryVal.length }}
            </span>
          </UButton>
          <UButton block color="neutral" variant="subtle" icon="i-lucide-search" size="sm" @click="isSeoOpen = true">
            {{ $t('common.seo_info') }}
          </UButton>
        </div>
      </div>
    </UCard>

    <!-- Modals -->
    <LazyBaseResponsiveModal v-if="isGalleryOpen" v-model:open="isGalleryOpen" :title="$t('common.gallery')"
      :ui="{ base: 'sm:h-[80vh]', content: 'md:min-w-4xl', body: 'flex flex-col min-h-0 overflow-hidden !p-0' }">
      <template #body>
        <LazyProductsItemsGalleryFormat v-model="galleryVal" :content-locale="contentLocale" />
      </template>
      <template #footer>
        <UButton color="primary" variant="soft" :label="$t('common.update')" @click="isGalleryOpen = false" />
      </template>
    </LazyBaseResponsiveModal>

    <LazyBaseResponsiveModal v-if="isSeoOpen" v-model:open="isSeoOpen" :title="$t('common.seo_info')"
      :ui="{ width: 'max-w-3xl' }">
      <template #body>
        <LazySharedSeoForm v-model="seoVal" />
      </template>
      <template #footer>
        <UButton color="primary" variant="soft" :label="$t('common.update')" @click="isSeoOpen = false" />
      </template>
    </LazyBaseResponsiveModal>
  </div>
</template>
