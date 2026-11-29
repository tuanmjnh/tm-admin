<script setup lang="ts">
defineProps<{
  visible?: boolean
}>()
</script>

<template>
  <!-- <div v-if="visible" class="fixed inset-0 flex items-center justify-center z-9999">
    <div class="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
  </div> -->
  <div v-if="visible" class="absolute inset-0 z-50 flex items-center justify-center bg-white/50 dark:bg-gray-900/50">
    <svg class="w-10 h-10 animate-spin text-primary-500" xmlns="http://www.w3.org/2000/svg" fill="none"
      viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
      </path>
    </svg>
  </div>
</template>
