<script setup lang="ts">
/**
 * @file VideoFormat.vue
 * @description Specialized form for video media format supports multiple items.
 */

const props = withDefaults(defineProps<{
  modelValue?: any[],
  isShowDirectPreview?: boolean
}>(), {
  modelValue: () => [],
  isShowDirectPreview: false
})

const emit = defineEmits(['update:modelValue'])
const { mediaTypeOptions } = useAdminPost()

const videoTypes = computed(() => mediaTypeOptions.value.filter(o => ['video', 'iframe', 'embed'].includes(o.value)))

const media = computed({
  get: () => props.modelValue || [],
  set: (val) => emit('update:modelValue', val)
})

const displayMedia = computed(() => {
  return media.value
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => ['video', 'iframe', 'embed'].includes(item.type))
})

// No automatic initialization on mount to avoid validation errors for empty items

const addMedia = () => {
  media.value = [...media.value, { type: 'video', url: '' }]
}

const isConfirmOpen = ref(false)
const indexToRemove = ref<number | null>(null)

const triggerRemove = (index: number) => {
  indexToRemove.value = index
  isConfirmOpen.value = true
}

const removeMedia = () => {
  if (indexToRemove.value === null) return

  const index = indexToRemove.value
  const newList = [...media.value]
  newList.splice(index, 1)
  media.value = newList

  isConfirmOpen.value = false
  indexToRemove.value = null
}

const activePreviewIndex = ref<number | null>(null)
const isPopupOpen = ref(false)
const isFullscreen = ref(false)

const openPopup = (index: number) => {
  activePreviewIndex.value = index
  isPopupOpen.value = true
}

const activePreviewItem = computed(() => {
  if (activePreviewIndex.value === null) return null
  return media.value[activePreviewIndex.value]
})
</script>

<template>
  <div class="space-y-4">
    <div v-for="(mediaItem, index) in media" :key="index"
      class="border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-900/50 p-4 space-y-4 relative group">
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            {{ $t('common.video') }} #{{ index + 1 }}
          </label>
          <div class="flex items-center gap-2">
            <UTooltip :text="$t('common.preview')">
              <UButton v-if="!isShowDirectPreview && mediaItem.url" variant="ghost" color="neutral"
                icon="i-lucide-fullscreen" :label="$t('common.preview')" size="xs" @click="openPopup(index)" />
            </UTooltip>
            <UTooltip :text="$t('common.download')">
              <UButton v-if="mediaItem.url && mediaItem.type === 'video'" variant="ghost" color="success"
                icon="i-lucide-download" size="xs" :label="$t('common.download')"
                @click="downloadFile(mediaItem.url, mediaItem.title)" />
            </UTooltip>
            <!-- Remove Button -->
            <UTooltip :text="$t('common.remove')">
              <UButton v-if="media.length !== 1" color="error" variant="ghost" icon="i-lucide-trash-2" size="xs"
                class="group-hover:opacity-100 transition-opacity bg-white dark:bg-gray-900 shadow-sm border border-gray-100 dark:border-gray-800 rounded-full"
                @click="triggerRemove(index)" />
            </UTooltip>
          </div>
        </div>

        <div class="grid gap-4 grid-cols-1">
          <UFormField :label="$t('content.media_type')" class="block md:hidden">
            <USelect v-model="mediaItem.type" :items="videoTypes" value-key="value" label-key="label" class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.title')">
            <UFieldGroup class="w-full">
              <USelect v-model="mediaItem.type" :items="videoTypes" value-key="value" label-key="label"
                class="w-60 hidden md:flex" />
              <UInput v-model="mediaItem.title" :placeholder="$t('content.media_title_placeholder') || 'Media Title'"
                class="w-full" />
            </UFieldGroup>
          </UFormField>
          <UFormField :label="$t('common.excerpt')" class="md:col-span-2">
            <UTextarea v-model="mediaItem.excerpt" :rows="2"
              :placeholder="$t('content.media_excerpt_placeholder') || 'Media Excerpt'" class="w-full" />
          </UFormField>
          <UFormField v-if="mediaItem.type !== 'embed'" :label="$t('content.media_url')" class="md:col-span-2">
            <UInput v-model="mediaItem.url" :placeholder="$t('content.media_url_placeholder')" class="w-full" />
          </UFormField>

          <UFormField v-if="mediaItem.type === 'embed'" :label="$t('content.embed_code')">
            <UTextarea v-model="mediaItem.url" :rows="3" :placeholder="$t('content.embed_placeholder')"
              class="w-full font-mono text-xs" />
          </UFormField>

          <!-- Direct Preview Area -->
          <div v-if="isShowDirectPreview && mediaItem.url" class="space-y-2">
            <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
              {{ $t('common.direct_preview') }}
            </div>
            <div
              class="aspect-video rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-black shadow-inner">
              <ContentMediaPlayer :type="mediaItem.type" :url="mediaItem.url" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Add Button -->
    <UTooltip :text="$t('common.add')">
      <UButton variant="soft" color="primary" icon="i-lucide-plus" block @click="addMedia">
        {{ $t('common.add') || 'Add More' }}
      </UButton>
    </UTooltip>

    <!-- Popup View Modal -->
    <LazyBaseResponsiveModal v-if="isPopupOpen" v-model:open="isPopupOpen" :title="$t('common.preview')"
      :fullscreen="isFullscreen" :ui="{ body: 'sm:p-0 p-0 overflow-hidden bg-black' }">
      <template #body>
        <div v-if="activePreviewItem" class="w-full h-full max-h-[500px]">
          <ContentMediaPlayer :type="activePreviewItem.type" :url="activePreviewItem.url" />
        </div>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Confirm Modal -->
    <LazyBaseConfirmModal v-model="isConfirmOpen" color="error" icon="i-lucide-trash-2"
      :title="$t('confirm.delete_title')" :description="$t('confirm.delete_desc')" :confirm-label="$t('confirm.accept')"
      :cancel-label="$t('common.cancel')" @confirm="removeMedia" />
  </div>
</template>
