<script setup lang="ts">
import { createSocialLinkSchema } from '~~/shared/schemas/common'
import Sortable from 'sortablejs'

const props = defineProps<{
  modelValue?: Common.ISocialLink[],
  scrollClass?: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: Common.ISocialLink[]): void
}>()

// State
const socialLinks = computed({
  get: () => [...(props.modelValue || [])].sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  set: (value) => emit('update:modelValue', value)
})

const { getOptionsList } = useSystemData()
const { contentLocale } = useContentLocale()
const toast = useToast()

const isModalOpen = ref(false)
const isConfirmOpen = ref(false)
const indexToRemove = ref<number | null>(null)
const editingIndex = ref(-1)
const initialLinkState: Common.ISocialLink = { platform: '', url: '', icon: '', color: '', sort: 0, showInFloat: false }
const currentLink = reactive<Common.ISocialLink>({ ...initialLinkState })

const dragEl = ref<HTMLElement | null>(null)
const sortableInstance = ref<Sortable | null>(null)

const initSortable = () => {
  if (sortableInstance.value || !dragEl.value) return

  sortableInstance.value = new Sortable(dragEl.value, {
    handle: '.drag-handle',
    animation: 200,
    ghostClass: 'opacity-50',
    forceFallback: true,
    onUpdate: (evt) => {
      const { oldIndex, newIndex } = evt
      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return

      const updated = [...socialLinks.value]
      const [movedItem] = updated.splice(oldIndex, 1)
      updated.splice(newIndex, 0, movedItem)

      // Update sort order
      updated.forEach((link, i) => {
        link.sort = i
      })

      emit('update:modelValue', updated)
    }
  })
}

const destroySortable = () => {
  sortableInstance.value?.destroy()
  sortableInstance.value = null
}

watch(() => socialLinks.value.length, (newLen) => {
  if (newLen > 0) {
    setTimeout(initSortable, 100)
  } else {
    destroySortable()
  }
}, { immediate: true })

onUnmounted(destroySortable)

// Fetch Social Platforms
const rawPlatforms = ref<any[]>([])
const localPlatforms = ref<any[]>([
  { title: { en: 'Facebook', vi: 'Facebook' }, code: 'facebook', meta: { icon: 'i-simple-icons-facebook', color: '#1877F2' } },
  { title: { en: 'YouTube', vi: 'YouTube' }, code: 'youtube', meta: { icon: 'i-simple-icons-youtube', color: '#FF0000' } },
  { title: { en: 'Instagram', vi: 'Instagram' }, code: 'instagram', meta: { icon: 'i-simple-icons-instagram', color: '#E4405F' } },
  { title: { en: 'TikTok', vi: 'TikTok' }, code: 'tiktok', meta: { icon: 'i-simple-icons-tiktok', color: '#000000' } },
  { title: { en: 'X (Twitter)', vi: 'X (Twitter)' }, code: 'twitter', meta: { icon: 'i-simple-icons-x', color: '#000000' } },
  { title: { en: 'LinkedIn', vi: 'LinkedIn' }, code: 'linkedin', meta: { icon: 'i-simple-icons-linkedin', color: '#0A66C2' } },
  { title: { en: 'Zalo', vi: 'Zalo' }, code: 'zalo', meta: { icon: 'i-simple-icons-zalo', color: '#0068FF' } }
])
const fetchPlatforms = async () => {
  try {
    const data = await getOptionsList('social')
    if (data && data.length > 0) {
      rawPlatforms.value = data
    } else {
      // Fallback defaults
      rawPlatforms.value = localPlatforms.value
    }
  } catch (e) {
    // Fallback on error too
    rawPlatforms.value = localPlatforms.value
  }
}
fetchPlatforms()

const socialPlatforms = computed(() => {
  return rawPlatforms.value.map(i => {
    // Determine name: try contentLocale, then 'en', then first available key, then code
    const titleObj = i.title || {}
    const title = titleObj[contentLocale.value] || titleObj['en'] || Object.values(titleObj)[0] || i.code
    return {
      title: title,
      code: i.code,
      meta: i.meta
    }
  })
})

// Backfill colors/icons for existing data if missing
watch(() => [socialLinks.value, socialPlatforms.value], () => {
  if (socialLinks.value.length > 0 && socialPlatforms.value.length > 0) {
    const updated = [...socialLinks.value]
    let hasChanges = false
    updated.forEach(link => {
      // Check if we need to fill metadata
      if (link.platform && (!link.icon || !link.color)) {
        const match = socialPlatforms.value.find(p => p.title.toLowerCase() === link.platform.toLowerCase())
        if (match?.meta) {
          if (!link.icon && match.meta.icon) {
            link.icon = match.meta.icon
            hasChanges = true
          }
          if (!link.color && match.meta.color) {
            link.color = match.meta.color
            hasChanges = true
          }
        }
      }
    })
    if (hasChanges) {
      emit('update:modelValue', updated)
    }
  }
}, { deep: true, immediate: true })

const onAdd = () => {
  editingIndex.value = -1
  Object.assign(currentLink, initialLinkState)
  isModalOpen.value = true
}

const onEdit = (index: number) => {
  editingIndex.value = index
  Object.assign(currentLink, JSON.parse(JSON.stringify(socialLinks.value[index])))
  isModalOpen.value = true
}

const onSave = () => {
  const updated = [...socialLinks.value]
  if (editingIndex.value > -1) {
    updated[editingIndex.value] = { ...currentLink }
  } else {
    // Set sort for new item
    currentLink.sort = updated.length
    updated.push({ ...currentLink })
  }
  emit('update:modelValue', updated)
  isModalOpen.value = false
}

const onShowRemoveModal = (index: number) => {
  indexToRemove.value = index
  isConfirmOpen.value = true
}
const removeSocialLink = () => {
  if (indexToRemove.value === null) return
  const index = indexToRemove.value
  const updated = [...socialLinks.value]
  updated.splice(index, 1)
  emit('update:modelValue', updated)
  isConfirmOpen.value = false
  indexToRemove.value = null
}

// Update currentLink on platform selection
const onPlatformChange = (selected: any) => {
  const platformName = typeof selected === 'string' ? selected : selected.title
  currentLink.platform = platformName
  const match = socialPlatforms.value.find(p => p.title.toLowerCase() === platformName.toLowerCase())
  if (match && match.meta) {
    currentLink.icon = match.meta.icon
    currentLink.color = match.meta.color
  }
}

// Helpers
const copyToClipboard = (text: string) => {
  if (!text) return
  navigator.clipboard.writeText(text)
  toast.add({ title: $t('common.success'), description: $t('common.copied') || 'Copied', color: 'success' })
}

const onShare = async (link: Common.ISocialLink) => {
  const text = `${link.platform}: ${link.url}`
  if (navigator.share) {
    try {
      await navigator.share({
        title: link.platform,
        text: text,
        url: link.url
      })
    } catch (err) {
      // ignore
    }
  } else {
    copyToClipboard(text)
  }
}
</script>

<template>
  <UCard class="space-y-2" :ui="{ body: 'p-3 sm:p-3' }">
    <template #header>
      <div class="flex justify-between items-center">
        <h3 class="text-lg font-semibold">{{ $t('common.social_links') }}</h3>
        <UButton icon="i-lucide-plus" variant="soft" @click="onAdd">
          {{ $t('common.add_new') }}
        </UButton>
      </div>
    </template>

    <UEmpty v-if="socialLinks.length === 0" icon="i-lucide-share-2" :title="$t('common.no_data')"
      :description="$t('common.no_social_links')" :ui="{ root: 'ring-0 p-2 sm:p-3 lg:p-3' }" :actions="[
        {
          icon: 'i-lucide-refresh-cw',
          label: $t('common.refresh'),
          color: 'neutral',
          variant: 'soft'
        }
      ]" />

    <UScrollArea :class="scrollClass || 'max-h-80 w-full pr-2'" v-if="socialLinks.length > 0">
      <div ref="dragEl" class="space-y-3 p-1">
        <UCard v-for="(link, index) in socialLinks" :key="`${link.platform}-${link.url}`"
          :ui="{ body: 'sm:p-2.5 p-2 flex gap-2 md:gap-4 items-center overflow-hidden' }">
          <UButton icon="i-lucide-grip-vertical" variant="ghost" color="neutral" size="sm"
            class="drag-handle cursor-move -ml-2 sm:-ml-1 shrink-0" />
          <div class="flex items-center gap-2 flex-1 min-w-0">
            <!-- Icon -->
            <UIcon :name="link.icon || 'i-lucide-globe'" class="w-8 h-8 shrink-0" :style="{ color: link.color }" />

            <div class="space-y-0.5 flex-1 min-w-0">
              <div class="font-medium text-sm flex items-center gap-1.5 min-w-0">
                <span class="truncate">{{ link.platform }}</span>
                <UBadge v-if="link.showInFloat" variant="subtle" size="xs" color="primary" class="font-normal shrink-0">
                  {{ $t('company.show_in_float') }}
                </UBadge>
              </div>
              <div class="text-xs text-gray-500 flex items-center gap-1 group">
                <span class="truncate">{{ link.url }}</span>
                <!-- <UTooltip :text="$t('common.copy_url')">
                  <UButton icon="i-lucide-copy" size="xs" variant="ghost"
                    class="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-0.5"
                    @click="copyToClipboard(link.url)" />
                </UTooltip> -->
              </div>
            </div>
          </div>

          <UDropdownMenu :items="[[
            { label: $t('common.copy_url'), icon: 'i-lucide-copy', onSelect: () => copyToClipboard(link.url) },
            { label: $t('common.share'), icon: 'i-lucide-share-2', onSelect: () => onShare(link) },
            { label: $t('common.edit'), icon: 'i-lucide-edit-2', onSelect: () => onEdit(index) },
            { label: $t('common.remove'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => onShowRemoveModal(index) }
          ]]" :ui="{ content: 'w-40' }">
            <UButton color="neutral" variant="ghost" icon="i-lucide-more-vertical" size="sm" />
          </UDropdownMenu>
        </UCard>
      </div>
    </UScrollArea>
  </UCard>

  <!-- Edit/Create Modal -->
  <LazyBaseResponsiveModal v-if="isModalOpen" v-model:open="isModalOpen" :close="false"
    :title="editingIndex > -1 ? $t('common.edit') : $t('common.add_new')">
    <template #body>
      <UForm :schema="createSocialLinkSchema(useI18n().t)" :state="currentLink" @submit="onSave" id="social-link-form">
        <div class="space-y-4 p-4">
          <UFormField :label="$t('company.social_platform')" name="platform" required>
            <USelectMenu v-model="currentLink.platform" :items="socialPlatforms" value-key="title" label-key="title"
              class="w-full" searchable creatable @update:model-value="onPlatformChange">
              <template #leading>
                <UIcon v-if="currentLink.icon" :name="currentLink.icon" class="w-5 h-5"
                  :style="{ color: currentLink.color }" />
                <UIcon v-else name="i-lucide-globe" class="w-5 h-5 text-gray-400" />
              </template>
              <template #item-leading="{ item }">
                <UIcon v-if="item.meta?.icon" :name="item.meta.icon" class="w-5 h-5"
                  :style="{ color: item.meta?.color }" />
              </template>
            </USelectMenu>
          </UFormField>

          <UFormField :label="$t('company.social_url')" name="url" required
            :hint="`${currentLink.url?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="currentLink.url" placeholder="https://..." class="w-full" :maxlength="255"
              aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
          </UFormField>

          <UFormField :label="$t('company.show_in_float')" name="showInFloat">
            <UCheckbox v-model="currentLink.showInFloat"
              :label="$t('company.show_in_float_desc', 'Show in floating contact button on website')" />
          </UFormField>
        </div>
      </UForm>
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" @click="isModalOpen = false">{{ $t('common.cancel') }}</UButton>
      <UButton color="primary" variant="soft" type="submit" form="social-link-form">
        {{ editingIndex > -1 ? $t('common.update') : $t('common.create') }}
      </UButton>
    </template>
  </LazyBaseResponsiveModal>
  <LazyBaseConfirmModal v-model="isConfirmOpen" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc')" color="error" icon="i-lucide-trash-2" :confirm-label="$t('confirm.accept')"
    :cancel-label="$t('common.cancel')" @confirm="removeSocialLink" />
</template>
