<script setup lang="ts">
const { quickSyncOptions } = useDashboard()

defineProps<{
  hideDescription?: boolean
}>()
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-4">
      <!-- Image group -->
      <div class="space-y-2">
        <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
          <UIcon name="i-lucide-image" class="size-3 text-primary" />
          {{ $t('common.quick_sync_images') }}
        </div>
        <div class="grid grid-cols-1 gap-2 pl-5">
          <UCheckbox v-model="quickSyncOptions.images.banner" :label="$t('common.banner')" id="sync-banner"
            color="primary" size="sm" />
          <UCheckbox v-model="quickSyncOptions.images.gallery" :label="$t('common.gallery')" id="sync-gallery"
            color="primary" size="sm" />
        </div>
      </div>

      <!-- SEO group -->
      <div class="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
        <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
          <UIcon name="i-lucide-search" class="size-3 text-primary" />
          {{ $t('common.quick_sync_seo') }}
        </div>
        <div class="grid grid-cols-1 gap-2 pl-5">
          <UCheckbox v-model="quickSyncOptions.seo.title" :label="$t('common.title')" id="sync-seo-title"
            color="primary" size="sm" />
          <UCheckbox v-model="quickSyncOptions.seo.description" :label="$t('common.description')" id="sync-seo-desc"
            color="primary" size="sm" />
          <UCheckbox v-model="quickSyncOptions.seo.image" :label="$t('common.image')" id="sync-seo-image"
            color="primary" size="sm" />
        </div>
      </div>

      <!-- Global Toggle -->
      <div class="pt-2 border-t border-gray-100 dark:border-gray-800">
        <UCheckbox v-model="quickSyncOptions.force" :label="$t('common.force_update')" id="sync-force" color="warning"
          size="sm" class="text-warning font-medium" />
      </div>
    </div>

    <p v-if="!hideDescription" class="text-[10px] text-gray-400 italic leading-tight">
      {{ $t('common.quick_sync_desc') }}
    </p>
  </div>
</template>
