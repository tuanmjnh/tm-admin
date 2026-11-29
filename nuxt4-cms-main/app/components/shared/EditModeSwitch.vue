<script setup lang="ts">
/**
 * Shared Edit Mode Switch Component
 * Allows users to choose between opening editors in current tab vs new tab.
 */
const { editMode, editModes } = useDashboard()
</script>

<template>
  <div
    class="inline-flex items-center gap-1.5 p-1 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-700">
    <UButton v-for="mode in editModes" :key="mode" size="xs" variant="ghost"
      :color="editMode === mode ? 'primary' : 'neutral'"
      class="px-2 py-1 rounded-md text-[10px] uppercase font-bold transition-all duration-200" :class="[
        editMode === mode
          ? 'bg-white dark:bg-gray-700 shadow-sm text-primary-600 dark:text-primary-400'
          : 'text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300'
      ]" @click="editMode = mode">
      {{ mode === 'current' ? $t('common.current_tab') : $t('common.new_tab') }}
    </UButton>
  </div>
</template>
