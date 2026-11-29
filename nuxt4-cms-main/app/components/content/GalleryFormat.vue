<script setup lang="ts">
/**
 * @file GalleryFormat.vue
 * @description Specialized form for gallery content format with item editing.
 */

const props = defineProps<{
  contentLocale: string
  showRemove?: boolean
  isDynamic?: boolean
}>()

const gallery = defineModel<any[]>({ default: () => [] })
const emit = defineEmits(['remove'])

const { initLocalizedField, getLocalizedValue } = useContentLocale()

// Gallery Item Editing Modal
const isGalleryModalOpen = ref(false)
const editingItemIndex = ref<number | null>(null)
const editingGalleryItem = computed(() => {
  if (editingItemIndex.value === null) return null
  return gallery.value[editingItemIndex.value]
})

const handleEditGalleryItem = (file: any) => {
  const index = gallery.value.findIndex((item: any) => (file.url && item.url === file.url))
  if (index !== -1) {
    editingItemIndex.value = index
    isGalleryModalOpen.value = true
  }
}

// Ensure new gallery items have localized fields
watch(() => gallery.value, (newVal) => {
  if (Array.isArray(newVal)) {
    newVal.forEach((item: any) => {
      if (!item.title) item.title = initLocalizedField()
      if (!item.excerpt) item.excerpt = initLocalizedField()
      if (!item.badge) item.badge = initLocalizedField()
      if (item.link === undefined) item.link = ''
      if (item.sort === undefined) item.sort = 0
    })
  }
}, { deep: true, immediate: true })
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <label v-if="isDynamic"
        class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
        <UIcon name="i-lucide-images" class="size-3.5 text-primary" />
        {{ $t('common.gallery') }}
      </label>
      <div v-else />

      <div class="flex items-center gap-2">
        <UTooltip v-if="showRemove" :text="$t('common.remove')">
          <UButton icon="i-lucide-x" color="error" variant="ghost" size="xs" @click="$emit('remove')" />
        </UTooltip>
      </div>
    </div>

    <LazyMediaGallery v-model="gallery" size="130px" :multiple="true" accept="image/*" class="overflow-y-auto max-h-86"
      :drop-text="$t('common.gallery')" custom-edit item-key="url" @edit="handleEditGalleryItem" />

    <!-- Gallery Item Editor Modal -->
    <LazyBaseResponsiveModal v-model:open="isGalleryModalOpen" :title="$t('content.edit_gallery_item')" size="sm">
      <template #body>
        <div v-if="editingGalleryItem" class="space-y-6 p-1">
          <div
            class="flex items-center min-w-0 truncate gap-4 bg-gray-50 dark:bg-gray-800/50 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
            <NuxtImg :src="getImage(editingGalleryItem)" class="size-20 object-cover rounded shadow-sm"
              :alt="getLocalizedValue(editingGalleryItem.title)" :width="80" :height="80" />
            <div class="space-y-1 truncate">
              <p class="text-xs text-muted">
                {{ $t('common.name') }}:
              </p>
              <p class="text-sm font-medium truncate">
                {{ getLocalizedValue(editingGalleryItem.title) || editingGalleryItem.display_name ||
                  editingGalleryItem.url?.split('/').pop() }}
              </p>
            </div>
          </div>
          <USeparator />
          <div class="grid grid-cols-1 gap-4">
            <UFormField :label="$t('common.badge')"
              :hint="`${editingGalleryItem.badge[contentLocale]?.length || 0}/50 | ${contentLocale}`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.badge[contentLocale]" :placeholder="$t('common.badge')" v-format-text
                class="w-full" :maxlength="50" />
            </UFormField>

            <UFormField :label="$t('common.title')"
              :hint="`${editingGalleryItem.title[contentLocale]?.length || 0}/255 | ${contentLocale}`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.title[contentLocale]" :placeholder="$t('common.title')" v-format-text
                class="w-full" :maxlength="255" />
            </UFormField>

            <UFormField :label="$t('common.excerpt')"
              :hint="`${editingGalleryItem.excerpt[contentLocale]?.length || 0}/500 | ${contentLocale}`"
              :ui="{ hint: 'text-[9px]' }" class="relative">
              <UTextarea v-model="editingGalleryItem.excerpt[contentLocale]" :rows="3" v-format-text class="w-full"
                :maxlength="500" :placeholder="$t('common.excerpt')" />
            </UFormField>
            <UFormField :label="$t('common.link')" :hint="`${editingGalleryItem.link?.length || 0}/255`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.link" placeholder="https://..." icon="i-lucide-link" class="w-full"
                :maxlength="255" />
            </UFormField>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="isGalleryModalOpen = false">
          {{ $t('common.close') }}
        </UButton>
        <UButton color="primary" variant="soft" @click="isGalleryModalOpen = false">
          {{ $t('common.done') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>
  </div>
</template>
