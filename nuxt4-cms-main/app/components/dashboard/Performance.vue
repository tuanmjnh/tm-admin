<script setup lang="ts">
const props = defineProps<{
  performance: {
    views: number
    likes: number
    shares: number
    comments: number
  }
  ui?: any
}>()

const stats = computed(() => [
  { label: 'system.views', value: props.performance.views, icon: 'i-lucide-eye', color: 'blue' },
  { label: 'system.likes', value: props.performance.likes, icon: 'i-lucide-thumbs-up', color: 'pink' },
  { label: 'system.shares', value: props.performance.shares, icon: 'i-lucide-share-2', color: 'emerald' },
  { label: 'system.comments', value: props.performance.comments, icon: 'i-lucide-message-square', color: 'orange' }
])
</script>

<template>
  <UCard :ui="{
    header: 'px-4 py-3 border-b border-gray-100 dark:border-gray-800/50'
  }">
    <template #header>
      <div class="flex flex-col gap-0.5">
        <div class="flex items-center gap-2 text-primary">
          <UIcon name="i-lucide-activity" class="size-5" />
          <h3 class="font-bold uppercase tracking-wider text-xs">{{ $t('system.performance') }}</h3>
        </div>
        <p class="text-xs text-gray-500 font-normal">{{ $t('system.performance_desc') }}</p>
      </div>
    </template>

    <UScrollArea class="h-[110px]">
      <div class="grid grid-cols-2 gap-2">
        <div v-for="stat in stats" :key="stat.label"
          class="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
          <div :class="[
            'p-1.5 rounded-lg shrink-0',
            stat.color === 'blue' ? 'bg-blue-100 dark:bg-blue-900/30' : '',
            stat.color === 'pink' ? 'bg-pink-100 dark:bg-pink-900/30' : '',
            stat.color === 'emerald' ? 'bg-emerald-100 dark:bg-emerald-900/30' : '',
            stat.color === 'orange' ? 'bg-orange-100 dark:bg-orange-900/30' : ''
          ]">
            <UIcon :name="stat.icon" :class="[
              'size-5 flex',
              stat.color === 'blue' ? 'text-blue-600 dark:text-blue-400' : '',
              stat.color === 'pink' ? 'text-pink-600 dark:text-pink-400' : '',
              stat.color === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' : '',
              stat.color === 'orange' ? 'text-orange-600 dark:text-orange-400' : ''
            ]" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] text-gray-400 font-medium uppercase tracking-tight truncate">{{ $t(stat.label) }}</p>
            <p class="text-sm font-bold tracking-tight">{{ stat.value.toLocaleString() }}</p>
          </div>
        </div>
      </div>
    </UScrollArea>
  </UCard>
</template>
