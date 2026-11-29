<script setup lang="ts">
/**
 * @file GalleryFormat.vue
 * @description Specialized form for product gallery with item editing and sorting.
 */

const props = defineProps<{
  contentLocale: string
}>()

const gallery = defineModel<any[]>({ default: () => [] })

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
      if (!item.excerpt) item.excerpt = initLocalizedField()
      if (!item.badge) item.badge = initLocalizedField()
      if (item.link === undefined) item.link = ''
      if (item.sort === undefined) item.sort = 0
    })
  }
}, { deep: true, immediate: true })

// Add images from Library
const isPickerOpen = ref(false)
const pickerValue = ref<any[]>([])

const handlePickerDone = () => {
  if (!pickerValue.value || pickerValue.value.length === 0) {
    isPickerOpen.value = false
    return
  }
  const files = Array.isArray(pickerValue.value) ? pickerValue.value : [pickerValue.value]
  const newItems = files.map((f, i) => ({
    url: f.url || f.secure_url || f,
    display_name: f.display_name || f.filename || 'Image',
    title: initLocalizedField(),
    excerpt: initLocalizedField(),
    badge: initLocalizedField(),
    link: '',
    sort: gallery.value.length + i
  }))
  gallery.value = [...gallery.value, ...newItems]
  pickerValue.value = []
  isPickerOpen.value = false
}

// Clear All Confirmation
const isConfirmClearAllOpen = ref(false)
</script>

<template>
  <div class="flex flex-col flex-1 min-h-0 w-full overflow-hidden p-4">
    <div class="flex-1 min-h-0 flex flex-col gap-4">
      <div class="flex items-center justify-between shrink-0">
        <label class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
          <UIcon name="i-lucide-images" class="size-3.5 text-primary" />
          {{ $t('common.gallery') }}
        </label>
        <div class="flex items-center gap-2">
          <UButton v-if="gallery && gallery.length > 0" icon="i-lucide-trash-2" size="xs" variant="ghost" color="error"
            :label="$t('common.clear_all')" @click="isConfirmClearAllOpen = true" />
          <!-- <UButton icon="i-lucide-plus" size="xs" variant="soft" color="primary" :label="$t('common.add_new')"
            @click="isPickerOpen = true" /> -->
        </div>
      </div>

      <div class="flex-1 min-h-0 relative p-1 overflow-hidden flex flex-col">
        <div class="flex-1 min-h-0 relative overflow-y-auto custom-scrollbar pr-1">
          <LazyMediaGallery v-model="gallery" size="139px" :multiple="true" accept="image/*"
            :drop-text="$t('common.gallery')" custom-edit item-key="url" @edit="handleEditGalleryItem" />
        </div>
      </div>
    </div>
    <!-- Picker Modal -->
    <LazyBaseResponsiveModal v-model:open="isPickerOpen" :title="$t('common.gallery')" size="lg">
      <template #body>
        <div class="min-h-0">
          <LazyMediaGallery v-model="pickerValue" :multiple="true" size="139px" accept="image/*"
            :drop-text="$t('common.gallery')" class="h-auto" item-key="url" />
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isPickerOpen = false" />
        <UButton color="primary" variant="soft" :label="$t('common.done')" @click="handlePickerDone" />
      </template>
    </LazyBaseResponsiveModal>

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
              :hint="(editingGalleryItem.badge[contentLocale]?.length || 0) + '/50' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.badge[contentLocale]" :placeholder="$t('common.badge')" v-format-text
                class="w-full" :maxlength="50" />
            </UFormField>

            <UFormField :label="$t('common.title')"
              :hint="(editingGalleryItem.title[contentLocale]?.length || 0) + '/255' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.title[contentLocale]" :placeholder="$t('common.title')" v-format-text
                class="w-full" :maxlength="255" />
            </UFormField>

            <UFormField :label="$t('common.excerpt')"
              :hint="(editingGalleryItem.excerpt[contentLocale]?.length || 0) + '/500' + ' | ' + contentLocale"
              :ui="{ hint: 'text-[9px]' }" class="relative">
              <UTextarea v-model="editingGalleryItem.excerpt[contentLocale]" :rows="3" v-format-text class="w-full"
                :maxlength="500" :placeholder="$t('common.excerpt')" />
            </UFormField>

            <UFormField :label="$t('common.link')" :hint="`${editingGalleryItem.link?.length || 0}/255`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="editingGalleryItem.link" placeholder="https://..." icon="i-lucide-link" class="w-full"
                :maxlength="255" />
            </UFormField>

            <UFormField :label="$t('common.sort')" :ui="{ hint: 'text-[9px]' }">
              <UInputNumber v-model="editingGalleryItem.sort" class="w-full" />
            </UFormField>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.close')" @click="isGalleryModalOpen = false" />
        <UButton color="primary" variant="soft" :label="$t('common.done')" @click="isGalleryModalOpen = false" />
      </template>
    </LazyBaseResponsiveModal>

    <!-- Confirm Clear All Modal -->
    <LazyBaseConfirmModal v-model="isConfirmClearAllOpen" :title="$t('common.clear_all')"
      :description="$t('common.confirm_delete')" color="error" icon="i-lucide-trash-2"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.title')"
      @confirm="gallery = []; isConfirmClearAllOpen = false" />
  </div>
</template>
