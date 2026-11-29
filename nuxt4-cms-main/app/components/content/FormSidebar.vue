<script setup lang="ts">
const props = defineProps<{
  modelValue: any
}>()
const emit = defineEmits(['update:modelValue'])
const { contentLocale } = useContentLocale()
const { postFormatOptions } = useAdminPost()
const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const { t } = useI18n()
const { getLocalizedValue } = useContentLocale()
const { localeWebsiteUrl } = useWebsite()

const urlPreview = computed(() => {
  const path = getLocalizedValue(form.value.fullPath) || getLocalizedValue(form.value.slug)
  return path ? localeWebsiteUrl(path) : ''
})

const displayFlagOptions = ref<Models.SystemData[]>([])
onMounted(async () => {
  displayFlagOptions.value = await useSystemData().fetchOptions('content_display_flag')
})

const displayItems = computed(() => {
  return displayFlagOptions.value.map(opt => ({
    id: opt.code,
    label: getLocalizedValue(opt.title)
  }))
})
</script>

<template>
  <div class="space-y-6">
    <UCard :ui="{ header: 'flex flex-1 items-center justify-between', footer: 'justify-end' }">
      <template #header>
        <h3 class="font-bold">{{ $t('common.publishing') }}</h3>
      </template>
      <div class="space-y-4">
        <LazySharedLanguageSelector />

        <UFormField v-if="form.type === 'post'" :label="$t('common.format')">
          <USelect v-model="form.format" :items="postFormatOptions" class="w-full" />
        </UFormField>

        <UFormField v-if="urlPreview" :label="$t('common.preview_url') || 'Link Preview'">
          <div
            class="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
            <div class="text-[10px] font-mono truncate flex-1 text-gray-500 italic">
              {{ urlPreview }}
            </div>
            <UButton :to="urlPreview" target="_blank" variant="ghost" color="neutral" size="xs"
              icon="i-lucide-external-link" square />
          </div>
          <template #help v-if="!form._id">
            <span class="text-[10px] italic">{{ t('content.url_generated_on_save') || 'Finalized after save.' }}</span>
          </template>
        </UFormField>

        <UFormField :label="$t('common.status')">
          <USelect v-model="form.status" :items="[
            { label: $t('common.draft'), value: 'draft' },
            { label: $t('common.published'), value: 'published' },
            { label: $t('common.scheduled'), value: 'scheduled' },
            { label: $t('common.archived'), value: 'archived' }
          ]" class="w-full" />
        </UFormField>

        <UFormField v-if="form.status === 'scheduled'" :label="$t('content.schedule_date')">
          <LazyInputsInputDate v-model="form.scheduledAt" />
        </UFormField>

        <UFormField :label="$t('common.expired_at') || 'Expired Date'">
          <LazyInputsInputDate v-model="form.expiredAt" />
        </UFormField>

        <!-- Extra sidebar items from parent -->
        <slot name="sidebar-extras" />

        <UFormField :label="$t('common.attributes')" name="attributes">
          <LazyAttributesInput v-model="form.attributes" type="content" use-slideover scrollable />
        </UFormField>
      </div>
    </UCard>

    <!-- Thumbnail -->
    <UCard>
      <template #header>
        <div class="flex items-center justify-between w-full">
          <h3 class="font-bold">{{ $t('common.thumbnail') }}</h3>
          <div class="flex items-center">
            <LazySharedQuickSync :source="form.thumbnail" :target="form" />
          </div>
        </div>
      </template>
      <LazyMediaGallery v-model="form.thumbnail" size="230px" :multiple="false" accept="image/*"
        :drop-text="$t('common.thumbnail')" />
    </UCard>

    <!-- Display Settings -->
    <LazyContentDisplaySettings v-if="form.display" v-model="form.display" :items="displayItems" :type="form.type" />

    <slot name="sidebar-cards" :locale="contentLocale" />
  </div>
</template>
