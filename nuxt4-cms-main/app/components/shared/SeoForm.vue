<script setup lang="ts">
const props = defineProps<{
  modelValue: {
    title?: any
    description?: any
    keywords?: any
    image?: string | null
    ogType?: string
    robots?: string
    [key: string]: any
  },
  displayLabel?: string,
  class?: string
}>()
const emit = defineEmits(['update:modelValue'])

const { contentLocale } = useContentLocale()
const { keywordOptions, fetchKeywords, addLocalKeyword } = useAdminKeyword()

const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const getValue = (field: string) => {
  const val = form.value[field]
  // contentLocale is always set in the store logic we added
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val[contentLocale.value] ?? undefined
  }
  return undefined
}

const updateValue = (field: string, value: any) => {
  // Ensure we are working with a copy of the localized object to trigger reactivity
  const currentFieldObj = (typeof form.value[field] === 'object' && form.value[field] !== null)
    ? { ...form.value[field] }
    : {}

  currentFieldObj[contentLocale.value] = value
  form.value[field] = currentFieldObj
}

// Adapter for MediaGallery which expects a file object, while we store a URL string
const imageFile = computed({
  get: () => {
    if (!form.value.image) return null
    return {
      public_id: props.displayLabel || 'SEO Image', // Use URL as ID if we don't have a real one
      url: form.value.image,
      secure_url: form.value.image,
      resource_type: 'image',
      format: 'url',
      created_at: new Date().toISOString()
    } as any
  },
  set: (file: any) => {
    // Update form with the URL from the file object, or undefined if removed
    form.value.image = file?.url
  }
})
</script>

<template>
  <!-- <UCard :ui="{ header: 'font-bold' }">
    <template #header>
      {{ $t('common.seo_info') }}
      <span v-if="contentLocale" class="text-xs font-normal text-gray-500 uppercase ml-1">
        ({{ contentLocale }})
      </span>
    </template> -->
  <div class="flex-1 flex-col items-center justify-between" :class="class">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-6">
      <!-- Left Column: SEO Text Info -->
      <div class="flex-1 space-y-3">
        <UFormField :label="$t('common.seo_title')" name="title"
          :hint="`${getValue('title')?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UInput :model-value="getValue('title')" @update:model-value="updateValue('title', $event)" class="w-full"
            :maxlength="100" :placeholder="$t('common.seo_title')" v-format-text:first />
        </UFormField>

        <UFormField :label="$t('common.seo_description')" name="description"
          :hint="`${getValue('description')?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UTextarea :model-value="getValue('description')" @update:model-value="updateValue('description', $event)"
            :rows="3" class="w-full" :maxlength="255" :placeholder="$t('common.seo_description')" v-format-text:first />
        </UFormField>

        <UFormField :label="$t('common.keywords')" :name="contentLocale ? `keywords.${contentLocale}` : 'keywords'"
          :hint="contentLocale" :ui="{ hint: 'text-[9px]' }">
          <LazyKeywordsInput :model-value="getValue('keywords')" type="keyword" scope="content"
            @update:model-value="updateValue('keywords', $event)" class="w-full" :placeholder="$t('common.keywords')"
            @create="(k: any) => addLocalKeyword(k, 'keyword', 'content')" value-key="title" />
        </UFormField>
        <div class="grid grid-cols-2 gap-3 md:hidden">
          <UFormField :label="$t('common.og_type', 'OG Type')" name="ogType">
            <USelect v-model="form.ogType" :items="[
              { label: 'Website', value: 'website' },
              { label: 'Article', value: 'article' },
              { label: 'Product', value: 'product' },
              { label: 'Business', value: 'business' }
            ]" class="w-full" />
          </UFormField>

          <UFormField :label="$t('common.robots', 'Robots')" name="robots">
            <USelect v-model="form.robots" :items="[
              { label: 'Index, Follow', value: 'index, follow' },
              { label: 'No Index, Follow', value: 'noindex, follow' },
              { label: 'Index, No Follow', value: 'index, nofollow' },
              { label: 'No Index, No Follow', value: 'noindex, nofollow' }
            ]" class="w-full" />
          </UFormField>
        </div>
      </div>

      <!-- Right Column: OG Image -->
      <div class="flex-none">
        <!-- <UFormField :label="$t('common.og_image')" name="image" class="h-full"> -->
        <LazyMediaGallery v-model="imageFile" :multiple="false" folder="seo" size="239px" accept="image/*"
          drop-text="Og image" />
        <!-- </UFormField> -->
      </div>
    </div>
    <div class="grid-cols-2 gap-3 hidden md:grid">
      <UFormField :label="$t('common.og_type', 'OG Type')" name="ogType">
        <USelect v-model="form.ogType" :items="[
          { label: 'Website', value: 'website' },
          { label: 'Article', value: 'article' },
          { label: 'Product', value: 'product' },
          { label: 'Business', value: 'business' }
        ]" class="w-full" />
      </UFormField>

      <UFormField :label="$t('common.robots', 'Robots')" name="robots">
        <USelect v-model="form.robots" :items="[
          { label: 'Index, Follow', value: 'index, follow' },
          { label: 'No Index, Follow', value: 'noindex, follow' },
          { label: 'Index, No Follow', value: 'index, nofollow' },
          { label: 'No Index, No Follow', value: 'noindex, nofollow' }
        ]" class="w-full" />
      </UFormField>
    </div>
  </div>
  <!-- </UCard> -->
</template>
