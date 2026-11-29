<script setup lang="ts">
const { title, icon, collapsed } = defineProps<{ title: string, icon?: string, collapsed?: boolean }>()
const localePath = useLocalePath()
</script>

<template>
  <ULink :to="localePath('/')"
    class="flex items-center gap-1.5 overflow-hidden shrink-0 min-w-0 max-w-[160px] sm:max-w-full">
    <div class="w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center shrink-0">
      <MediaVisual v-if="icon" :src="icon" size="w-full h-full" inner-class="text-primary-500" />
      <UIcon v-else name="i-lucide-layout-dashboard" class="w-full h-full text-primary-500" />
    </div>
    <span v-if="!collapsed" class="text-xs md:text-lg font-bold text-gray-700 dark:text-white truncate">
      {{ title }}
    </span>
  </ULink>
</template>
