<script setup lang="ts">
/**
 * Combined Quick Sync Component (Images & SEO)
 * Provides a UI (Popover) to configure both sync options and handles the logic.
 */
const props = defineProps<{
  // The source image that will be synced to other fields (optional)
  source?: any
  // The target object (form data) where fields like banner, gallery, seo reside
  // Passed as an object reference for direct mutation
  target: any
}>()

const { quickSyncOptions } = useDashboard()

// 1. Unified Sync Logic (Watch only specific fields to avoid recursion)
// Watch source image
watch(() => props.source, (newVal) => {
  if (newVal && props.target)
    syncQuickData(props.target, quickSyncOptions.value, newVal)
}, { deep: true })

// Watch specific fields in target for SEO sync
// Only sync when title, description or the target's image fallback change
watch([
  () => props.target?.title,
  () => props.target?.description,
  () => props.target?.shortDesc,
  () => props.target?.excerpt
], () => {
  if (props.target)
    syncQuickData(props.target, quickSyncOptions.value, props.source)
}, { deep: true })

// Force a manual sync
const manualSync = () => {
  if (props.target)
    syncQuickData(props.target, { ...quickSyncOptions.value, force: true }, props.source)
}
</script>

<template>
  <UPopover :popper="{ placement: 'bottom-end' }">
    <template #default="{ open }">
      <UTooltip :text="$t('common.quick_sync')">
        <UButton color="neutral" variant="ghost" icon="i-lucide-zap" size="xs"
          class="rounded-full bg-white/50 dark:bg-black/50 backdrop-blur" :class="{ 'text-primary': open }" />
      </UTooltip>
    </template>
    <template #content>
      <div class="p-3 w-56 space-y-3">
        <div class="flex items-center justify-between mb-1">
          <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            {{ $t('common.quick_sync') }}
          </div>
          <!-- Manual Sync Icon -->
          <UButton color="neutral" variant="ghost" icon="i-lucide-refresh-cw" size="xs" class="h-3 w-3 p-0"
            @click="manualSync" />
        </div>

        <SharedQuickSyncOptions hide-description />
      </div>
    </template>
  </UPopover>
</template>
