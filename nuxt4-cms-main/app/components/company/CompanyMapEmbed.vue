<script setup lang="ts">
const mapEmbed = defineModel<string>()
</script>

<template>
  <div class="space-y-4">
    <UFormField :label="$t('company.map_embed')" :hint="`${mapEmbed?.length || 0}/2000`" :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="mapEmbed" :rows="4" placeholder="<iframe...>" class="w-full font-mono text-xs" v-format-text
        :maxlength="2000" />
    </UFormField>
    <div class="space-y-2">
      <p class="text-xs font-semibold">{{ $t('common.preview') }}</p>
      <div v-if="mapEmbed"
        class="aspect-video w-full rounded-xl overflow-hidden border-2 border-primary-500/20 shadow-inner bg-gray-100 flex items-center justify-center">
        <div v-html="mapEmbed" class="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-none">
        </div>
      </div>
      <div v-else
        class="aspect-video w-full rounded-xl border-2 border-dashed border-gray-200 dark:border-gray-800 flex flex-col items-center justify-center text-gray-400 bg-gray-50/50">
        <UIcon name="i-lucide-map" class="w-10 h-10 mb-2 opacity-20" />
        <span class="text-xs">{{ $t('common.no_data') }}</span>
      </div>
    </div>
  </div>
</template>
