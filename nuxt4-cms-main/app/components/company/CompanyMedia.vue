<script setup lang="ts">
const props = defineProps<{
  contentLocale: string
}>()

const banner = defineModel<any>('banner')
const gallery = defineModel<any[]>('gallery', { default: () => [] })
const { initLocalizedField, getLocalizedValue } = useContentLocale()

// Gallery Item Editing Modal
const isGalleryModalOpen = ref(false)
const editingItemIndex = ref<number | null>(null)
const editingGalleryItem = computed(() => {
  if (editingItemIndex.value === null) return null
  return gallery.value[editingItemIndex.value]
})

const handleEditGalleryItem = (file: any) => {
  const index = gallery.value.findIndex((item: any) => item.url === file.url)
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
      if (!item.subtitle) item.subtitle = initLocalizedField()
      if (!item.badge) item.badge = initLocalizedField()
      if (item.link === undefined) item.link = ''
    })
  }
}, { deep: true })

const isConfirmClearAllOpen = ref(false)
</script>

<template>
  <div class="space-y-8">
    <LazyMediaGallery v-model="banner" :label="$t('common.banner')" folder="company" size="100%x250" accept="image/*"
      :drop-text="$t('common.banner')" class="w-full rounded-xl shadow-sm overflow-hidden" item-key="url" />

    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <label class="text-sm font-medium">{{ $t('common.gallery') }}</label>
        <UButton v-if="gallery && gallery.length > 0" icon="i-lucide-trash-2" size="xs" variant="ghost" color="error"
          :label="$t('common.clear_all')" @click="isConfirmClearAllOpen = true" />
      </div>
      <LazyMediaGallery v-model="gallery" folder="company" size="139px" :multiple="true" accept="image/*"
        :drop-text="$t('common.gallery')" item-key="url"
        class="overflow-y-auto max-h-[399px] border-gray-200 dark:border-gray-800 rounded-xl" custom-edit
        @edit="handleEditGalleryItem" />
    </div>

    <!-- Slide Content Editor Modal -->
    <LazyBaseResponsiveModal v-model:open="isGalleryModalOpen"
      :title="$t('company.gallery_details', 'Slide Content Editor')" size="sm">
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
                {{ getLocalizedValue(editingGalleryItem.title) || editingGalleryItem.url?.split('/').pop() }}
              </p>
            </div>
          </div>
          <USeparator />
          <div class="grid grid-cols-1 gap-4">
            <UFormField :label="$t('company.badge')"
              :hint="(editingGalleryItem.badge[contentLocale]?.length || 0) + '/50' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.badge[contentLocale]" :placeholder="$t('company.badge')" v-format-text
                class="w-full" :maxlength="50" aria-describedby="character-count"
                :ui="{ trailing: 'pointer-events-none' }" />
            </UFormField>
            <UFormField :label="$t('company.gallery_title')"
              :hint="(editingGalleryItem.title[contentLocale]?.length || 0) + '/100' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.title[contentLocale]" :placeholder="$t('company.gallery_title')"
                v-format-text class="w-full" :maxlength="100" aria-describedby="character-count"
                :ui="{ trailing: 'pointer-events-none' }" />
            </UFormField>
            <UFormField :label="$t('company.gallery_subtitle')"
              :hint="(editingGalleryItem.subtitle[contentLocale]?.length || 0) + '/500' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }" class="relative">
              <UTextarea v-model="editingGalleryItem.subtitle[contentLocale]" :rows="3" v-format-text class="w-full"
                :maxlength="500" aria-describedby="character-count" :placeholder="$t('company.gallery_subtitle')" />
            </UFormField>
            <UFormField :label="$t('company.gallery_link')" :hint="`${editingGalleryItem.link?.length || 0}/255`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.link" placeholder="/path/to/page" icon="i-lucide-link" class="w-full"
                :maxlength="255" aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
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

    <!-- Confirm Clear All Modal -->
    <LazyBaseConfirmModal v-model="isConfirmClearAllOpen" :title="$t('common.clear_all')"
      :description="$t('common.confirm_delete')" color="error" icon="i-lucide-trash-2"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.title')"
      @confirm="gallery = []; isConfirmClearAllOpen = false" />
  </div>
</template>
