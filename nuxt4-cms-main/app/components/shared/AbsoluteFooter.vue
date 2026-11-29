<script setup lang="ts">
// Reusable Glassmorphism Absolute Footer
</script>

<template>
  <div
    class="fixed md:absolute w-full bottom-0 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_30px_-5px_rgba(0,0,0,0.1)] border-t border-gray-200 dark:border-gray-800 py-2 px-3 z-100">
    <!-- Left Section -->
    <div v-if="$slots.left"
      class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1 shrink-0">
      <slot name="left" />
    </div>

    <!-- Main/Default Section -->
    <div class="flex-1 min-w-0 flex items-center">
      <slot />
    </div>

    <!-- Right Section -->
    <div v-if="$slots.right"
      class="flex items-center justify-end gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1 shrink-0">
      <slot name="right" />
    </div>
  </div>
</template>
